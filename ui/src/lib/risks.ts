// The risk register (D-84, R1): each open risk judged per regime by that regime's thresholds, and what each asset inherits
// from its type and from every characteristic it carries. Pure, so it is tested without a server. The server keeps the risks
// and the regimes' thresholds; a finding can't read a regime's threshold through a risk's list of regimes (upstream
// suggestion 75), nor follow an asset's type and characteristics to their risks, so this page works both out and says so.
import type {
    AccountsRow,
    ApplicationsRow,
    DataStoresRow,
    EquipmentListRow,
    HostCharacteristicsRow,
    HostsRow,
    RegimesRow,
    RequirementsRow,
    RisksRow,
    RiskTreatment,
    SpaceCharacteristicsRow,
    SpacesRow,
    TechnicalSystemCharacteristicsRow,
    TechnicalSystemsRow,
    VpnsRow,
} from './api';

/** A regime without thresholds of its own: action from RPN 100 or severity 9, acceptable up to residual RPN 60. */
export const defaults = { actionRpn: 100, actionSeverity: 9, acceptableRpn: 60 } as const;

export interface Thresholds {
    readonly actionRpn: number;
    readonly actionSeverity: number;
    readonly acceptableRpn: number;
}

export function thresholds(regime: RegimesRow | undefined): Thresholds {
    return {
        actionRpn: regime?.actionRpn ?? defaults.actionRpn,
        actionSeverity: regime?.actionSeverity ?? defaults.actionSeverity,
        acceptableRpn: regime?.acceptableRpn ?? defaults.acceptableRpn,
    };
}

/** FMEA: severity × occurrence × detection. */
export const rpn = (r: { severity: number; occurrence: number; detection: number }): number =>
    r.severity * r.occurrence * r.detection;

/** Whether a regime requires action on a risk: its RPN at or above the regime's, or its severity at or above the regime's. */
export const actionRequired = (
    r: { severity: number; occurrence: number; detection: number },
    t: Thresholds,
): boolean => rpn(r) >= t.actionRpn || r.severity >= t.actionSeverity;

/** What a risk is on: a type, a characteristic or an asset, with the page it opens. */
export interface Target {
    readonly kind: string;
    readonly name: string;
    readonly href: string;
    /** The id of the type, characteristic or asset. */
    readonly id: string;
    /** On one asset, not on a type or characteristic. */
    readonly asset: boolean;
}

export function target(r: RisksRow): Target | undefined {
    const pick = (id: string | null, name: string | undefined, kind: string, route: string, asset: boolean) =>
        id === null ? undefined : { kind, name: name ?? '', href: `#/${route}/${id}`, id, asset };
    return (
        pick(r.spaceType, r.spaceTypeName, 'Kind of space', 'space-types', false) ??
        pick(r.systemType, r.systemTypeName, 'System type', 'system-types', false) ??
        pick(r.hostType, r.hostTypeName, 'Host type', 'host-types', false) ??
        pick(r.equipmentType, r.equipmentTypeName, 'Equipment type', 'equipment-types', false) ??
        pick(r.dataStoreType, r.dataStoreTypeName, 'Data store type', 'data-store-types', false) ??
        pick(r.accountType, r.accountTypeName, 'Service account type', 'account-types', false) ??
        pick(r.characteristic, r.characteristicName, 'Characteristic', 'characteristics', false) ??
        pick(r.space, r.spaceName, 'Space', 'spaces', true) ??
        pick(r.technicalSystem, r.technicalSystemName, 'Technical system', 'technical-systems', true) ??
        pick(r.application, r.applicationName, 'Application', 'applications', true) ??
        pick(r.host, r.hostName, 'Host', 'hosts', true) ??
        pick(r.equipment, r.equipmentName, 'Equipment', 'equipment', true) ??
        pick(r.dataStore, r.dataStoreName, 'Data store', 'data-stores', true) ??
        pick(r.account, r.accountName, 'Service account', 'accounts', true) ??
        pick(r.vpn, r.vpnName, 'VPN', 'vpns', true)
    );
}

export interface RegimeJudgement {
    readonly id: string;
    readonly name: string;
    readonly actionRequired: boolean;
    /** D-85: whether the residual, once the reducing requirements are met, is acceptable to this regime; none without one. */
    readonly residualAcceptable: boolean | null;
    readonly thresholds: Thresholds;
}

/** Severity, occurrence and detection once the reducing requirements are met (D-85). */
export interface Residual {
    readonly severity: number;
    readonly occurrence: number;
    readonly detection: number;
    readonly rpn: number;
}

/**
 * Acceptable to a regime (D-85): the residual RPN at or below its acceptable residual, and the residual no longer requiring
 * action by its severity.
 */
export const acceptable = (r: Residual, t: Thresholds): boolean =>
    r.rpn <= t.acceptableRpn && r.severity < t.actionSeverity;

export interface RegisterRow {
    readonly id: string;
    readonly title: string;
    readonly target: Target | undefined;
    readonly severity: number;
    readonly occurrence: number;
    readonly detection: number;
    readonly rpn: number;
    readonly regimes: readonly RegimeJudgement[];
    /** Action required by at least one of its regimes: the strictest. */
    readonly actionRequired: boolean;
    readonly treatment: RiskTreatment | null;
    /** Who accepted it and when, while the treatment is Accept. */
    readonly accepted: { readonly by: string; readonly on: string | null; readonly why: string | null } | null;
    /** The protection the asset earns (a hint for its severity), when the risk is on a technical system or space. */
    readonly hint: string | null;
    /** D-85: the requirements that reduce it, by title, and its residual scores. */
    readonly reducedBy: readonly { readonly id: string; readonly title: string }[];
    readonly residual: Residual | null;
}

/** What a technical system or space earns, as a hint for a risk's severity (not computed into it). */
export interface Hints {
    readonly systems: readonly TechnicalSystemsRow[];
    readonly spaces: readonly SpacesRow[];
}

function hint(r: RisksRow, hints: Hints): string | null {
    if (r.technicalSystem !== null) {
        const s = hints.systems.find((x) => x.id === r.technicalSystem);
        if (!s) return null;
        const v = (n: string | null | undefined) => n ?? '–';
        return `C ${v(s.confidentiality)} · I ${v(s.integrity)} · A ${v(s.availability)}`;
    }
    if (r.space !== null) return hints.spaces.find((x) => x.id === r.space)?.protection ?? null;
    return null;
}

export function register(
    risks: readonly RisksRow[],
    regimes: readonly RegimesRow[],
    hints: Hints,
    requirements: readonly RequirementsRow[] = [],
): RegisterRow[] {
    const byId = new Map(regimes.map((g) => [g.id, g]));
    const titles = new Map(requirements.map((q) => [q.id, q.title]));
    return risks
        .filter((r) => r.state === 'Open')
        .map((r): RegisterRow => {
            const residual: Residual | null =
                r.residualSeverity !== null && r.residualOccurrence !== null && r.residualDetection !== null
                    ? {
                          severity: r.residualSeverity,
                          occurrence: r.residualOccurrence,
                          detection: r.residualDetection,
                          rpn: r.residualSeverity * r.residualOccurrence * r.residualDetection,
                      }
                    : null;
            const judged = r.regimes.map((id): RegimeJudgement => {
                const regime = byId.get(id);
                const t = thresholds(regime);
                return {
                    id,
                    name: regime?.name ?? '',
                    actionRequired: actionRequired(r, t),
                    residualAcceptable: residual ? acceptable(residual, t) : null,
                    thresholds: t,
                };
            });
            return {
                id: r.id,
                title: r.title,
                target: target(r),
                severity: r.severity,
                occurrence: r.occurrence,
                detection: r.detection,
                rpn: rpn(r),
                regimes: judged.sort((a, b) => a.name.localeCompare(b.name)),
                actionRequired: judged.some((j) => j.actionRequired),
                treatment: r.treatment,
                accepted:
                    r.treatment === 'Accept' && r.acceptedBy !== null
                        ? { by: r.acceptedByName ?? '', on: r.acceptedOn, why: r.justification }
                        : null,
                hint: hint(r, hints),
                reducedBy: r.reducedBy.map((id) => ({ id, title: titles.get(id) ?? '' })),
                residual,
            };
        })
        .sort((a, b) => b.rpn - a.rpn || a.title.localeCompare(b.title));
}

/** The assets that can carry risks, with their type and characteristics. */
export interface AssetLists {
    readonly spaces: readonly SpacesRow[];
    readonly spaceCharacteristics: readonly SpaceCharacteristicsRow[];
    readonly systems: readonly TechnicalSystemsRow[];
    readonly systemCharacteristics: readonly TechnicalSystemCharacteristicsRow[];
    readonly applications: readonly ApplicationsRow[];
    readonly hosts: readonly HostsRow[];
    readonly hostCharacteristics: readonly HostCharacteristicsRow[];
    readonly equipment: readonly EquipmentListRow[];
    readonly dataStores: readonly DataStoresRow[];
    readonly accounts: readonly AccountsRow[];
    /** D-101: VPNs carry their own risks; they have no type or characteristics. */
    readonly vpns: readonly VpnsRow[];
}

interface Asset {
    readonly kind: string;
    readonly id: string;
    readonly name: string;
    readonly href: string;
    readonly type: string | null;
    readonly characteristics: readonly string[];
}

function assets(a: AssetLists): Asset[] {
    const chars = (rows: readonly { id: string; characteristics: string[] }[]) =>
        new Map(rows.map((r) => [r.id, r.characteristics]));
    const space = chars(a.spaceCharacteristics);
    const system = chars(a.systemCharacteristics);
    const host = chars(a.hostCharacteristics);
    const all: Asset[] = [];
    for (const s of a.spaces.filter((x) => x.state !== 'Retired'))
        all.push({
            kind: 'Space',
            id: s.id,
            name: s.name,
            href: `#/spaces/${s.id}`,
            type: s.type,
            characteristics: space.get(s.id) ?? [],
        });
    for (const s of a.systems.filter((x) => x.state !== 'Retired'))
        all.push({
            kind: 'Technical system',
            id: s.id,
            name: s.name,
            href: `#/technical-systems/${s.id}`,
            type: s.type,
            characteristics: system.get(s.id) ?? [],
        });
    for (const x of a.applications.filter((y) => y.state !== 'Retired'))
        all.push({
            kind: 'Application',
            id: x.id,
            name: x.name,
            href: `#/applications/${x.id}`,
            type: null,
            characteristics: x.characteristics,
        });
    for (const x of a.hosts.filter((y) => y.state !== 'Retired'))
        all.push({
            kind: 'Host',
            id: x.id,
            name: x.name,
            href: `#/hosts/${x.id}`,
            type: x.type,
            characteristics: host.get(x.id) ?? [],
        });
    for (const x of a.equipment.filter((y) => y.state !== 'Retired'))
        all.push({
            kind: 'Equipment',
            id: x.id,
            name: x.name,
            href: `#/equipment/${x.id}`,
            type: x.type,
            characteristics: x.characteristics,
        });
    for (const x of a.dataStores.filter((y) => y.state !== 'Retired'))
        all.push({
            kind: 'Data store',
            id: x.id,
            name: x.name,
            href: `#/data-stores/${x.id}`,
            type: x.type,
            characteristics: x.characteristics,
        });
    for (const x of a.accounts.filter((y) => y.state !== 'Retired'))
        all.push({
            kind: 'Service account',
            id: x.id,
            name: x.name,
            href: `#/accounts/${x.id}`,
            type: x.type,
            characteristics: x.characteristics,
        });
    for (const x of a.vpns.filter((y) => y.state !== 'Retired'))
        all.push({ kind: 'VPN', id: x.id, name: x.name, href: `#/vpns/${x.id}`, type: null, characteristics: [] });
    return all;
}

/** One risk on one asset: its own, or inherited through its type or a characteristic. */
export interface AssetRisk {
    readonly asset: { readonly kind: string; readonly id: string; readonly name: string; readonly href: string };
    readonly risk: RegisterRow;
    /** `own`, or the type or characteristic it comes through. */
    readonly via: { readonly kind: 'own' | 'type' | 'characteristic'; readonly name: string };
}

/** Every open risk of every asset in use: its own, its type's, and those of each characteristic it carries. */
export function inherited(rows: readonly RegisterRow[], lists: AssetLists): AssetRisk[] {
    const out: AssetRisk[] = [];
    for (const asset of assets(lists)) {
        for (const risk of rows) {
            const t = risk.target;
            if (!t) continue;
            const where = { kind: asset.kind, id: asset.id, name: asset.name, href: asset.href };
            if (t.asset && t.id === asset.id) out.push({ asset: where, risk, via: { kind: 'own', name: '' } });
            else if (!t.asset && t.kind !== 'Characteristic' && t.id === asset.type)
                out.push({ asset: where, risk, via: { kind: 'type', name: t.name } });
            else if (t.kind === 'Characteristic' && asset.characteristics.includes(t.id))
                out.push({ asset: where, risk, via: { kind: 'characteristic', name: t.name } });
        }
    }
    return out.sort(
        (a, b) =>
            a.asset.name.localeCompare(b.asset.name) ||
            b.risk.rpn - a.risk.rpn ||
            a.risk.title.localeCompare(b.risk.title),
    );
}
