// The lists: columns, filters and default sort over the derived rows (landscape.ts) and the links as the server lists them.
import type { Translate } from '@clorat/tarol-design';
import { commandLabel } from './commands';
import type { BulkAction } from './bulk';
import {
    componentRows,
    dataOrder,
    environmentOrder,
    majorRows,
    recoveryOrder,
    recoveryRank,
    storeRows,
    systemRows,
    type ComponentRow,
    type Protection,
    type MajorRow,
    type Neighbour,
    type Objective,
    type Recovery,
    type Snapshot,
    type StoreRow,
    type Support,
    type SystemRow,
} from './landscape';
import type {
    ComponentId,
    HostId,
    MaintenanceWindowId,
    SoftwareSystemId,
    TeamId,
    DataCategory,
    DataClassification,
    DeviceConnectionsRow,
    EnvironmentKind,
    LinksRow,
    ProtectionNeed,
    RecoveryObjective,
} from './api';
import {
    accountRows,
    certificateRows,
    expiringWithinDays,
    vendorRows,
    type AccountRow,
    type CertificateRow,
    type VendorRow,
} from './parties';
import { hostRows, type HostRow } from './hosts';
import { deviceItemRows, type DeviceItemRow, type DeviceNeighbour } from './device-items';
import { core, partLabel, subsystemNames, subsystemRows, type SubsystemRow } from './subsystems';
import { deviceRows, haGroupRows, type DeviceRow, type HaGroupRow } from './devices';
import { periodText, retentionRows, type RetentionRow } from './retention';
import { dueIn, dueItems, horizons, horizonsOf, type DueItem } from './due';
import { questionRows, questions as questionOrder, type QuestionRow, type RowFix } from './questions';
import { ownedKinds, personRows, teamRows, type PersonRow, type TeamRow } from './teams';
import {
    identityProviderRows,
    noSignIn,
    signInRows,
    systemSignIns,
    type IdentityProviderRow,
    type SignInRow,
    type SystemSignIn,
} from './identity';
import { openingRows, type OpeningRow } from './openings';
import {
    clientNetworkRows,
    exposedRows,
    exposures,
    remoteAccess,
    type ExposedRow,
    type ClientNetworkRow,
    linkCrossings,
    segmentRows,
    siteConnectionRows,
    siteRows,
    trustRank,
    type LinkCrossing,
    type SegmentRow,
    type SiteConnectionRow,
    type SiteRow,
} from './network';
import type { TableColumn, TableFilter, Tone } from './table';
import { backupRows, frequencyMinutes, systemContinuity, type BackupRow, type SystemContinuity } from './continuity';
import { systemOperations, type SystemOperations } from './operations';

// a system without its operations recorded (D-49)
const noOperations: SystemOperations = {
    monitoringTool: '',
    monitoringUrl: null,
    centralLogging: null,
    siem: null,
    alertTeam: '',
    supportHours: null,
    osPatchedBy: '',
    middlewarePatchedBy: '',
    applicationPatchedBy: '',
    unmonitored: false,
    supportShorterThanRto: false,
};

// a system without backups, DR site or redundancy recorded (D-48)
const noContinuity: SystemContinuity = {
    backups: 0,
    oldestRestoreTest: null,
    restoreTest: 'none',
    rpoGap: false,
    drSite: '',
    drSiteId: null,
    standby: null,
    redundancy: null,
    noDrForStrictRto: false,
};
import type { Start } from './impact';
import {
    impactRows,
    systemWindows,
    upcomingRows,
    windowRows,
    type ImpactRow,
    type Occurrence,
    type SystemWindows,
    type UpcomingRow,
    type WindowRow,
} from './windows';
import { wirelessRows, type WirelessRow } from './wireless';

/** A list screen: its rows from the snapshot and how they are shown. */
export interface ListDefinition<T> {
    readonly key: string;
    readonly title: string;
    readonly rows: (s: Snapshot) => T[];
    readonly columns: readonly TableColumn<T>[];
    readonly filters: readonly TableFilter<T>[];
    readonly sort: string;
    readonly rowKey: (row: T) => string;
    /** The model's list it stands for (`systems`): its tabs (`tab … where state = Active` in screens.tarol). */
    readonly read?: string;
    /** The systems a row stands on, for "Show on map"; absent: the list has no place on the system map. */
    readonly systemsOf?: (row: T) => readonly string[];
    /** Commands for the selected rows (bulk edit, D-53); absent: the list has no selection. */
    readonly bulk?: readonly BulkAction<T>[];
    /** A column whose cell runs a command for its row (a fix in place, D-52): the command, its label, the row's item. */
    readonly fix?: {
        readonly column: string;
        readonly of: (row: T) => { readonly fix: RowFix; readonly label: string; readonly item: string } | undefined;
    };
    /** The items a row stands for, for "What is affected?" over the rows shown (D-46); absent: the list offers none. */
    readonly startsOf?: (row: T) => readonly Start[];
}

type Dimension = 'confidentiality' | 'integrity' | 'availability';
const needRank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };
const needTone: Record<ProtectionNeed, Tone | undefined> = { Normal: undefined, High: 'warn', VeryHigh: 'bad' };
const lifecycle = ['Planned', 'Live', 'Retiring', 'Retired'] as const;
const supportOrder: readonly Support[] = ['ended', 'ending', 'unknown', 'supported'];
const supportTone: Record<Support, Tone> = { ended: 'bad', ending: 'warn', unknown: 'muted', supported: 'ok' };
const list = (values: readonly string[]): string => values.join(', ');
const sortedUnique = (values: readonly string[]): string[] =>
    [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en'));
/** A row with an owner team (D-43). */
interface Owned {
    readonly owner: string;
    readonly ownerId: string | null;
}
// the team filter's value for an item without an owner team (D-43)
const noTeam = '-';
// the host filter's value for a component that runs on no recorded host
const noHost = '-';
// the site filter's value for a host at no recorded site
const noSite = '-';
// the remote-access filter's value for a store no client network reaches
const noRemote = '-';
// the runs-at filter's values for a cloud service and a provider at no recorded site (D-29)
const inCloud = '+cloud';
const nowhere = '-';
// the sign-in filter's value for a system without a recorded way in, and the staff-MFA filter's for one no staff sign in to
const noSignInValue = '-';
const noStaff = '-';
// the recovery filters' value for a row without an objective (D-30)
const noObjective = '-';

/** A link with the system of its source, for the link to the system's page. */
export interface LinkRow extends LinksRow {
    readonly sourceSystemId: string;
    /** The segments it crosses (D-25); absent when an end sits in no known segment. */
    readonly crossing: LinkCrossing | undefined;
    /** The environments of its ends' systems (D-34); they differ where a link crosses environments. */
    readonly sourceEnvironment: EnvironmentKind;
    readonly targetEnvironment: EnvironmentKind;
    /** The parts of its ends (D-67): "ERP / Finance", "CRM / (core)". */
    readonly sourcePart: string;
    readonly targetPart: string;
}

/** A system with its patch windows (D-32) and its ways in (D-31). */
export type SystemListRow = SystemRow & {
    readonly windows: SystemWindows;
    readonly signIn: SystemSignIn;
    /** Its backups, DR site and redundancy (D-48). */
    readonly continuity: SystemContinuity;
    /** How it is operated (D-49). */
    readonly operations: SystemOperations;
};

/** The lists. */
export interface Lists {
    readonly systems: ListDefinition<SystemListRow>;
    readonly subsystems: ListDefinition<SubsystemRow>;
    readonly components: ListDefinition<ComponentRow>;
    readonly majors: ListDefinition<MajorRow>;
    readonly stores: ListDefinition<RemoteStoreRow>;
    readonly links: ListDefinition<LinkRow>;
    readonly accounts: ListDefinition<AccountRow>;
    readonly certificates: ListDefinition<CertificateRow>;
    readonly vendors: ListDefinition<VendorRow>;
    readonly hosts: ListDefinition<HostRow>;
    readonly sites: ListDefinition<SiteRow>;
    readonly siteConnections: ListDefinition<SiteConnectionRow>;
    readonly segments: ListDefinition<SegmentRow>;
    readonly networkDevices: ListDefinition<DeviceRow>;
    readonly devices: ListDefinition<DeviceItemRow>;
    readonly haGroups: ListDefinition<HaGroupRow>;
    readonly deviceConnections: ListDefinition<DeviceConnectionsRow>;
    readonly clientNetworks: ListDefinition<ClientNetworkRow>;
    readonly wireless: ListDefinition<WirelessRow>;
    readonly identityProviders: ListDefinition<IdentityProviderRow>;
    readonly teams: ListDefinition<TeamRow>;
    readonly people: ListDefinition<PersonRow>;
    readonly signIns: ListDefinition<SignInRow>;
    readonly exposed: ListDefinition<ExposedRow>;
    readonly openings: ListDefinition<OpeningRow>;
    readonly patchWindows: ListDefinition<WindowRow>;
    readonly backups: ListDefinition<BackupRow>;
    readonly patchImpact: ListDefinition<ImpactRow>;
    readonly retention: ListDefinition<RetentionRow>;
    readonly due: ListDefinition<DueItem>;
    readonly questions: ListDefinition<QuestionRow>;
    readonly patchCalendar: ListDefinition<UpcomingRow>;
}

/** A database or share with the client networks that may reach it (D-26). */
export interface RemoteStoreRow extends StoreRow {
    readonly remote: readonly string[];
}

/** The links: the names of both ends are the list's copied columns (sourceSystem, sourceName, …: Tarol-Language D-34). */
export function linkRows(s: Snapshot): LinkRow[] {
    const systemOf = new Map(s.components.map((c) => [c.id, c.system]));
    const environmentOf = new Map(s.systems.map((x) => [x.id, x.environment]));
    const environment = (component: string): EnvironmentKind =>
        environmentOf.get(systemOf.get(component) ?? '') ?? 'Production';
    const crossings = linkCrossings(s);
    const subsystems = subsystemNames(s);
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const part = (component: string): string =>
        partLabel(systemNames.get(systemOf.get(component) ?? '') ?? '', subsystems.get(component) ?? '');
    return s.links.map((l) => ({
        ...l,
        sourceSystemId: systemOf.get(l.source) ?? '',
        crossing: crossings.get(l.id),
        sourceEnvironment: environment(l.source),
        targetEnvironment: environment(l.target),
        sourcePart: part(l.source),
        targetPart: part(l.target),
    }));
}

/** The lists with the app's texts; `today` (ISO date) decides a major's support, `now` a patch window's next coming. */
export function definitions(t: Translate, today: string, now: Date = new Date(`${today}T12:00:00Z`)): Lists {
    const neighbours = (ns: readonly Neighbour[]): string =>
        list(ns.map((n) => `${n.label} (${t(`enum.LinkKind.${n.kind}`)})`));
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    // a protection need as a column (sorted highest first, high and very high marked) and as a filter
    const needColumn = <R>(key: string, header: string, get: (r: R) => ProtectionNeed): TableColumn<R> => ({
        key,
        header,
        text: (r) => need(get(r)),
        sortBy: (r) => needRank[get(r)],
        sortFirst: 'descending',
        tone: (r) => needTone[get(r)],
    });
    const needFilter = <R>(key: string, label: string, get: (r: R) => ProtectionNeed): TableFilter<R> => ({
        key,
        label,
        values: (r) => [get(r)],
        textOf: need,
    });
    // recovery objectives (D-30): strictest first, as a column and as a filter whose choices keep that order
    const objectiveText = (o: string): string =>
        o === noObjective ? t('recovery.none') : t(`enum.RecoveryObjective.${o}`);
    const objectiveOptions = [...recoveryOrder, noObjective].map((value) => ({ value, label: objectiveText(value) }));
    const objectiveColumn = <R>(
        key: string,
        header: string,
        get: (r: R) => RecoveryObjective | null,
    ): TableColumn<R> => ({
        key,
        header,
        text: (r) => {
            const o = get(r);
            return o ? objectiveText(o) : '';
        },
        sortBy: (r) => recoveryRank(get(r)),
    });
    const objectiveFilter = <R>(
        key: string,
        label: string,
        get: (r: R) => RecoveryObjective | null,
    ): TableFilter<R> => ({
        key,
        label,
        values: (r) => [get(r) ?? noObjective],
        options: objectiveOptions,
    });
    // a component's objective: its own system's alone, else marked with the system it inherits it from
    const inheritedText = (o: Objective | null): string =>
        !o
            ? ''
            : o.own
              ? objectiveText(o.objective)
              : t('recovery.from', { objective: objectiveText(o.objective), system: o.system });
    const recoveryColumns = <R extends { readonly recovery: Recovery }>(): TableColumn<R>[] =>
        (['rto', 'rpo'] as const).map((k) => ({
            ...objectiveColumn<R>(k, t(`col.${k}`), (r) => r.recovery[k]?.objective ?? null),
            text: (r: R) => inheritedText(r.recovery[k]),
        }));
    const recoveryFilters = <R extends { readonly recovery: Recovery }>(): TableFilter<R>[] => [
        ...(['rto', 'rpo'] as const).map((k) =>
            objectiveFilter<R>(k, t(`col.${k}`), (r) => r.recovery[k]?.objective ?? null),
        ),
        {
            key: 'recoveryFrom',
            label: t('col.recoveryFrom'),
            values: (r) => sortedUnique([r.recovery.rto, r.recovery.rpo].flatMap((o) => (o ? [o.system] : []))),
        },
    ];
    // the environment (D-34): production first, as a column and as a filter whose choices keep that order
    const environmentText = (e: string): string => t(`enum.EnvironmentKind.${e}`);
    const environmentOptions = environmentOrder.map((value) => ({ value, label: environmentText(value) }));
    const environmentColumn = <R>(get: (r: R) => EnvironmentKind): TableColumn<R> => ({
        key: 'environment',
        header: t('col.environment'),
        text: (r) => environmentText(get(r)),
        sortBy: (r) => environmentOrder.indexOf(get(r)),
    });
    const environmentFilter = <R>(get: (r: R) => readonly EnvironmentKind[]): TableFilter<R> => ({
        key: 'environment',
        label: t('col.environment'),
        values: (r) => [...get(r)],
        options: environmentOptions,
    });
    // the data a row holds (D-35): classification, special categories, and where the confidentiality is lower than the data
    // suggests, marked, never reported (D-22)
    const category = (k: string): string => t(`enum.DataCategory.${k}`);
    const classificationOrder = ['Public', 'Internal', 'Confidential', 'StrictlyConfidential'] as const;
    const noData = '-';
    const classificationColumn = <R>(get: (r: R) => DataClassification | null): TableColumn<R> => ({
        key: 'classification',
        header: t('col.classification'),
        text: (r) => {
            const c = get(r);
            return c ? t(`enum.DataClassification.${c}`) : '';
        },
        sortBy: (r) => {
            const c = get(r);
            return c ? classificationOrder.indexOf(c) : -1;
        },
        sortFirst: 'descending',
    });
    const classificationFilter = <R>(get: (r: R) => DataClassification | null): TableFilter<R> => ({
        key: 'classification',
        label: t('col.classification'),
        values: (r) => [get(r) ?? noData],
        options: [...classificationOrder, noData].map((value) => ({
            value,
            label: value === noData ? t('data.unclassified') : t(`enum.DataClassification.${value}`),
        })),
    });
    const categoryFilter = <R>(get: (r: R) => readonly DataCategory[]): TableFilter<R> => ({
        key: 'data',
        label: t('col.dataCategories'),
        values: (r) => (get(r).length > 0 ? [...get(r)] : [noData]),
        options: [...dataOrder, noData].map((value) => ({
            value,
            label: value === noData ? t('data.none') : category(value),
        })),
    });
    // where the data suggests more confidentiality than the row has: "Very high (data)"
    const lowerThanData = (has: ProtectionNeed, suggests: ProtectionNeed): boolean =>
        needRank[suggests] > needRank[has];
    const suggestsColumn = <R>(get: (r: R) => { has: ProtectionNeed; suggests: ProtectionNeed }): TableColumn<R> => ({
        key: 'dataSuggests',
        header: t('col.dataSuggests'),
        text: (r) => {
            const { has, suggests } = get(r);
            return lowerThanData(has, suggests)
                ? t('data.higher', { need: need(suggests), has: need(has) })
                : need(suggests);
        },
        sortBy: (r) => {
            const { has, suggests } = get(r);
            return (lowerThanData(has, suggests) ? 10 : 0) + needRank[suggests];
        },
        sortFirst: 'descending',
        tone: (r) => {
            const { has, suggests } = get(r);
            return lowerThanData(has, suggests) ? 'warn' : undefined;
        },
    });
    const suggestsFilter = <R>(get: (r: R) => { has: ProtectionNeed; suggests: ProtectionNeed }): TableFilter<R> => ({
        key: 'lowerThanData',
        label: t('col.lowerThanData'),
        values: (r) => {
            const { has, suggests } = get(r);
            return [lowerThanData(has, suggests) ? 'yes' : 'no'];
        },
        options: [
            { value: 'yes', label: t('data.lower.yes') },
            { value: 'no', label: t('data.lower.no') },
        ],
    });
    // the owner team (D-43): a column that links to the team's page, and a facet on every list with an owner
    const ownerColumn = <R extends Owned>(): TableColumn<R> => ({
        key: 'owner',
        header: t('col.team'),
        text: (r) => r.owner,
        sortBy: (r) => r.owner || '\uffff',
        href: (r) => (r.ownerId ? `#/teams/${r.ownerId}` : undefined),
        team: (r) => r.ownerId,
    });
    const ownerFilter = <R extends Owned>(): TableFilter<R> => ({
        key: 'team',
        label: t('col.team'),
        values: (r) => [r.owner || noTeam],
        textOf: (v) => (v === noTeam ? t('team.none') : v),
    });
    const kind = (k: string): string => t(`enum.ComponentKind.${k}`);
    // a yes/no recorded or not (D-49)
    const yesNoKey = (v: boolean | null): string => (v === null ? 'unknown' : v ? 'yes' : 'no');
    const recorded = (v: boolean | null): string => (v === null ? '' : t(`flag.${yesNoKey(v)}`));
    // a window's coming on its wall clock: `2026-12-15 22:00–02:00`, marked while it runs (D-32)
    const occurrenceText = (o: Occurrence | null): string => {
        if (!o) return '';
        const span = `${o.start}–${o.end.slice(o.start.slice(0, 10) === o.end.slice(0, 10) ? 11 : 0)}`;
        return o.running ? t('window.running', { span }) : span;
    };
    const schedule = (w: WindowRow): string => {
        const weekday = t(`enum.Weekday.${w.weekday}`);
        const time = t('window.at', { start: w.start, hours: String(w.hours) });
        if (w.frequency === 'Weekly') return t('window.weekly', { weekday, time });
        const anchor = t('window.anchor', { week: w.week ? t(`enum.MonthWeek.${w.week}`).toLowerCase() : '', weekday });
        const on = w.offsetDays ? t('window.after', { days: String(w.offsetDays), anchor }) : anchor;
        return t(w.frequency === 'Monthly' ? 'window.monthly' : 'window.quarterly', { day: on, time });
    };
    // a component's need: the effective value, marked when its own assessment set it (D-9, D-10)
    interface Protected {
        readonly protection: Protection;
    }
    const protectedNeed = <R extends Protected>(key: Dimension): TableColumn<R> => ({
        key,
        header: t(`col.${key}`),
        text: (r) =>
            r.protection[key].local
                ? t('need.local', { need: need(r.protection[key].need) })
                : need(r.protection[key].need),
        sortBy: (r) => needRank[r.protection[key].need],
        sortFirst: 'descending',
        tone: (r) => needTone[r.protection[key].need],
    });
    const isAssessed = (r: Protected): boolean =>
        [r.protection.confidentiality, r.protection.integrity, r.protection.availability].some((n) => n.local);
    const protectionColumns = <R extends Protected>(): TableColumn<R>[] => [
        protectedNeed<R>('confidentiality'),
        protectedNeed<R>('integrity'),
        protectedNeed<R>('availability'),
        {
            key: 'served',
            header: t('col.servedSystems'),
            text: (r) => list(r.protection.servedSystems),
            wrap: true,
            sortBy: (r) => r.protection.servedSystems.length,
            sortFirst: 'descending',
        },
        { key: 'reason', header: t('col.assessment'), text: (r) => r.protection.reason ?? '', wrap: true },
    ];
    const protectionFilters = <R extends Protected>(): TableFilter<R>[] => [
        ...(['confidentiality', 'integrity', 'availability'] as const).map((d) =>
            needFilter<R>(d, t(`col.${d}`), (r) => r.protection[d].need),
        ),
        {
            key: 'assessment',
            label: t('col.assessment'),
            values: (r) => [isAssessed(r) ? 'local' : 'inherited'],
            textOf: (v) => t(`assessment.${v}`),
        },
        { key: 'served', label: t('col.servedSystems'), values: (r) => r.protection.servedSystems },
    ];

    const yesNo = (v: boolean): string => t(v ? 'value.yes' : 'value.no');
    const staffMfaText = (v: string): string => (v === noStaff ? t('staffMfa.none') : t(`value.${v}`));
    const systems: ListDefinition<SystemListRow> = {
        key: 'systems',
        title: t('list.systems'),
        read: 'systems',
        systemsOf: (r) => [r.id],
        // bulk edit (D-53): set the owner team or the environment of the selected systems
        bulk: [
            {
                command: 'changeSystemOwner',
                input: t('col.team'),
                options: (s) => [
                    { value: '', label: t('team.none') },
                    ...s.teams
                        .filter((x) => x.state === 'Active')
                        .map((x) => ({ value: x.id, label: x.name }))
                        .sort((a, b) => a.label.localeCompare(b.label, 'en')),
                ],
                run: (c, r, v) =>
                    c.changeSystemOwner({
                        softwareSystem: r.id as SoftwareSystemId,
                        team: v === '' ? null : (v as TeamId),
                    }),
            },
            {
                command: 'changeSystemEnvironment',
                input: t('col.environment'),
                options: () => environmentOptions,
                run: (c, r, v) =>
                    c.changeSystemEnvironment({
                        softwareSystem: r.id as SoftwareSystemId,
                        environment: v as EnvironmentKind,
                    }),
            },
        ],
        rows: (s) => {
            const ways = systemSignIns(s);
            const windows = systemWindows(s);
            const continuity = systemContinuity(s, today);
            const operations = systemOperations(s);
            const none: SystemWindows = { hosts: 0, windows: [], single: null, unassigned: 0 };
            return systemRows(s).map((r) => ({
                ...r,
                windows: windows.get(r.id) ?? none,
                continuity: continuity.get(r.id) ?? noContinuity,
                operations: operations.get(r.id) ?? noOperations,
                signIn: ways.get(r.id) ?? noSignIn,
            }));
        },
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'system', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/systems/${r.id}`,
            },
            // edited in place (D-53): a retired system is frozen, so it offers none
            {
                ...ownerColumn<SystemListRow>(),
                edit: (r) =>
                    r.state === 'Retired'
                        ? undefined
                        : { command: 'changeSystemOwner', ids: { softwareSystem: r.id }, from: { team: r.ownerId } },
            },
            {
                ...environmentColumn<SystemListRow>((r) => r.environment),
                edit: (r) =>
                    r.state === 'Retired'
                        ? undefined
                        : {
                              command: 'changeSystemEnvironment',
                              ids: { softwareSystem: r.id },
                              from: { environment: r.environment },
                          },
            },
            classificationColumn<SystemListRow>((r) => r.classification),
            {
                key: 'categories',
                header: t('col.dataCategories'),
                text: (r) => list(r.categories.map(category)),
                wrap: true,
            },
            { key: 'regimes', header: t('col.regimes'), text: (r) => list(r.regimes), wrap: true },
            suggestsColumn<SystemListRow>((r) => ({ has: r.confidentiality, suggests: r.dataSuggests })),
            // personal data on a system that isn't production: "production data in test" (D-34, D-35)
            {
                key: 'personalOutsideProduction',
                header: t('col.personalOutsideProduction'),
                text: (r) => list(r.personalOutsideProduction.map(category)),
                sortBy: (r) => r.personalOutsideProduction.length,
                sortFirst: 'descending',
                tone: (r) => (r.personalOutsideProduction.length > 0 ? 'warn' : undefined),
                wrap: true,
            },
            needColumn<SystemListRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needColumn<SystemListRow>('integrity', t('col.integrity'), (r) => r.integrity),
            needColumn<SystemListRow>('availability', t('col.availability'), (r) => r.availability),
            objectiveColumn<SystemListRow>('rto', t('col.rto'), (r) => r.rto),
            objectiveColumn<SystemListRow>('rpo', t('col.rpo'), (r) => r.rpo),
            // its backups and DR site against its objectives (D-48): shown, not reported (D-22)
            {
                key: 'backups',
                header: t('col.backups'),
                text: (r) => String(r.continuity.backups),
                sortBy: (r) => r.continuity.backups,
                align: 'end',
            },
            {
                key: 'restoreTest',
                header: t('col.restoreTest'),
                text: (r) =>
                    r.continuity.restoreTest === 'none'
                        ? ''
                        : r.continuity.restoreTest === 'never'
                          ? t('restore.never')
                          : (r.continuity.oldestRestoreTest ?? ''),
                sortBy: (r) => r.continuity.oldestRestoreTest ?? (r.continuity.restoreTest === 'never' ? '0' : '9'),
                tone: (r) =>
                    r.continuity.restoreTest === 'old' || r.continuity.restoreTest === 'never' ? 'warn' : undefined,
            },
            {
                key: 'rpoGap',
                header: t('col.rpoGap'),
                text: (r) => (r.continuity.rpoGap ? t('flag.yes') : ''),
                sortBy: (r) => (r.continuity.rpoGap ? 0 : 1),
                tone: (r) => (r.continuity.rpoGap ? 'warn' : undefined),
            },
            {
                key: 'drSite',
                header: t('col.drSite'),
                text: (r) =>
                    r.continuity.drSite
                        ? r.continuity.standby
                            ? `${r.continuity.drSite} (${t(`enum.Standby.${r.continuity.standby}`)})`
                            : r.continuity.drSite
                        : '',
                sortBy: (r) => r.continuity.drSite || '\uffff',
                href: (r) => (r.continuity.drSiteId ? `#/sites/${r.continuity.drSiteId}` : undefined),
            },
            {
                key: 'noDr',
                header: t('col.noDr'),
                text: (r) => (r.continuity.noDrForStrictRto ? t('flag.yes') : ''),
                sortBy: (r) => (r.continuity.noDrForStrictRto ? 0 : 1),
                tone: (r) => (r.continuity.noDrForStrictRto ? 'warn' : undefined),
            },
            {
                key: 'redundancy',
                header: t('col.redundancy'),
                text: (r) => (r.continuity.redundancy ? t(`enum.Redundancy.${r.continuity.redundancy}`) : ''),
                sortBy: (r) => r.continuity.redundancy ?? '\uffff',
            },
            // how it is operated (D-49): shown, not reported (D-22)
            {
                key: 'monitoring',
                header: t('col.monitoring'),
                text: (r) => r.operations.monitoringTool,
                sortBy: (r) => r.operations.monitoringTool || '\uffff',
                href: (r) => r.operations.monitoringUrl ?? undefined,
            },
            {
                key: 'unmonitored',
                header: t('col.unmonitored'),
                text: (r) => (r.operations.unmonitored ? t('flag.yes') : ''),
                sortBy: (r) => (r.operations.unmonitored ? 0 : 1),
                tone: (r) => (r.operations.unmonitored ? 'warn' : undefined),
            },
            {
                key: 'logging',
                header: t('col.centralLogging'),
                text: (r) => recorded(r.operations.centralLogging),
                sortBy: (r) => recorded(r.operations.centralLogging),
            },
            {
                key: 'siem',
                header: t('col.siem'),
                text: (r) => recorded(r.operations.siem),
                sortBy: (r) => recorded(r.operations.siem),
            },
            {
                key: 'alertTeam',
                header: t('col.alertTeam'),
                text: (r) => r.operations.alertTeam,
                sortBy: (r) => r.operations.alertTeam || '\uffff',
            },
            {
                key: 'supportHours',
                header: t('col.supportHours'),
                text: (r) => (r.operations.supportHours ? t(`enum.SupportHours.${r.operations.supportHours}`) : ''),
                sortBy: (r) => r.operations.supportHours ?? '\uffff',
                tone: (r) => (r.operations.supportShorterThanRto ? 'warn' : undefined),
            },
            {
                key: 'patchedBy',
                header: t('col.patchedBy'),
                text: (r) =>
                    (
                        [
                            ['os', r.operations.osPatchedBy],
                            ['middleware', r.operations.middlewarePatchedBy],
                            ['application', r.operations.applicationPatchedBy],
                        ] as const
                    )
                        .filter(([, team]) => team !== '')
                        .map(([layer, team]) => t(`patched.${layer}`, { team }))
                        .join(', '),
                wrap: true,
            },
            // every host it runs on is patched in one window (D-32): shown, not reported (D-22)
            {
                key: 'oneWindow',
                header: t('col.oneWindow'),
                text: (r) => r.windows.single ?? '',
                sortBy: (r) => r.windows.single ?? '\uffff',
                tone: (r) =>
                    r.windows.single !== null && recoveryRank(r.rto) <= recoveryRank('Hours4') ? 'warn' : undefined,
            },
            {
                key: 'patchWindows',
                header: t('col.patchWindows'),
                text: (r) =>
                    list([
                        ...r.windows.windows,
                        ...(r.windows.unassigned > 0
                            ? [t('window.unassigned', { count: String(r.windows.unassigned) })]
                            : []),
                    ]),
                wrap: true,
            },
            {
                key: 'state',
                header: t('field.SoftwareSystem.state'),
                text: (r) => t(`state.SoftwareSystem.${r.state}`),
                sortBy: (r) => String(lifecycle.indexOf(r.state)),
                tone: (r) => (r.state === 'Retired' ? 'muted' : r.state === 'Retiring' ? 'warn' : undefined),
            },
            {
                key: 'components',
                header: t('col.components'),
                text: (r) => String(r.components),
                sortBy: (r) => r.components,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'frameworks', header: t('col.frameworks'), text: (r) => list(r.frameworks), wrap: true },
            // how its users sign in (D-31): the providers, own passwords, staff without a second factor
            { key: 'signIn', header: t('col.signIn'), text: (r) => list(r.signIn.providers), wrap: true },
            {
                key: 'ownPasswords',
                header: t('col.ownPasswords'),
                text: (r) => (r.signIn.ownPasswords ? t('value.yes') : ''),
                sortBy: (r) => (r.signIn.ownPasswords ? 1 : 0),
                sortFirst: 'descending',
                tone: (r) => (r.signIn.ownPasswords ? 'warn' : undefined),
            },
            {
                key: 'staffMfa',
                header: t('col.staffMfa'),
                text: (r) => (r.signIn.staffMfa ? t(`value.${r.signIn.staffMfa}`) : ''),
                sortBy: (r) => (r.signIn.staffMfa === 'no' ? 0 : r.signIn.staffMfa === 'yes' ? 2 : 1),
                tone: (r) => (r.signIn.staffMfa === 'no' ? 'warn' : undefined),
            },
        ],
        filters: [
            environmentFilter<SystemListRow>((r) => [r.environment]),
            classificationFilter<SystemListRow>((r) => r.classification),
            categoryFilter<SystemListRow>((r) => r.categories),
            { key: 'regime', label: t('col.regimes'), values: (r) => [...r.regimes] },
            suggestsFilter<SystemListRow>((r) => ({ has: r.confidentiality, suggests: r.dataSuggests })),
            {
                key: 'personalOutsideProduction',
                label: t('col.personalOutsideProduction'),
                values: (r) => [r.personalOutsideProduction.length > 0 ? 'yes' : 'no'],
                options: [
                    { value: 'yes', label: t('data.lower.yes') },
                    { value: 'no', label: t('data.lower.no') },
                ],
            },
            needFilter<SystemListRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needFilter<SystemListRow>('integrity', t('col.integrity'), (r) => r.integrity),
            needFilter<SystemListRow>('availability', t('col.availability'), (r) => r.availability),
            objectiveFilter<SystemListRow>('rto', t('col.rto'), (r) => r.rto),
            objectiveFilter<SystemListRow>('rpo', t('col.rpo'), (r) => r.rpo),
            {
                key: 'oneWindow',
                label: t('col.oneWindow'),
                values: (r) => [r.windows.hosts === 0 ? 'noHosts' : r.windows.single !== null ? 'yes' : 'no'],
                textOf: (v) => t(`window.one.${v}`),
            },
            { key: 'patchWindow', label: t('col.patchWindows'), values: (r) => r.windows.windows },
            {
                key: 'unmonitored',
                label: t('col.unmonitored'),
                values: (r) => [r.operations.unmonitored ? 'yes' : 'no'],
                textOf: (v) => t(`flag.${v}`),
            },
            {
                key: 'siem',
                label: t('col.siem'),
                values: (r) => [yesNoKey(r.operations.siem)],
                textOf: (v) => t(`flag.${v}`),
            },
            {
                key: 'supportHours',
                label: t('col.supportHours'),
                values: (r) => [r.operations.supportHours ?? noObjective],
                textOf: (v) => (v === noObjective ? t('recovery.none') : t(`enum.SupportHours.${v}`)),
            },
            {
                key: 'supportShorterThanRto',
                label: t('col.supportShorterThanRto'),
                values: (r) => [r.operations.supportShorterThanRto ? 'yes' : 'no'],
                textOf: (v) => t(`flag.${v}`),
            },
            {
                key: 'alertTeam',
                label: t('col.alertTeam'),
                values: (r) => (r.operations.alertTeam ? [r.operations.alertTeam] : []),
            },
            {
                key: 'restoreTest',
                label: t('col.restoreTest'),
                values: (r) => [r.continuity.restoreTest],
                textOf: (v) => t(`restore.${v}`),
            },
            {
                key: 'rpoGap',
                label: t('col.rpoGap'),
                values: (r) => [r.continuity.rpoGap ? 'yes' : 'no'],
                textOf: (v) => t(`flag.${v}`),
            },
            {
                key: 'noDr',
                label: t('col.noDr'),
                values: (r) => [r.continuity.noDrForStrictRto ? 'yes' : 'no'],
                textOf: (v) => t(`flag.${v}`),
            },
            {
                key: 'redundancy',
                label: t('col.redundancy'),
                values: (r) => [r.continuity.redundancy ?? noObjective],
                textOf: (v) => (v === noObjective ? t('recovery.none') : t(`enum.Redundancy.${v}`)),
            },
            {
                key: 'state',
                label: t('field.SoftwareSystem.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.SoftwareSystem.${v}`),
            },
            ownerFilter(),
            { key: 'framework', label: t('col.frameworks'), values: (r) => r.frameworks },
            {
                key: 'signIn',
                label: t('col.signIn'),
                values: (r) => (r.signIn.providers.length ? r.signIn.providers : [noSignInValue]),
                textOf: (v) => (v === noSignInValue ? t('signIn.none') : v),
            },
            {
                key: 'ownPasswords',
                label: t('col.ownPasswords'),
                values: (r) => [r.signIn.ownPasswords ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            {
                key: 'staffMfa',
                label: t('col.staffMfa'),
                values: (r) => [r.signIn.staffMfa ?? noStaff],
                textOf: staffMfaText,
            },
        ],
    };

    // a component's subsystem (D-67): its page, or "(core)"
    const subsystemColumn: TableColumn<ComponentRow> = {
        key: 'subsystem',
        header: t('col.subsystem'),
        text: (r) => r.subsystem || core,
        // the core after the named parts of its system
        sortBy: (r) => `${r.system}/${r.subsystem || '\uffff'}/${r.name}`,
        href: (r) => (r.subsystemId ? `#/subsystems/${r.subsystemId}` : undefined),
    };
    // the Subsystems list (D-66): each with its system, team and the strictest needs of its components (D-68)
    const subsystems: ListDefinition<SubsystemRow> = {
        key: 'subsystems',
        title: t('list.subsystems'),
        read: 'subsystems',
        systemsOf: (r) => [r.systemId],
        rows: (s) => subsystemRows(s, componentRows(s)),
        sort: 'system',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => `${r.system}/${r.name}`,
                href: (r) => `#/systems/${r.systemId}`,
            },
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/subsystems/${r.id}`,
            },
            ownerColumn<SubsystemRow>(),
            {
                key: 'components',
                header: t('col.components'),
                text: (r) => String(r.components),
                sortBy: (r) => r.components,
                sortFirst: 'descending',
            },
            needColumn<SubsystemRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needColumn<SubsystemRow>('integrity', t('col.integrity'), (r) => r.integrity),
            needColumn<SubsystemRow>('availability', t('col.availability'), (r) => r.availability),
            objectiveColumn<SubsystemRow>('rto', t('col.rto'), (r) => r.rto),
            objectiveColumn<SubsystemRow>('rpo', t('col.rpo'), (r) => r.rpo),
            {
                key: 'data',
                header: t('col.data'),
                text: (r) => list(r.data.map(category)),
                sortBy: (r) => r.data.length,
                sortFirst: 'descending',
                wrap: true,
            },
            { key: 'description', header: t('col.description'), text: (r) => r.description, wrap: true },
            {
                key: 'state',
                header: t('field.Subsystem.state'),
                text: (r) => t(`state.Subsystem.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            ownerFilter<SubsystemRow>(),
            ...(['confidentiality', 'integrity', 'availability'] as const).map((d) =>
                needFilter<SubsystemRow>(d, t(`col.${d}`), (r) => r[d]),
            ),
            objectiveFilter<SubsystemRow>('rto', t('col.rto'), (r) => r.rto),
            categoryFilter<SubsystemRow>((r) => r.data),
            {
                key: 'state',
                label: t('field.Subsystem.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Subsystem.${v}`),
            },
        ],
    };

    const components: ListDefinition<ComponentRow> = {
        key: 'components',
        title: t('list.components'),
        // bulk edit (D-53): run the selected components on one host
        bulk: [
            {
                command: 'assignComponentHost',
                input: t('col.host'),
                options: (s) =>
                    s.hosts
                        .filter((h) => h.state === 'Active')
                        .map((h) => ({ value: h.id, label: h.name }))
                        .sort((a, b) => a.label.localeCompare(b.label, 'en')),
                run: (c, r, v) => c.assignComponentHost({ component: r.id as ComponentId, host: v as HostId }),
            },
        ],
        systemsOf: (r) => [r.systemId],
        rows: componentRows,
        sort: 'system',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'component', id: r.id }],
        columns: [
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => `${r.system}/${r.name}`,
                href: (r) => `#/systems/${r.systemId}`,
            },
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/components/${r.id}`,
            },
            subsystemColumn,
            { key: 'kind', header: t('col.kind'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
            environmentColumn<ComponentRow>((r) => r.environment),
            // the data it holds (D-35), with the systems it comes from when they are not only its own
            {
                key: 'data',
                header: t('col.data'),
                text: (r) =>
                    list(
                        r.data.map((d) =>
                            d.own && d.systems.length === 1
                                ? category(d.category)
                                : t('data.from', { category: category(d.category), systems: list(d.systems) }),
                        ),
                    ),
                sortBy: (r) => r.data.length,
                sortFirst: 'descending',
                wrap: true,
            },
            suggestsColumn<ComponentRow>((r) => ({
                has: r.protection.confidentiality.need,
                suggests: r.dataSuggests,
            })),
            {
                key: 'host',
                header: t('col.host'),
                text: (r) => r.host,
                sortBy: (r) => r.host || '\uffff',
                href: (r) => (r.hostId ? `#/hosts/${r.hostId}` : undefined),
                // a decommissioned component is frozen (D-53)
                edit: (r) =>
                    r.state === 'Active'
                        ? { command: 'assignComponentHost', ids: { component: r.id }, from: { host: r.hostId } }
                        : undefined,
            },
            {
                key: 'state',
                header: t('field.Component.state'),
                text: (r) => t(`state.Component.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Decommissioned' ? 'muted' : undefined),
            },
            // the systems it serves and its assessment's reason: on the component's detail (step 4), the list stays readable
            ...protectionColumns<ComponentRow>().slice(0, 3),
            ...recoveryColumns<ComponentRow>(),
            { key: 'frameworks', header: t('col.frameworks'), text: (r) => list(r.frameworks), wrap: true },
            {
                key: 'needs',
                header: t('col.needs'),
                text: (r) => neighbours(r.needs),
                wrap: true,
                sortBy: (r) => r.needs.length,
                sortFirst: 'descending',
            },
            {
                key: 'neededBy',
                header: t('col.neededBy'),
                text: (r) => neighbours(r.neededBy),
                wrap: true,
                sortBy: (r) => r.neededBy.length,
                sortFirst: 'descending',
            },
        ],
        filters: [
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            // "ERP / Finance", "ERP / (core)": a subsystem's name alone repeats across systems (D-67)
            { key: 'subsystem', label: t('col.subsystem'), values: (r) => [partLabel(r.system, r.subsystem)] },
            environmentFilter<ComponentRow>((r) => [r.environment]),
            categoryFilter<ComponentRow>((r) => r.data.map((d) => d.category)),
            {
                key: 'dataFrom',
                label: t('col.dataFrom'),
                values: (r) => sortedUnique(r.data.flatMap((d) => d.systems)),
            },
            suggestsFilter<ComponentRow>((r) => ({
                has: r.protection.confidentiality.need,
                suggests: r.dataSuggests,
            })),
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: kind },
            // a component without a host is found too: "(none)"
            {
                key: 'host',
                label: t('col.host'),
                values: (r) => [r.host || noHost],
                textOf: (v) => (v === noHost ? t('host.none') : v),
            },
            {
                key: 'state',
                label: t('field.Component.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Component.${v}`),
            },
            ...protectionFilters<ComponentRow>(),
            ...recoveryFilters<ComponentRow>(),
            { key: 'framework', label: t('col.frameworks'), values: (r) => r.frameworks },
        ],
    };

    const majors: ListDefinition<MajorRow> = {
        key: 'majors',
        title: t('list.majors'),
        rows: (s) => majorRows(s, today),
        sort: 'support',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'major', id: r.id }],
        columns: [
            {
                key: 'framework',
                header: t('col.framework'),
                text: (r) => r.framework,
                sortBy: (r) => `${r.framework} ${r.major}`,
                href: (r) => `#/frameworks/${r.frameworkId}`,
            },
            { key: 'major', header: t('col.major'), text: (r) => r.major },
            { key: 'category', header: t('col.category'), text: (r) => t(`enum.FrameworkCategory.${r.category}`) },
            {
                key: 'endOfSupport',
                header: t('col.endOfSupport'),
                text: (r) => r.endOfSupport ?? '',
                sortBy: (r) => r.endOfSupport ?? '9999',
            },
            {
                key: 'support',
                header: t('col.support'),
                text: (r) => t(`support.${r.support}`),
                sortBy: (r) => `${String(supportOrder.indexOf(r.support))} ${r.endOfSupport ?? ''} ${r.framework}`,
                tone: (r) => supportTone[r.support],
            },
            {
                key: 'count',
                header: t('col.userCount'),
                text: (r) => String(r.usedBy.length),
                sortBy: (r) => r.usedBy.length,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'usedBy', header: t('col.usedBy'), text: (r) => list(r.usedBy), wrap: true },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
        ],
        filters: [
            { key: 'framework', label: t('col.framework'), values: (r) => [r.framework] },
            {
                key: 'category',
                label: t('col.category'),
                values: (r) => [r.category],
                textOf: (v) => t(`enum.FrameworkCategory.${v}`),
            },
            { key: 'support', label: t('col.support'), values: (r) => [r.support], textOf: (v) => t(`support.${v}`) },
            { key: 'system', label: t('col.systems'), values: (r) => r.systems },
        ],
    };

    const stores: ListDefinition<RemoteStoreRow> = {
        key: 'stores',
        title: t('list.stores'),
        systemsOf: (r) => [r.systemId],
        rows: (s) => {
            const remote = remoteAccess(s);
            return storeRows(s).map((r) => ({ ...r, remote: remote.get(r.id) ?? [] }));
        },
        sort: 'confidentiality',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'component', id: r.id }],
        columns: [
            { key: 'system', header: t('col.system'), text: (r) => r.system, sortBy: (r) => `${r.system}/${r.name}` },
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/components/${r.id}`,
            },
            { key: 'kind', header: t('col.kind'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
            ...protectionColumns<RemoteStoreRow>(),
            { key: 'engine', header: t('col.engine'), text: (r) => list(r.engine), wrap: true },
            { key: 'remote', header: t('col.remote'), text: (r) => list(r.remote), wrap: true },
            {
                key: 'users',
                header: t('col.users'),
                text: (r) => neighbours(r.users),
                wrap: true,
                sortBy: (r) => r.users.length,
                sortFirst: 'descending',
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: kind },
            ...protectionFilters<RemoteStoreRow>(),
            { key: 'engine', label: t('col.engine'), values: (r) => r.engine },
            {
                key: 'remote',
                label: t('col.remote'),
                values: (r) => (r.remote.length > 0 ? r.remote : [noRemote]),
                textOf: (v) => (v === noRemote ? t('remote.none') : v),
            },
        ],
    };

    // the links as a firewall reads them: who reaches what at which interface (its protocol, port and transport, D-18), and
    // how it authenticates
    const end = (system: string | undefined, name: string | undefined): string => `${system ?? ''}/${name ?? ''}`;
    const endpoint = (r: LinkRow): string =>
        r.port == null ? '' : `${r.transport ? t(`enum.Transport.${r.transport}`) : ''} ${String(r.port)}`.trim();
    const auth = (v: string): string => t(`enum.Authentication.${v}`);
    const links: ListDefinition<LinkRow> = {
        key: 'links',
        title: t('list.links'),
        read: 'links',
        rows: linkRows,
        sort: 'source',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'source',
                header: t('col.source'),
                text: (r) => end(r.sourceSystem, r.sourceName),
                sortBy: (r) => `${end(r.sourceSystem, r.sourceName)} ${end(r.targetSystem, r.targetName)}`,
                href: (r) => `#/systems/${r.sourceSystemId}`,
            },
            {
                key: 'kind',
                header: t('col.kind'),
                text: (r) => t(`enum.LinkKind.${r.kind}`),
                href: (r) => `#/components/link-details/${r.id}`,
            },
            {
                key: 'target',
                header: t('col.target'),
                text: (r) => end(r.targetSystem, r.targetName),
                sortBy: (r) => end(r.targetSystem, r.targetName),
            },
            {
                key: 'interface',
                header: t('col.interface'),
                text: (r) => r.interfaceName ?? '',
                sortBy: (r) => r.interfaceName ?? '',
            },
            {
                key: 'protocol',
                header: t('col.protocol'),
                text: (r) => r.protocol ?? '',
                sortBy: (r) => r.protocol ?? '',
            },
            { key: 'port', header: t('col.port'), text: endpoint, sortBy: (r) => r.port ?? 0, align: 'end' },
            {
                key: 'authentication',
                header: t('col.authentication'),
                text: (r) => (r.authentication ? auth(r.authentication) : ''),
                sortBy: (r) => r.authentication ?? '',
                tone: (r) => (r.authentication === 'Anonymous' ? 'warn' : undefined),
            },
            {
                key: 'account',
                header: t('col.account'),
                text: (r) => r.accountName ?? '',
                sortBy: (r) => r.accountName ?? '',
            },
            {
                key: 'crosses',
                header: t('col.crosses'),
                text: (r) =>
                    r.crossing
                        ? r.crossing.crossing === 'inside'
                            ? t('crossing.insideOf', { segment: r.crossing.from })
                            : `${r.crossing.from} → ${r.crossing.to}${r.crossing.crossing === 'up' ? ` (${t('crossing.upNote')})` : ''}`
                        : '',
                // into higher trust first, then by the step
                sortBy: (r) =>
                    r.crossing
                        ? `${String(9 - trustRank(r.crossing.toTrust) + trustRank(r.crossing.fromTrust))} ${r.crossing.from}`
                        : '99',
                wrap: true,
            },
            // a link between environments (a test system calling production): shown, never reported (D-22, D-34)
            {
                key: 'environments',
                header: t('col.environments'),
                text: (r) =>
                    r.sourceEnvironment === r.targetEnvironment
                        ? environmentText(r.sourceEnvironment)
                        : `${environmentText(r.sourceEnvironment)} → ${environmentText(r.targetEnvironment)}`,
                sortBy: (r) =>
                    `${r.sourceEnvironment === r.targetEnvironment ? 1 : 0} ${String(environmentOrder.indexOf(r.sourceEnvironment))}${String(environmentOrder.indexOf(r.targetEnvironment))}`,
                tone: (r) => (r.sourceEnvironment !== r.targetEnvironment ? 'warn' : undefined),
            },
            { key: 'purpose', header: t('col.purpose'), text: (r) => r.purpose ?? '', wrap: true },
            {
                key: 'state',
                header: t('field.Link.state'),
                text: (r) => t(`state.Link.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Removed' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'sourceSystem', label: t('col.sourceSystem'), values: (r) => [r.sourceSystem ?? ''] },
            {
                key: 'crosses',
                label: t('col.crosses'),
                values: (r) => [r.crossing?.crossing ?? 'unknown'],
                textOf: (v) => t(`crossing.${v}`),
            },
            { key: 'targetSystem', label: t('col.targetSystem'), values: (r) => [r.targetSystem ?? ''] },
            // either end in the subsystem (D-67): what a part needs and what needs it
            {
                key: 'subsystem',
                label: t('col.subsystem'),
                values: (r) => sortedUnique([r.sourcePart, r.targetPart]),
            },
            environmentFilter<LinkRow>((r) => [r.sourceEnvironment, r.targetEnvironment]),
            {
                key: 'acrossEnvironments',
                label: t('col.acrossEnvironments'),
                values: (r) => [r.sourceEnvironment === r.targetEnvironment ? 'no' : 'yes'],
                options: [
                    { value: 'yes', label: t('environment.across') },
                    { value: 'no', label: t('environment.within') },
                ],
            },
            {
                key: 'transport',
                label: t('col.transport'),
                values: (r) => (r.transport ? [r.transport] : []),
                textOf: (v) => t(`enum.Transport.${v}`),
            },
            {
                key: 'authentication',
                label: t('col.authentication'),
                values: (r) => [r.authentication ?? 'unknown'],
                textOf: (v) => (v === 'unknown' ? t('auth.unknown') : auth(v)),
            },
            {
                key: 'state',
                label: t('field.Link.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Link.${v}`),
            },
        ],
    };

    // accounts: whose they are, how they prove themselves, when the secret must change next, what uses them (D-15)
    const accounts: ListDefinition<AccountRow> = {
        key: 'accounts',
        title: t('list.accounts'),
        rows: accountRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            { key: 'name', header: t('col.name'), text: (r) => r.name, href: (r) => `#/accounts/${r.id}` },
            { key: 'kind', header: t('col.kind'), text: (r) => t(`enum.AccountKind.${r.kind}`) },
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                href: (r) => (r.systemId ? `#/systems/${r.systemId}` : undefined),
            },
            ownerColumn(),
            {
                key: 'identityProvider',
                header: t('col.identityProvider'),
                text: (r) => r.identityProvider,
                sortBy: (r) => r.identityProvider,
                href: (r) => (r.identityProviderId ? `#/identity-providers/${r.identityProviderId}` : undefined),
            },
            {
                key: 'credential',
                header: t('col.credential'),
                text: (r) =>
                    r.credential
                        ? t(`enum.Credential.${r.credential}`) + (r.certificate ? ` (${r.certificate})` : '')
                        : '',
            },
            {
                key: 'rotationDue',
                header: t('col.rotationDue'),
                text: (r) => r.rotationDue ?? '',
                sortBy: (r) => r.rotationDue ?? '9999',
                tone: (r) =>
                    r.state === 'Active' && r.rotationDue !== null && r.rotationDue < today ? 'bad' : undefined,
            },
            {
                key: 'usedBy',
                header: t('col.usedBy'),
                text: (r) => list(r.usedBy),
                sortBy: (r) => r.usedBy.length,
                sortFirst: 'descending',
                wrap: true,
            },
            {
                key: 'state',
                header: t('field.Account.state'),
                text: (r) => t(`state.Account.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Disabled' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: (v) => t(`enum.AccountKind.${v}`) },
            { key: 'system', label: t('col.system'), values: (r) => (r.system ? [r.system] : []) },
            {
                key: 'identityProvider',
                label: t('col.identityProvider'),
                values: (r) => (r.identityProvider ? [r.identityProvider] : []),
            },
            {
                key: 'credential',
                label: t('col.credential'),
                values: (r) => (r.credential ? [r.credential] : []),
                textOf: (v) => t(`enum.Credential.${v}`),
            },
            {
                key: 'state',
                label: t('field.Account.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Account.${v}`),
            },
        ],
    };

    // certificates: the next to expire first (D-16)
    const certificates: ListDefinition<CertificateRow> = {
        key: 'certificates',
        title: t('list.certificates'),
        read: 'certificates',
        rows: (s) => certificateRows(s, today),
        sort: 'expires',
        rowKey: (r) => r.id,
        columns: [
            { key: 'subject', header: t('col.subject'), text: (r) => r.subject, href: (r) => `#/certificates/${r.id}` },
            { key: 'kind', header: t('col.kind'), text: (r) => t(`enum.CertificateKind.${r.kind}`) },
            { key: 'issuer', header: t('col.issuer'), text: (r) => r.issuer },
            {
                key: 'expires',
                header: t('col.expires'),
                text: (r) => r.expires,
                tone: (r) =>
                    r.state !== 'Active'
                        ? 'muted'
                        : r.daysLeft < 0
                          ? 'bad'
                          : r.daysLeft <= expiringWithinDays
                            ? 'warn'
                            : 'ok',
            },
            { key: 'renewal', header: t('col.renewal'), text: (r) => t(`enum.Renewal.${r.renewal}`) },
            {
                key: 'installedOn',
                header: t('col.installedOn'),
                text: (r) => list(r.installedOn),
                sortBy: (r) => r.installedOn.length,
                sortFirst: 'descending',
                wrap: true,
            },
            { key: 'accounts', header: t('col.accounts'), text: (r) => list(r.accounts) },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.Certificate.state'),
                text: (r) => t(`state.Certificate.${r.state}`),
                sortBy: (r) => r.state,
            },
        ],
        filters: [
            ownerFilter(),
            {
                key: 'kind',
                label: t('col.kind'),
                values: (r) => [r.kind],
                textOf: (v) => t(`enum.CertificateKind.${v}`),
            },
            {
                key: 'renewal',
                label: t('col.renewal'),
                values: (r) => [r.renewal],
                textOf: (v) => t(`enum.Renewal.${v}`),
            },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            {
                key: 'state',
                label: t('field.Certificate.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Certificate.${v}`),
            },
        ],
    };

    // vendors: what they are, the contract and its notice date, the DPA, what they make and support (D-17)
    const vendors: ListDefinition<VendorRow> = {
        key: 'vendors',
        title: t('list.vendors'),
        rows: vendorRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            { key: 'name', header: t('col.name'), text: (r) => r.name, href: (r) => `#/vendors/${r.id}` },
            { key: 'roles', header: t('col.roles'), text: (r) => list(r.roles.map((v) => t(`enum.VendorRole.${v}`))) },
            {
                key: 'contractEnds',
                header: t('col.contractEnds'),
                text: (r) => r.contractEnds ?? '',
                sortBy: (r) => r.contractEnds ?? '9999',
            },
            {
                key: 'noticeBy',
                header: t('col.noticeBy'),
                text: (r) => (r.noticeBy ? `${r.noticeBy} (${r.notice ?? ''})` : ''),
                sortBy: (r) => r.noticeBy ?? '9999',
            },
            {
                key: 'dpa',
                header: t('col.dpa'),
                text: (r) => t(r.dpa ? 'value.yes' : 'value.no'),
                sortBy: (r) => (r.dpa ? 1 : 0),
            },
            { key: 'certifications', header: t('col.certifications'), text: (r) => list(r.certifications) },
            { key: 'makes', header: t('col.makes'), text: (r) => list(r.makes), wrap: true },
            { key: 'supports', header: t('col.supports'), text: (r) => list(r.supports), wrap: true },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.Vendor.state'),
                text: (r) => t(`state.Vendor.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Former' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            { key: 'roles', label: t('col.roles'), values: (r) => r.roles, textOf: (v) => t(`enum.VendorRole.${v}`) },
            {
                key: 'dpa',
                label: t('col.dpa'),
                values: (r) => [r.dpa ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            {
                key: 'state',
                label: t('field.Vendor.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Vendor.${v}`),
            },
        ],
    };

    // hosts (D-23): the operating system and its support, the active components on each and their systems
    const hostKind = (v: string): string => t(`enum.HostKind.${v}`);
    const os = (r: HostRow): string => `${r.os} ${r.osVersion}`.trim();
    const hosts: ListDefinition<HostRow> = {
        key: 'hosts',
        title: t('list.hosts'),
        // bulk edit (D-53): patch the selected hosts in one window
        bulk: [
            {
                command: 'assignHostPatchWindow',
                input: t('col.patchWindow'),
                options: (s) =>
                    s.maintenanceWindows
                        .filter((w) => w.state === 'Active')
                        .map((w) => ({ value: w.id, label: w.name }))
                        .sort((a, b) => a.label.localeCompare(b.label, 'en')),
                run: (c, r, v) =>
                    c.assignHostPatchWindow({ host: r.id as HostId, patchWindow: v as MaintenanceWindowId }),
            },
        ],
        read: 'hosts',
        systemsOf: (r) => r.systemIds,
        rows: (s) => hostRows(s, today),
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'host', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/hosts/${r.id}`,
            },
            { key: 'kind', header: t('col.kind'), text: (r) => hostKind(r.kind), sortBy: (r) => hostKind(r.kind) },
            { key: 'os', header: t('col.os'), text: os, sortBy: os },
            {
                key: 'support',
                header: t('col.osSupport'),
                text: (r) => (r.support ? t(`support.${r.support}`) : ''),
                sortBy: (r) => (r.support ? `${String(supportOrder.indexOf(r.support))} ${r.endOfSupport ?? ''}` : '9'),
                tone: (r) => (r.support && r.state === 'Active' ? supportTone[r.support] : undefined),
            },
            { key: 'endOfSupport', header: t('col.endOfSupport'), text: (r) => r.endOfSupport ?? '' },
            {
                key: 'count',
                header: t('col.components'),
                text: (r) => String(r.components.length),
                sortBy: (r) => r.components.length,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'components', header: t('col.runs'), text: (r) => list(r.components), wrap: true },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            // the environments of what runs on it (D-34); a host shared by production and test shows both
            {
                key: 'environment',
                header: t('col.environment'),
                text: (r) => list(r.environments.map(environmentText)),
                sortBy: (r) => r.environments.map((e) => environmentOrder.indexOf(e)).join(''),
                tone: (r) => (r.environments.length > 1 ? 'warn' : undefined),
            },
            {
                key: 'patchWindow',
                header: t('col.patchWindow'),
                text: (r) => r.patchWindow,
                sortBy: (r) => r.patchWindow || '\uffff',
                href: (r) => (r.patchWindowId ? `#/patch-windows/${r.patchWindowId}` : undefined),
                // a decommissioned host is frozen (D-53)
                edit: (r) =>
                    r.state === 'Active'
                        ? {
                              command: 'assignHostPatchWindow',
                              ids: { host: r.id },
                              from: { patchWindow: r.patchWindowId },
                          }
                        : undefined,
            },
            {
                key: 'nextPatch',
                header: t('col.nextPatch'),
                text: (r) => occurrenceText(r.nextPatch),
                sortBy: (r) => r.nextPatch?.start ?? '9999',
            },
            // when the host is down, everything on it is: the strictest RTO of what runs on it, and what needs it (D-30)
            {
                ...objectiveColumn<HostRow>('rto', t('col.strictestRto'), (r) => r.rto?.objective ?? null),
                text: (r) =>
                    r.rto
                        ? t('recovery.for', { objective: objectiveText(r.rto.objective), component: r.rto.component })
                        : '',
                wrap: true,
            },
            {
                key: 'site',
                header: t('col.site'),
                text: (r) => r.site,
                sortBy: (r) => r.site,
                href: (r) => (r.siteId ? `#/sites/${r.siteId}` : undefined),
            },
            {
                key: 'segment',
                header: t('col.segment'),
                text: (r) => r.segment,
                sortBy: (r) => r.segment,
                href: (r) => (r.segmentId ? `#/segments/${r.segmentId}` : undefined),
            },
            { key: 'switch', header: t('col.switch'), text: (r) => r.connectedTo, sortBy: (r) => r.connectedTo },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.Host.state'),
                text: (r) => t(`state.Host.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Decommissioned' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: hostKind },
            { key: 'os', label: t('col.os'), values: (r) => (r.os ? [r.os] : []) },
            {
                key: 'support',
                label: t('col.osSupport'),
                values: (r) => (r.support ? [r.support] : []),
                textOf: (v) => t(`support.${v}`),
            },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            environmentFilter<HostRow>((r) => r.environments),
            objectiveFilter<HostRow>('rto', t('col.strictestRto'), (r) => r.rto?.objective ?? null),
            {
                key: 'patchWindow',
                label: t('col.patchWindow'),
                values: (r) => [r.patchWindow || noSite],
                textOf: (v) => (v === noSite ? t('window.none') : v),
            },
            {
                key: 'site',
                label: t('col.site'),
                values: (r) => [r.site || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            {
                key: 'segment',
                label: t('col.segment'),
                values: (r) => [r.segment || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            {
                key: 'switch',
                label: t('col.switch'),
                values: (r) => [r.connectedTo || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            ownerFilter(),
            {
                key: 'state',
                label: t('field.Host.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Host.${v}`),
            },
        ],
    };

    // devices (D-62): single devices or groups, with firmware support, where they are and what reaches them (D-63)
    const deviceType = (v: string): string => t(`enum.DeviceType.${v}`);
    const deviceLinks = (ns: readonly DeviceNeighbour[]): string =>
        list(
            ns.map((n) =>
                n.segment
                    ? t('device.linkIn', { end: n.label, kind: t(`enum.LinkKind.${n.kind}`), segment: n.segment })
                    : `${n.label} (${t(`enum.LinkKind.${n.kind}`)})`,
            ),
        );
    const devices: ListDefinition<DeviceItemRow> = {
        key: 'devices',
        title: t('list.devices'),
        read: 'devices',
        systemsOf: (r) => (r.systemId ? [r.systemId] : []),
        rows: (s) => deviceItemRows(s, today),
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'device', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/devices/${r.id}`,
            },
            { key: 'kind', header: t('col.kind'), text: (r) => deviceType(r.kind), sortBy: (r) => deviceType(r.kind) },
            // a group as "×120", a single device as 1
            {
                key: 'quantity',
                header: t('col.quantity'),
                text: (r) => (r.grouped ? `×${String(r.quantity)}` : '1'),
                sortBy: (r) => r.quantity,
                sortFirst: 'descending',
                align: 'end',
            },
            {
                key: 'site',
                header: t('col.site'),
                text: (r) => r.site,
                sortBy: (r) => `${r.site}/${r.location}`,
                href: (r) => (r.siteId ? `#/sites/${r.siteId}` : undefined),
            },
            { key: 'location', header: t('col.floorOrRoom'), text: (r) => r.location, sortBy: (r) => r.location },
            {
                key: 'segment',
                header: t('col.segment'),
                text: (r) => (r.trust ? `${r.segment} (${t(`enum.TrustLevel.${r.trust}`)})` : r.segment),
                sortBy: (r) => r.segment,
                href: (r) => (r.segmentId ? `#/segments/${r.segmentId}` : undefined),
            },
            { key: 'firmware', header: t('col.firmware'), text: (r) => r.firmware, sortBy: (r) => r.firmware },
            {
                key: 'support',
                header: t('col.firmwareSupport'),
                text: (r) => (r.support ? t(`support.${r.support}`) : ''),
                sortBy: (r) => (r.support ? `${String(supportOrder.indexOf(r.support))} ${r.endOfSupport ?? ''}` : '9'),
                tone: (r) => (r.support && r.state === 'Active' ? supportTone[r.support] : undefined),
            },
            { key: 'endOfSupport', header: t('col.endOfSupport'), text: (r) => r.endOfSupport ?? '' },
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => r.system || '\uffff',
                href: (r) => (r.systemId ? `#/systems/${r.systemId}` : undefined),
            },
            // its subsystem (D-68), or "(core)" when it belongs to a system but to none of its subsystems
            {
                key: 'subsystem',
                header: t('col.subsystem'),
                text: (r) => (r.systemId ? r.subsystem || core : ''),
                sortBy: (r) => `${r.system}/${r.subsystem || '\uffff'}`,
                href: (r) => (r.subsystemId ? `#/subsystems/${r.subsystemId}` : undefined),
            },
            ownerColumn(),
            { key: 'interfaces', header: t('col.interfaces'), text: (r) => list(r.interfaces), wrap: true },
            {
                key: 'neededBy',
                header: t('col.reachedBy'),
                text: (r) => deviceLinks(r.neededBy),
                wrap: true,
                sortBy: (r) => r.neededBy.length,
                sortFirst: 'descending',
            },
            {
                key: 'needs',
                header: t('col.needs'),
                text: (r) => deviceLinks(r.needs),
                wrap: true,
                sortBy: (r) => r.needs.length,
                sortFirst: 'descending',
            },
            // inherited along the links like a component's (D-11, D-30): what uses it raises it
            ...protectionColumns<DeviceItemRow>().slice(0, 4),
            ...recoveryColumns<DeviceItemRow>(),
            {
                key: 'patchWindow',
                header: t('col.patchWindow'),
                text: (r) => r.patchWindow,
                sortBy: (r) => r.patchWindow || '\uffff',
                href: (r) => (r.patchWindowId ? `#/patch-windows/${r.patchWindowId}` : undefined),
            },
            { key: 'vendor', header: t('col.vendor'), text: (r) => r.vendor, sortBy: (r) => r.vendor },
            { key: 'model', header: t('col.model'), text: (r) => r.model },
            {
                key: 'state',
                header: t('field.Device.state'),
                text: (r) => t(`state.Device.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Decommissioned' ? 'muted' : undefined),
            },
        ],
        filters: [
            // the model's tabs (OT, Printers, IoT) set it
            { key: 'area', label: t('col.area'), values: (r) => [r.area], textOf: (v) => t(`enum.DeviceArea.${v}`) },
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: deviceType },
            {
                key: 'grouped',
                label: t('col.grouped'),
                values: (r) => [r.grouped ? 'group' : 'single'],
                textOf: (v) => t(`device.${v}`),
            },
            {
                key: 'support',
                label: t('col.firmwareSupport'),
                values: (r) => (r.support ? [r.support] : []),
                textOf: (v) => t(`support.${v}`),
            },
            {
                key: 'site',
                label: t('col.site'),
                values: (r) => [r.site || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            { key: 'location', label: t('col.floorOrRoom'), values: (r) => (r.location ? [r.location] : []) },
            {
                key: 'segment',
                label: t('col.segment'),
                values: (r) => [r.segment || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            { key: 'system', label: t('col.system'), values: (r) => (r.system ? [r.system] : []) },
            // "Production line 3 (SCADA) / Control": a subsystem's name alone repeats across systems (D-67)
            {
                key: 'subsystem',
                label: t('col.subsystem'),
                values: (r) => (r.system ? [partLabel(r.system, r.subsystem)] : []),
            },
            ownerFilter(),
            ...protectionFilters<DeviceItemRow>().filter((f) => f.key !== 'assessment'),
            ...recoveryFilters<DeviceItemRow>(),
            {
                key: 'patchWindow',
                label: t('col.patchWindow'),
                values: (r) => [r.patchWindow || noSite],
                textOf: (v) => (v === noSite ? t('window.none') : v),
            },
            { key: 'vendor', label: t('col.vendor'), values: (r) => (r.vendor ? [r.vendor] : []) },
            {
                key: 'state',
                label: t('field.Device.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Device.${v}`),
            },
        ],
    };

    // sites (D-24): where hosts are, what runs there and which sites each is joined to
    const siteKind = (v: string): string => t(`enum.SiteKind.${v}`);
    const sites: ListDefinition<SiteRow> = {
        key: 'sites',
        title: t('list.sites'),
        read: 'sites',
        systemsOf: (r) => r.systemIds,
        rows: siteRows,
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'site', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/sites/${r.id}`,
            },
            { key: 'kind', header: t('col.kind'), text: (r) => siteKind(r.kind), sortBy: (r) => siteKind(r.kind) },
            { key: 'location', header: t('col.location'), text: (r) => r.location, wrap: true },
            { key: 'provider', header: t('col.provider'), text: (r) => r.provider, sortBy: (r) => r.provider },
            {
                key: 'count',
                header: t('col.hosts'),
                text: (r) => String(r.hosts.length),
                sortBy: (r) => r.hosts.length,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            { key: 'connectedTo', header: t('col.connectedTo'), text: (r) => list(r.connectedTo), wrap: true },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.Site.state'),
                text: (r) => t(`state.Site.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Closed' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: siteKind },
            { key: 'provider', label: t('col.provider'), values: (r) => (r.provider ? [r.provider] : []) },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            {
                key: 'state',
                label: t('field.Site.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Site.${v}`),
            },
        ],
    };

    // site connections (D-24): the line or VPN, its provider and contract, the links it carries and the other paths between
    // its sites ("the VPN is down: what is affected?")
    const connectionKind = (v: string): string => t(`enum.SiteConnectionKind.${v}`);
    const ends = (r: SiteConnectionRow): string[] => [r.site, r.peer];
    const siteConnections: ListDefinition<SiteConnectionRow> = {
        key: 'siteConnections',
        title: t('list.siteConnections'),
        read: 'siteConnections',
        systemsOf: (r) => r.systemIds,
        rows: siteConnectionRows,
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'siteConnection', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/site-connections/${r.id}`,
            },
            {
                key: 'kind',
                header: t('col.kind'),
                text: (r) => connectionKind(r.kind),
                sortBy: (r) => connectionKind(r.kind),
            },
            {
                key: 'sites',
                header: t('col.sites'),
                text: (r) => `${r.site} – ${r.peer}`,
                sortBy: (r) => `${r.site} ${r.peer}`,
            },
            { key: 'provider', header: t('col.provider'), text: (r) => r.provider, sortBy: (r) => r.provider },
            {
                key: 'bandwidth',
                header: t('col.bandwidth'),
                text: (r) => (r.bandwidth === null ? '' : String(r.bandwidth)),
                sortBy: (r) => r.bandwidth ?? -1,
                sortFirst: 'descending',
                align: 'end',
            },
            {
                key: 'redundant',
                header: t('col.redundant'),
                text: (r) => t(r.redundant ? 'value.yes' : 'value.no'),
                sortBy: (r) => (r.redundant ? 1 : 0),
            },
            {
                key: 'count',
                header: t('col.carries'),
                text: (r) => String(r.carries.length),
                sortBy: (r) => r.carries.length,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'carries', header: t('col.links'), text: (r) => list(r.carries), wrap: true },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            { key: 'otherPaths', header: t('col.otherPaths'), text: (r) => list(r.otherPaths), wrap: true },
            // the firewalls it ends on at each site (D-38)
            {
                key: 'endsOn',
                header: t('col.endsOn'),
                text: (r) => (r.siteDevice || r.peerDevice ? `${r.siteDevice || '?'} – ${r.peerDevice || '?'}` : ''),
            },
            {
                key: 'contractEnds',
                header: t('col.contractEnds'),
                text: (r) => r.contractEnds ?? '',
                sortBy: (r) => r.contractEnds ?? '9999',
            },
            {
                key: 'state',
                header: t('field.SiteConnection.state'),
                text: (r) => t(`state.SiteConnection.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Ended' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: connectionKind },
            { key: 'sites', label: t('col.sites'), values: ends },
            { key: 'provider', label: t('col.provider'), values: (r) => (r.provider ? [r.provider] : []) },
            {
                key: 'redundant',
                label: t('col.redundant'),
                values: (r) => [r.redundant ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            {
                key: 'state',
                label: t('field.SiteConnection.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.SiteConnection.${v}`),
            },
        ],
    };

    // segments (D-25): trust level, VLAN and ranges, the hosts in each, and where its links come from and go to
    const trust = (v: string): string => t(`enum.TrustLevel.${v}`);
    const segments: ListDefinition<SegmentRow> = {
        key: 'segments',
        title: t('list.segments'),
        read: 'segments',
        systemsOf: (r) => r.systemIds,
        rows: segmentRows,
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'segment', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/segments/${r.id}`,
            },
            { key: 'trust', header: t('col.trust'), text: (r) => trust(r.trust), sortBy: (r) => trustRank(r.trust) },
            {
                key: 'vlan',
                header: t('col.vlan'),
                text: (r) => (r.vlan === null ? '' : String(r.vlan)),
                sortBy: (r) => r.vlan ?? 0,
                align: 'end',
            },
            { key: 'cidrs', header: t('col.cidrs'), text: (r) => list(r.cidrs), wrap: true },
            {
                key: 'site',
                header: t('col.site'),
                text: (r) => r.site,
                sortBy: (r) => r.site,
                href: (r) => (r.siteId ? `#/sites/${r.siteId}` : undefined),
            },
            {
                key: 'count',
                header: t('col.hosts'),
                text: (r) => String(r.hosts.length),
                sortBy: (r) => r.hosts.length,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            // the devices in it (D-62), a group with its count
            { key: 'devices', header: t('list.devices'), text: (r) => list(r.devices), wrap: true },
            { key: 'reachedFrom', header: t('col.reachedFrom'), text: (r) => list(r.reachedFrom), wrap: true },
            {
                key: 'fromLowerTrust',
                header: t('col.fromLowerTrust'),
                text: (r) => String(r.fromLowerTrust),
                sortBy: (r) => r.fromLowerTrust,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'reaches', header: t('col.reaches'), text: (r) => list(r.reaches), wrap: true },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.Segment.state'),
                text: (r) => t(`state.Segment.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            { key: 'trust', label: t('col.trust'), values: (r) => [r.trust], textOf: trust },
            {
                key: 'site',
                label: t('col.site'),
                values: (r) => [r.site || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            {
                key: 'state',
                label: t('field.Segment.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Segment.${v}`),
            },
        ],
    };

    // client networks (D-26): remote access, its gateway, MFA, and what its clients may reach with the highest need there
    const clientNetworks: ListDefinition<ClientNetworkRow> = {
        key: 'clientNetworks',
        title: t('list.clientNetworks'),
        read: 'clientNetworks',
        systemsOf: (r) => r.systemIds,
        rows: clientNetworkRows,
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'clientNetwork', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/client-networks/${r.id}`,
            },
            { key: 'trust', header: t('col.trust'), text: (r) => trust(r.trust), sortBy: (r) => trustRank(r.trust) },
            {
                key: 'mfa',
                header: t('col.mfa'),
                text: (r) => t(r.mfa ? 'value.yes' : 'value.no'),
                sortBy: (r) => (r.mfa ? 1 : 0),
            },
            // where its clients sign in, and so who asks for the second factor (D-33)
            {
                key: 'identityProvider',
                header: t('col.signsInWith'),
                text: (r) => r.identityProvider,
                sortBy: (r) => r.identityProvider,
                href: (r) => (r.identityProviderId ? `#/identity-providers/${r.identityProviderId}` : undefined),
            },
            // the firewall its clients arrive at (D-38)
            {
                key: 'gatewayDevice',
                header: t('col.gatewayDevice'),
                text: (r) => r.gatewayDevice,
                sortBy: (r) => r.gatewayDevice,
            },
            {
                key: 'clients',
                header: t('col.clients'),
                text: (r) => (r.clients === null ? '' : String(r.clients)),
                sortBy: (r) => r.clients ?? 0,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'pool', header: t('col.pool'), text: (r) => list(r.pool), wrap: true },
            {
                key: 'gateway',
                header: t('col.gateway'),
                text: (r) => `${r.site} · ${r.segment}`,
                sortBy: (r) => r.site,
            },
            {
                key: 'reaches',
                header: t('col.mayReach'),
                text: (r) => list([...r.reachesSegments, ...r.reachesSystems]),
                wrap: true,
            },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            {
                key: 'highest',
                header: t('col.highestNeed'),
                text: (r) => (r.highest ? need(r.highest) : ''),
                sortBy: (r) => (r.highest ? needRank[r.highest] : 0),
                sortFirst: 'descending',
            },
            { key: 'veryHigh', header: t('col.veryHigh'), text: (r) => list(r.veryHigh), wrap: true },
            { key: 'provider', header: t('col.provider'), text: (r) => r.provider, sortBy: (r) => r.provider },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.ClientNetwork.state'),
                text: (r) => t(`state.ClientNetwork.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            { key: 'trust', label: t('col.trust'), values: (r) => [r.trust], textOf: trust },
            {
                key: 'mfa',
                label: t('col.mfa'),
                values: (r) => [r.mfa ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            {
                key: 'identityProvider',
                label: t('col.signsInWith'),
                values: (r) => (r.identityProvider ? [r.identityProvider] : []),
            },
            {
                key: 'highest',
                label: t('col.highestNeed'),
                values: (r) => (r.highest ? [r.highest] : []),
                textOf: need,
            },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            {
                key: 'state',
                label: t('field.ClientNetwork.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.ClientNetwork.${v}`),
            },
        ],
    };

    // wireless networks (D-41): how an SSID signs its clients in, where they drop in, and what they may reach with the
    // highest need there; a shared password or an open network is a column and a filter, never a finding (D-22)
    const accessText = (v: string): string => t(`access.${v}`);
    const wireless: ListDefinition<WirelessRow> = {
        key: 'wireless',
        title: t('list.wireless'),
        read: 'wirelessNetworks',
        systemsOf: (r) => r.systemIds,
        rows: wirelessRows,
        sort: 'ssid',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'ssid',
                header: t('col.ssid'),
                text: (r) => r.ssid,
                sortBy: (r) => r.ssid,
                href: (r) => `#/wireless/${r.id}`,
            },
            {
                key: 'purpose',
                header: t('col.purpose'),
                text: (r) => t(`enum.WirelessPurpose.${r.purpose}`),
                sortBy: (r) => r.purpose,
            },
            {
                key: 'security',
                header: t('col.security'),
                text: (r) => t(`enum.WirelessSecurity.${r.security}`),
                sortBy: (r) => r.security,
            },
            {
                key: 'access',
                header: t('col.access'),
                text: (r) => accessText(r.access),
                sortBy: (r) => r.access,
                tone: (r) => (r.access === 'enterprise' ? undefined : 'warn'),
            },
            {
                key: 'identityProvider',
                header: t('col.signsInWith'),
                text: (r) => r.identityProvider,
                sortBy: (r) => r.identityProvider,
                href: (r) => (r.identityProviderId ? `#/identity-providers/${r.identityProviderId}` : undefined),
            },
            { key: 'segment', header: t('col.dropsInto'), text: (r) => r.segment, sortBy: (r) => r.segment },
            { key: 'trust', header: t('col.trust'), text: (r) => trust(r.trust), sortBy: (r) => trustRank(r.trust) },
            { key: 'sites', header: t('col.broadcastAt'), text: (r) => list(r.sites), wrap: true },
            { key: 'controller', header: t('col.controller'), text: (r) => r.controller, sortBy: (r) => r.controller },
            {
                key: 'reaches',
                header: t('col.mayReach'),
                text: (r) => list([...r.reachesSegments, ...r.reachesSystems]),
                wrap: true,
            },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            {
                key: 'highest',
                header: t('col.highestNeed'),
                text: (r) => (r.highest ? need(r.highest) : ''),
                sortBy: (r) => (r.highest ? needRank[r.highest] : 0),
                sortFirst: 'descending',
            },
            { key: 'veryHigh', header: t('col.veryHigh'), text: (r) => list(r.veryHigh), wrap: true },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.WirelessNetwork.state'),
                text: (r) => t(`state.WirelessNetwork.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            {
                key: 'purpose',
                label: t('col.purpose'),
                values: (r) => [r.purpose],
                textOf: (v) => t(`enum.WirelessPurpose.${v}`),
            },
            // the model's tab "WPA2 shared password" fixes this filter (a tab keeps the rows by the filter of its key)
            {
                key: 'security',
                label: t('col.security'),
                values: (r) => [r.security],
                textOf: (v) => t(`enum.WirelessSecurity.${v}`),
            },
            { key: 'access', label: t('col.access'), values: (r) => [r.access], textOf: accessText },
            { key: 'trust', label: t('col.trust'), values: (r) => [r.trust], textOf: trust },
            { key: 'sites', label: t('col.broadcastAt'), values: (r) => r.sites },
            {
                key: 'highest',
                label: t('col.highestNeed'),
                values: (r) => (r.highest ? [r.highest] : []),
                textOf: need,
            },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
            {
                key: 'state',
                label: t('field.WirelessNetwork.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.WirelessNetwork.${v}`),
            },
        ],
    };

    // exposed interfaces (D-27): what the internet and partners can reach, where it sits and what it holds
    const exposure = (v: string): string => t(`enum.Exposure.${v}`);
    const exposed: ListDefinition<ExposedRow> = {
        key: 'exposed',
        title: t('list.exposed'),
        systemsOf: (r) => (r.systemId ? [r.systemId] : []),
        rows: exposedRows,
        sort: 'exposure',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'interface',
                header: t('col.interface'),
                text: (r) => r.label,
                sortBy: (r) => r.label,
                href: (r) => `#/components/interface-details/${r.id}`,
            },
            {
                key: 'exposure',
                header: t('col.exposure'),
                text: (r) => exposure(r.exposure),
                sortBy: (r) => `${String(exposures.indexOf(r.exposure))} ${r.label}`,
            },
            { key: 'offers', header: t('col.offers'), text: (r) => r.offers },
            {
                key: 'host',
                header: t('col.host'),
                text: (r) => r.host,
                sortBy: (r) => r.host,
                href: (r) => (r.hostId ? `#/hosts/${r.hostId}` : undefined),
            },
            { key: 'segment', header: t('col.segment'), text: (r) => r.segment, sortBy: (r) => r.segment },
            {
                key: 'trust',
                header: t('col.trust'),
                text: (r) => (r.trust ? trust(r.trust) : ''),
                sortBy: (r) => (r.trust ? trustRank(r.trust) : -1),
            },
            { key: 'site', header: t('col.site'), text: (r) => r.site, sortBy: (r) => r.site },
            needColumn<ExposedRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needColumn<ExposedRow>('integrity', t('col.integrity'), (r) => r.integrity),
            needColumn<ExposedRow>('availability', t('col.availability'), (r) => r.availability),
            {
                key: 'linksIn',
                header: t('col.linksIn'),
                text: (r) => String(r.linksIn),
                sortBy: (r) => r.linksIn,
                sortFirst: 'descending',
                align: 'end',
            },
        ],
        filters: [
            { key: 'exposure', label: t('col.exposure'), values: (r) => [r.exposure], textOf: exposure },
            {
                key: 'trust',
                label: t('col.trust'),
                values: (r) => [r.trust ?? noSite],
                textOf: (v) => (v === noSite ? t('site.none') : trust(v)),
            },
            { key: 'system', label: t('col.systems'), values: (r) => [r.system] },
            needFilter<ExposedRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
        ],
    };

    // required openings (D-28): what the firewalls must let through, derived from the links and the remote access
    const portText = (r: OpeningRow): string =>
        r.port === null ? '' : `${String(r.port)}${r.transport ? `/${t(`enum.Transport.${r.transport}`)}` : ''}`;
    const side = (name: string, segment: string): string => (segment ? `${name} (${segment})` : name);
    const openings: ListDefinition<OpeningRow> = {
        key: 'openings',
        title: t('list.openings'),
        systemsOf: (r) => r.systemIds,
        rows: openingRows,
        sort: 'from',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'from',
                header: t('col.from'),
                text: (r) => side(r.from, r.fromSegment),
                sortBy: (r) => `${r.from} ${r.to}`,
            },
            { key: 'sources', header: t('col.sourceAddresses'), text: (r) => list(r.sources), wrap: true },
            { key: 'to', header: t('col.to'), text: (r) => side(r.to, r.toSegment), sortBy: (r) => r.to },
            {
                key: 'destinations',
                header: t('col.destinationAddresses'),
                text: (r) => list(r.destinations),
                wrap: true,
            },
            { key: 'protocol', header: t('col.protocol'), text: (r) => r.protocol, sortBy: (r) => r.protocol },
            { key: 'port', header: t('col.port'), text: portText, sortBy: (r) => r.port ?? 0, align: 'end' },
            {
                key: 'firewall',
                header: t('col.firewall'),
                // the firewalls or HA groups it passes (D-38, D-39), else whether it passes one at all
                text: (r) =>
                    r.through.length > 0
                        ? list(r.through.map((p) => (p.mode ? `${p.name} (${t(`enum.HaMode.${p.mode}`)})` : p.name)))
                        : t(`firewall.${r.firewall}`),
                sortBy: (r) => ['yes', 'unknown', 'no'].indexOf(r.firewall),
            },
            {
                key: 'crossing',
                header: t('col.crosses'),
                text: (r) => (r.crossing ? t(`crossing.${r.crossing}`) : ''),
                sortBy: (r) => (r.crossing ? ['up', 'level', 'down', 'inside'].indexOf(r.crossing) : 9),
            },
            { key: 'reasons', header: t('col.reasons'), text: (r) => list(r.reasons), wrap: true },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
        ],
        filters: [
            {
                key: 'firewall',
                label: t('col.firewall'),
                values: (r) => [r.firewall],
                textOf: (v) => t(`firewall.${v}`),
            },
            {
                key: 'crossing',
                label: t('col.crosses'),
                values: (r) => [r.crossing ?? 'unknown'],
                textOf: (v) => t(`crossing.${v}`),
            },
            {
                key: 'remote',
                label: t('col.remote'),
                values: (r) => [r.remote ?? noRemote],
                textOf: (v) => (v === noRemote ? t('remote.links') : v),
            },
            {
                key: 'through',
                label: t('col.throughFirewall'),
                values: (r) => (r.through.length > 0 ? r.through.map((p) => p.name) : [noSite]),
                textOf: (v) => (v === noSite ? t('through.none') : v),
            },
            { key: 'protocol', label: t('col.protocol'), values: (r) => [r.protocol] },
            { key: 'systems', label: t('col.systems'), values: (r) => r.systems },
        ],
    };

    // patch windows (D-32): when each comes next, its hosts and what goes down in it
    const frequency = (v: string): string => t(`enum.WindowFrequency.${v}`);
    const patchWindows: ListDefinition<WindowRow> = {
        key: 'patchWindows',
        title: t('list.patchWindows'),
        read: 'maintenanceWindows',
        systemsOf: (r) => [...r.impact.down],
        rows: (s) => windowRows(s, now),
        sort: 'next',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'patchWindow', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/patch-windows/${r.id}`,
            },
            {
                key: 'frequency',
                header: t('col.frequency'),
                text: (r) => frequency(r.frequency),
                sortBy: (r) => r.frequency,
            },
            { key: 'schedule', header: t('col.schedule'), text: schedule, wrap: true },
            { key: 'timeZone', header: t('col.timeZone'), text: (r) => r.timeZone },
            {
                key: 'next',
                header: t('col.nextPatch'),
                text: (r) => occurrenceText(r.next),
                sortBy: (r) => r.next?.start ?? '9999',
                tone: (r) => (r.next?.running ? 'warn' : undefined),
            },
            {
                key: 'hosts',
                header: t('col.hosts'),
                text: (r) => String(r.hosts ?? 0),
                sortBy: (r) => r.hosts ?? 0,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'down', header: t('col.downSystems'), text: (r) => list(r.downSystems), wrap: true },
            { key: 'needing', header: t('col.needingSystems'), text: (r) => list(r.needingSystems), wrap: true },
            objectiveColumn<WindowRow>('rto', t('col.strictestRto'), (r) => r.strictestRto),
            ownerColumn(),
            {
                key: 'state',
                header: t('field.MaintenanceWindow.state'),
                text: (r) => t(`state.MaintenanceWindow.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'frequency', label: t('col.frequency'), values: (r) => [r.frequency], textOf: frequency },
            { key: 'down', label: t('col.downSystems'), values: (r) => r.downSystems },
            ownerFilter(),
            {
                key: 'state',
                label: t('field.MaintenanceWindow.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.MaintenanceWindow.${v}`),
            },
        ],
    };

    // what goes down in a window: the systems on its hosts, and those that need them along the links (the map's V3)
    const patchImpact: ListDefinition<ImpactRow> = {
        key: 'patchImpact',
        title: t('list.patchImpact'),
        systemsOf: (r) => [r.systemId],
        rows: (s) => impactRows(s, now),
        sort: 'window',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'window',
                header: t('col.patchWindow'),
                text: (r) => r.window,
                sortBy: (r) => `${r.window}/${r.how}/${r.system}`,
                href: (r) => `#/patch-windows/${r.windowId}`,
            },
            {
                key: 'next',
                header: t('col.nextPatch'),
                text: (r) => occurrenceText(r.next),
                sortBy: (r) => r.next?.start ?? '9999',
            },
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => r.system,
                href: (r) => `#/systems/${r.systemId}`,
            },
            {
                key: 'how',
                header: t('col.how'),
                text: (r) => t(`window.how.${r.how}`),
                sortBy: (r) => r.how,
                tone: (r) => (r.how === 'down' ? 'warn' : undefined),
            },
            // the subsystems hit: "Finance, HR" of the ERP (D-67)
            { key: 'subsystems', header: t('col.subsystems'), text: (r) => list(r.subsystems), wrap: true },
            { key: 'through', header: t('col.through'), text: (r) => list(r.through), wrap: true },
            ownerColumn(),
            objectiveColumn<ImpactRow>('rto', t('col.rto'), (r) => r.rto),
        ],
        filters: [
            ownerFilter(),
            { key: 'window', label: t('col.patchWindow'), values: (r) => [r.window] },
            { key: 'how', label: t('col.how'), values: (r) => [r.how], textOf: (v) => t(`window.how.${v}`) },
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            objectiveFilter<ImpactRow>('rto', t('col.rto'), (r) => r.rto),
        ],
    };

    // backups (D-48): what each backs up, where, how often against the RPO it must meet, and its last restore test
    const frequencyText = (f: string): string => t(`enum.BackupFrequency.${f}`);
    const backups: ListDefinition<BackupRow> = {
        key: 'backups',
        title: t('list.backups'),
        read: 'backups',
        systemsOf: (r) => (r.systemId ? [r.systemId] : []),
        rows: (s) => backupRows(s, today),
        sort: 'of',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'of',
                header: t('col.backsUp'),
                text: (r) => r.of,
                sortBy: (r) => r.of,
                href: (r) => (r.componentId ? `#/components/${r.componentId}` : `#/systems/${r.systemId}`),
            },
            {
                key: 'scope',
                header: t('col.scope'),
                text: (r) => r.scope,
                sortBy: (r) => r.scope,
                href: (r) => `#/backups/${r.id}`,
                wrap: true,
            },
            { key: 'where', header: t('col.where'), text: (r) => r.where, sortBy: (r) => r.where },
            {
                key: 'frequency',
                header: t('col.frequency'),
                text: (r) => frequencyText(r.frequency),
                sortBy: (r) => frequencyMinutes[r.frequency],
            },
            objectiveColumn<BackupRow>('rpo', t('col.rpo'), (r) => r.rpo),
            {
                key: 'tooRare',
                header: t('col.rpoGap'),
                text: (r) => (r.tooRare ? t('flag.yes') : ''),
                sortBy: (r) => (r.tooRare ? 0 : 1),
                tone: (r) => (r.tooRare ? 'warn' : undefined),
            },
            {
                key: 'retention',
                header: t('col.retentionDays'),
                text: (r) => (r.retentionDays === null ? '' : String(r.retentionDays)),
                sortBy: (r) => r.retentionDays ?? -1,
                align: 'end',
            },
            {
                key: 'restoreTest',
                header: t('col.restoreTest'),
                text: (r) => r.lastRestoreTest ?? t('restore.never'),
                sortBy: (r) => r.lastRestoreTest ?? '0',
                tone: (r) => (r.restoreTest === 'recent' ? undefined : 'warn'),
            },
            {
                key: 'state',
                header: t('field.Backup.state'),
                text: (r) => t(`state.Backup.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'frequency', label: t('col.frequency'), values: (r) => [r.frequency], textOf: frequencyText },
            objectiveFilter<BackupRow>('rpo', t('col.rpo'), (r) => r.rpo),
            {
                key: 'tooRare',
                label: t('col.rpoGap'),
                values: (r) => [r.tooRare ? 'yes' : 'no'],
                textOf: (v) => t(`flag.${v}`),
            },
            {
                key: 'restoreTest',
                label: t('col.restoreTest'),
                values: (r) => [r.restoreTest],
                textOf: (v) => t(`restore.${v}`),
            },
            { key: 'where', label: t('col.where'), values: (r) => (r.where ? [r.where] : []) },
            {
                key: 'state',
                label: t('field.Backup.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Backup.${v}`),
            },
        ],
    };

    // the windows of the next four weeks, earliest first
    const patchCalendar: ListDefinition<UpcomingRow> = {
        key: 'patchCalendar',
        title: t('list.patchCalendar'),
        systemsOf: (r) => r.downSystemIds,
        rows: (s) => upcomingRows(s, now),
        sort: 'start',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'start',
                header: t('col.when'),
                text: (r) => occurrenceText(r.occurrence),
                sortBy: (r) => r.occurrence.start,
                tone: (r) => (r.occurrence.running ? 'warn' : undefined),
            },
            {
                key: 'weekday',
                header: t('col.weekday'),
                text: (r) => t(`enum.Weekday.${r.weekday}`),
            },
            {
                key: 'window',
                header: t('col.patchWindow'),
                text: (r) => r.window,
                sortBy: (r) => r.window,
                href: (r) => `#/patch-windows/${r.windowId}`,
            },
            { key: 'timeZone', header: t('col.timeZone'), text: (r) => r.timeZone },
            {
                key: 'hosts',
                header: t('col.hosts'),
                text: (r) => String(r.hosts),
                sortBy: (r) => r.hosts,
                align: 'end',
            },
            { key: 'down', header: t('col.downSystems'), text: (r) => list(r.downSystems), wrap: true },
            { key: 'needing', header: t('col.needingSystems'), text: (r) => list(r.needingSystems), wrap: true },
            objectiveColumn<UpcomingRow>('rto', t('col.strictestRto'), (r) => r.strictestRto),
        ],
        filters: [
            { key: 'window', label: t('col.patchWindow'), values: (r) => [r.window] },
            { key: 'down', label: t('col.downSystems'), values: (r) => r.downSystems },
        ],
    };

    // identity providers (D-29): where each runs, MFA, and the providers on both sides of its synchronisations and trusts
    const runsAt = (r: IdentityProviderRow): string => (r.cloud ? inCloud : r.site || nowhere);
    const runsAtText = (v: string): string =>
        v === inCloud ? t('runsAt.cloud') : v === nowhere ? t('runsAt.none') : v;
    const identityProviders: ListDefinition<IdentityProviderRow> = {
        key: 'identityProviders',
        title: t('list.identityProviders'),
        read: 'identityProviders',
        systemsOf: (r) => r.systemIds,
        rows: identityProviderRows,
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'identityProvider', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/identity-providers/${r.id}`,
            },
            {
                key: 'kind',
                header: t('col.kind'),
                text: (r) => t(`enum.IdentityProviderKind.${r.kind}`),
                sortBy: (r) => r.kind,
            },
            { key: 'product', header: t('col.product'), text: (r) => r.product, sortBy: (r) => r.product },
            { key: 'domain', header: t('col.domain'), text: (r) => r.domain, wrap: true },
            {
                key: 'runsAt',
                header: t('col.runsAt'),
                text: (r) => (r.cloud ? t('runsAt.cloud') : r.site),
                sortBy: (r) => runsAtText(runsAt(r)),
                href: (r) => (r.siteId ? `#/sites/${r.siteId}` : undefined),
            },
            {
                key: 'mfa',
                header: t('col.mfa'),
                text: (r) => t(r.mfa ? 'value.yes' : 'value.no'),
                sortBy: (r) => (r.mfa ? 1 : 0),
            },
            { key: 'syncedFrom', header: t('col.syncedFrom'), text: (r) => list(r.syncedFrom), wrap: true },
            { key: 'trusts', header: t('col.trusts'), text: (r) => list(r.trusts), wrap: true },
            { key: 'syncedTo', header: t('col.syncedTo'), text: (r) => list(r.syncedTo), wrap: true },
            { key: 'trustedBy', header: t('col.trustedBy'), text: (r) => list(r.trustedBy), wrap: true },
            { key: 'accounts', header: t('col.accountsIn'), text: (r) => list(r.accounts), wrap: true },
            { key: 'clientNetworks', header: t('col.remote'), text: (r) => list(r.clientNetworks), wrap: true },
            {
                key: 'systems',
                header: t('col.signInSystems'),
                text: (r) => list(r.systems),
                wrap: true,
                sortBy: (r) => r.systems.length,
                sortFirst: 'descending',
            },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.IdentityProvider.state'),
                text: (r) => t(`state.IdentityProvider.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Retired' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            {
                key: 'kind',
                label: t('col.kind'),
                values: (r) => [r.kind],
                textOf: (v) => t(`enum.IdentityProviderKind.${v}`),
            },
            { key: 'runsAt', label: t('col.runsAt'), values: (r) => [runsAt(r)], textOf: runsAtText },
            { key: 'systems', label: t('col.signInSystems'), values: (r) => r.systems },
            { key: 'accounts', label: t('col.accountsIn'), values: (r) => r.accounts },
            {
                key: 'mfa',
                label: t('col.mfa'),
                values: (r) => [r.mfa ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            {
                key: 'state',
                label: t('field.IdentityProvider.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.IdentityProvider.${v}`),
            },
        ],
    };

    // sign-ins (D-31): every way in to a system, through which provider, for whom, how, with SSO and MFA or not
    const mfaText = (v: string): string => t(`signInMfa.${v}`);
    const signIns: ListDefinition<SignInRow> = {
        key: 'signIns',
        title: t('list.signIns'),
        read: 'signIns',
        systemsOf: (r) => [r.systemId],
        rows: signInRows,
        sort: 'system',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => `${r.system}/${r.users}`,
                href: (r) => `#/systems/${r.systemId}`,
                tone: (r) => (r.systemState === 'Retired' ? 'muted' : undefined),
            },
            {
                key: 'users',
                header: t('col.signInUsers'),
                text: (r) => t(`enum.UserGroup.${r.users}`),
                sortBy: (r) => r.users,
                href: (r) => `#/sign-ins/${r.id}`,
            },
            {
                key: 'provider',
                header: t('col.identityProvider'),
                text: (r) => r.provider,
                sortBy: (r) => r.provider,
                href: (r) => `#/identity-providers/${r.providerId}`,
            },
            {
                key: 'providerKind',
                header: t('col.kind'),
                text: (r) => (r.providerKind ? t(`enum.IdentityProviderKind.${r.providerKind}`) : ''),
                sortBy: (r) => r.providerKind ?? '',
            },
            {
                key: 'protocol',
                header: t('col.protocol'),
                text: (r) => t(`enum.SignInProtocol.${r.protocol}`),
                sortBy: (r) => r.protocol,
                tone: (r) => (r.local ? 'warn' : undefined),
            },
            { key: 'sso', header: t('col.sso'), text: (r) => yesNo(r.sso), sortBy: (r) => (r.sso ? 1 : 0) },
            {
                key: 'mfa',
                header: t('col.mfa'),
                text: (r) => mfaText(r.mfa),
                sortBy: (r) => (r.mfa === 'none' ? 0 : 1),
                tone: (r) => (r.mfa === 'none' ? 'warn' : undefined),
            },
            {
                key: 'provisioning',
                header: t('col.provisioning'),
                text: (r) => (r.provisioning ? t(`enum.Provisioning.${r.provisioning}`) : ''),
                sortBy: (r) => r.provisioning ?? '',
            },
            {
                key: 'state',
                header: t('field.SignIn.state'),
                text: (r) => t(`state.SignIn.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Removed' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            {
                key: 'users',
                label: t('col.signInUsers'),
                values: (r) => [r.users],
                textOf: (v) => t(`enum.UserGroup.${v}`),
            },
            { key: 'provider', label: t('col.identityProvider'), values: (r) => [r.provider] },
            {
                key: 'kind',
                label: t('col.kind'),
                values: (r) => (r.providerKind ? [r.providerKind] : []),
                textOf: (v) => t(`enum.IdentityProviderKind.${v}`),
            },
            {
                key: 'protocol',
                label: t('col.protocol'),
                values: (r) => [r.protocol],
                textOf: (v) => t(`enum.SignInProtocol.${v}`),
            },
            { key: 'sso', label: t('col.sso'), values: (r) => [r.sso ? 'yes' : 'no'], textOf: (v) => t(`value.${v}`) },
            { key: 'mfa', label: t('col.mfa'), values: (r) => [r.mfa], textOf: mfaText },
            // the model's tab "Own passwords" (local = true): through an application's own user store
            {
                key: 'local',
                label: t('col.ownPassword'),
                values: (r) => [String(r.local)],
                textOf: (v) => t(v === 'true' ? 'value.yes' : 'value.no'),
            },
            {
                key: 'state',
                label: t('field.SignIn.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.SignIn.${v}`),
            },
        ],
    };

    // retention (D-37): every category a system holds with how long it is kept, or none recorded; the CSV is the record of
    // processing activities' retention column
    const period = (r: RetentionRow): string => periodText(t, r.retention);
    const retention: ListDefinition<RetentionRow> = {
        key: 'retention',
        title: t('list.retention'),
        systemsOf: (r) => [r.systemId],
        rows: retentionRows,
        sort: 'system',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => `${r.system} ${String(dataOrder.indexOf(r.category))}`,
                href: (r) => `#/systems/${r.systemId}`,
            },
            environmentColumn<RetentionRow>((r) => r.environment),
            classificationColumn<RetentionRow>((r) => r.classification),
            {
                key: 'category',
                header: t('col.dataCategory'),
                text: (r) =>
                    r.held ? category(r.category) : t('retention.noLongerHeld', { category: category(r.category) }),
                sortBy: (r) => dataOrder.indexOf(r.category),
                tone: (r) => (r.held ? undefined : 'muted'),
            },
            { key: 'regimes', header: t('col.regimes'), text: (r) => list(r.regimes), wrap: true },
            {
                key: 'period',
                header: t('col.retention'),
                text: period,
                // none first: what is missing, then the shortest
                sortBy: (r) => (!r.retention ? -1 : (r.retention.months ?? 100000)),
                tone: (r) => (!r.retention && r.personal ? 'warn' : undefined),
                wrap: true,
            },
            { key: 'basis', header: t('col.retentionBasis'), text: (r) => r.retention?.basis ?? '', wrap: true },
            {
                key: 'deletion',
                header: t('col.deletion'),
                text: (r) => (r.retention ? t(`enum.Deletion.${r.retention.deletion}`) : ''),
                sortBy: (r) => r.retention?.deletion ?? '',
            },
        ],
        filters: [
            { key: 'category', label: t('col.dataCategory'), values: (r) => [r.category], textOf: category },
            {
                key: 'personal',
                label: t('col.personal'),
                values: (r) => [r.personal ? 'yes' : 'no'],
                options: [
                    { value: 'yes', label: t('data.lower.yes') },
                    { value: 'no', label: t('data.lower.no') },
                ],
            },
            {
                key: 'recorded',
                label: t('col.retentionRecorded'),
                values: (r) => [r.retention ? 'yes' : 'no'],
                options: [
                    { value: 'yes', label: t('data.lower.yes') },
                    { value: 'no', label: t('data.lower.no') },
                ],
            },
            {
                key: 'regime',
                label: t('col.regimes'),
                values: (r) => (r.regimes.length > 0 ? [...r.regimes] : [noData]),
                textOf: (v) => (v === noData ? t('data.none') : v),
            },
            environmentFilter<RetentionRow>((r) => [r.environment]),
            {
                key: 'deletion',
                label: t('col.deletion'),
                values: (r) => (r.retention ? [r.retention.deletion] : []),
                textOf: (v) => t(`enum.Deletion.${v}`),
            },
        ],
    };

    // the Due inbox (D-50, D-51): what comes due, by date, with what to do and whose it is; a to-do list, nothing is red
    const relative = (days: number): string => dueIn(t, days);
    const due: ListDefinition<DueItem> = {
        key: 'due',
        title: t('list.due'),
        rows: (s) => dueItems(s, today),
        sort: 'when',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'when',
                header: t('col.when'),
                text: (r) => `${r.when}${r.time ? ` ${r.time}` : ''} (${relative(r.days)})`,
                sortBy: (r) => `${r.when} ${r.what}`,
            },
            {
                key: 'what',
                header: t('col.what'),
                text: (r) => t(`due.kind.${r.kind}`, { what: r.what }),
                sortBy: (r) => r.what,
                href: (r) => r.href,
            },
            { key: 'action', header: t('col.toDo'), text: (r) => t(`due.action.${r.action}`) },
            { key: 'owners', header: t('col.team'), text: (r) => list(r.owners), wrap: true },
            { key: 'concerns', header: t('col.concerns'), text: (r) => list(r.concerns), wrap: true },
        ],
        filters: [
            {
                key: 'within',
                label: t('col.within'),
                values: horizonsOf,
                options: [...horizons.map(String), 'later'].map((value) => ({
                    value,
                    label: value === 'later' ? t('due.later') : t('due.withinDays', { n: value }),
                })),
            },
            {
                key: 'kind',
                label: t('col.kind'),
                values: (r) => [r.kind],
                textOf: (v) => t(`due.kindName.${v}`),
            },
            {
                key: 'team',
                label: t('col.team'),
                values: (r) => (r.owners.length > 0 ? [...r.owners] : [noTeam]),
                textOf: (v) => (v === noTeam ? t('team.none') : v),
            },
        ],
    };

    // open questions (D-52): what the landscape doesn't say yet, the most important first, with a fix in the row where one
    // command answers it; to-do lists, not findings (D-22, D-50)
    const questionDetail = (r: QuestionRow): string =>
        r.question === 'hostPlace'
            ? t(`questions.missing.${r.detail}`)
            : r.question === 'personalRetention'
              ? category(r.detail)
              : r.detail;
    const questions: ListDefinition<QuestionRow> = {
        key: 'questions',
        title: t('list.questions'),
        rows: (s) => questionRows(s, today),
        sort: 'question',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'question',
                header: t('col.question'),
                text: (r) => t(`questions.${r.question}`),
                sortBy: (r) => `${String(questionOrder.indexOf(r.question))} ${String(9 - needRank[r.need])} ${r.item}`,
            },
            {
                key: 'item',
                header: t('col.item'),
                text: (r) => r.item,
                sortBy: (r) => r.item,
                href: (r) => r.href,
                wrap: true,
            },
            { key: 'detail', header: t('col.detail'), text: questionDetail },
            {
                key: 'need',
                header: t('col.questionNeed'),
                text: (r) => need(r.need),
                sortBy: (r) => needRank[r.need],
                sortFirst: 'descending',
            },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            { key: 'fix', header: t('col.answer'), text: (r) => (r.fix ? commandLabel(r.fix.command) : '') },
        ],
        filters: [
            {
                key: 'question',
                label: t('col.question'),
                values: (r) => [r.question],
                options: questionOrder.map((value) => ({ value, label: t(`questions.${value}`) })),
            },
            {
                key: 'need',
                label: t('col.questionNeed'),
                values: (r) => [r.need],
                options: (['VeryHigh', 'High', 'Normal'] as const).map((value) => ({ value, label: need(value) })),
            },
            { key: 'system', label: t('col.systems'), values: (r) => [...r.systems] },
        ],
        fix: {
            column: 'fix',
            of: (r) => (r.fix ? { fix: r.fix, label: commandLabel(r.fix.command), item: r.item } : undefined),
        },
    };

    // network devices (D-38): kind, site, operating system and its support, HA group, patch window, what ends on and passes it
    const deviceKind = (v: string): string => t(`enum.DeviceKind.${v}`);
    const haMode = (v: string): string => t(`enum.HaMode.${v}`);
    const haRole = (v: string): string => t(`enum.HaRole.${v}`);
    const networkDevices: ListDefinition<DeviceRow> = {
        key: 'networkDevices',
        title: t('list.networkDevices'),
        read: 'networkDevices',
        systemsOf: (r) => r.outage.systemIds,
        rows: (s) => deviceRows(s, today),
        sort: 'name',
        rowKey: (r) => r.id,
        startsOf: (r) => [{ kind: 'networkDevice', id: r.id }],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/network-devices/${r.id}`,
            },
            { key: 'kind', header: t('col.kind'), text: (r) => deviceKind(r.kind), sortBy: (r) => deviceKind(r.kind) },
            { key: 'product', header: t('col.product'), text: (r) => [r.vendor, r.product].filter((x) => x).join(' ') },
            {
                key: 'site',
                header: t('col.site'),
                text: (r) => r.site,
                sortBy: (r) => r.site,
                href: (r) => (r.siteId ? `#/sites/${r.siteId}` : undefined),
            },
            { key: 'os', header: t('col.os'), text: (r) => r.os, sortBy: (r) => r.os },
            {
                key: 'support',
                header: t('col.osSupport'),
                text: (r) => (r.support ? t(`support.${r.support}`) : ''),
                sortBy: (r) => (r.support ? `${String(supportOrder.indexOf(r.support))} ${r.endOfSupport ?? ''}` : '9'),
                tone: (r) => (r.support && r.state === 'Active' ? supportTone[r.support] : undefined),
            },
            { key: 'endOfSupport', header: t('col.endOfSupport'), text: (r) => r.endOfSupport ?? '' },
            {
                key: 'haGroup',
                header: t('col.haGroup'),
                text: (r) =>
                    r.haGroup
                        ? `${r.haGroup}${r.haRole ? ` · ${haRole(r.haRole)}` : ''}${r.haMode ? ` (${haMode(r.haMode)})` : ''}`
                        : '',
                sortBy: (r) => r.haGroup,
                href: (r) => (r.haGroupId ? `#/network-devices/ha-group-details/${r.haGroupId}` : undefined),
            },
            {
                key: 'patchWindow',
                header: t('col.patchWindow'),
                text: (r) => r.patchWindow,
                sortBy: (r) => r.patchWindow,
            },
            {
                key: 'managementSegment',
                header: t('col.managementSegment'),
                text: (r) => r.managementSegment,
                sortBy: (r) => r.managementSegment,
            },
            { key: 'separates', header: t('col.separates'), text: (r) => list(r.separates), wrap: true },
            { key: 'endsHere', header: t('col.endsHere'), text: (r) => list(r.endsHere), wrap: true },
            {
                key: 'openings',
                header: t('col.openingsThrough'),
                text: (r) => String(r.openings),
                sortBy: (r) => r.openings,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'uplinks', header: t('col.uplinks'), text: (r) => list(r.uplinks), wrap: true },
            {
                key: 'singleUplink',
                header: t('col.singleUplink'),
                text: (r) => (r.kind === 'AccessSwitch' ? yesNo(r.singleUplink) : ''),
                sortBy: (r) => (r.singleUplink ? 0 : 1),
            },
            // what loses connectivity if it fails (D-40): hosts cut off, and their systems
            {
                key: 'ifItFails',
                header: t('col.ifItFails'),
                text: (r) => list([...r.outage.devices, ...r.outage.hosts]),
                sortBy: (r) => r.outage.hosts.length,
                sortFirst: 'descending',
                wrap: true,
            },
            { key: 'cutOffSystems', header: t('col.cutOffSystems'), text: (r) => list(r.outage.systems), wrap: true },
            { key: 'supportBy', header: t('col.supportBy'), text: (r) => r.supportBy, sortBy: (r) => r.supportBy },
            {
                key: 'state',
                header: t('field.NetworkDevice.state'),
                text: (r) => t(`state.NetworkDevice.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Decommissioned' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: deviceKind },
            {
                key: 'site',
                label: t('col.site'),
                values: (r) => [r.site || noSite],
                textOf: (v) => (v === noSite ? t('site.none') : v),
            },
            {
                key: 'support',
                label: t('col.osSupport'),
                values: (r) => (r.support ? [r.support] : []),
                textOf: (v) => t(`support.${v}`),
            },
            { key: 'haGroup', label: t('col.haGroup'), values: (r) => (r.haGroup ? [r.haGroup] : []) },
            {
                key: 'singleUplink',
                label: t('col.singleUplink'),
                values: (r) => (r.kind === 'AccessSwitch' ? [r.singleUplink ? 'yes' : 'no'] : []),
                textOf: (v) => t(`value.${v}`),
            },
            { key: 'patchWindow', label: t('col.patchWindow'), values: (r) => (r.patchWindow ? [r.patchWindow] : []) },
            {
                key: 'state',
                label: t('field.NetworkDevice.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.NetworkDevice.${v}`),
            },
        ],
    };

    // device connections (D-40): which device uplinks to which, how, and whether it is two cables or one
    const linkKind = (v: string): string => t(`enum.DeviceLinkKind.${v}`);
    const deviceConnections: ListDefinition<DeviceConnectionsRow> = {
        key: 'deviceConnections',
        title: t('list.deviceConnections'),
        read: 'deviceConnections',
        rows: (s) => [...s.deviceConnections],
        sort: 'device',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'device',
                header: t('col.from'),
                text: (r) => r.deviceName ?? '',
                sortBy: (r) => `${r.deviceName ?? ''} ${r.peerName ?? ''}`,
                href: (r) => `#/network-devices/device-connection-details/${r.id}`,
            },
            { key: 'peer', header: t('col.to'), text: (r) => r.peerName ?? '', sortBy: (r) => r.peerName ?? '' },
            { key: 'kind', header: t('col.kind'), text: (r) => linkKind(r.kind), sortBy: (r) => linkKind(r.kind) },
            {
                key: 'speed',
                header: t('col.speed'),
                text: (r) => (r.speed === null ? '' : String(r.speed)),
                sortBy: (r) => r.speed ?? -1,
                sortFirst: 'descending',
                align: 'end',
            },
            {
                key: 'redundant',
                header: t('col.redundant'),
                text: (r) => yesNo(r.redundant),
                sortBy: (r) => (r.redundant ? 1 : 0),
            },
            { key: 'ports', header: t('col.ports'), text: (r) => r.ports ?? '' },
            {
                key: 'state',
                header: t('field.DeviceConnection.state'),
                text: (r) => t(`state.DeviceConnection.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Removed' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: linkKind },
            { key: 'device', label: t('col.devices'), values: (r) => [r.deviceName ?? '', r.peerName ?? ''] },
            {
                key: 'redundant',
                label: t('col.redundant'),
                values: (r) => [r.redundant ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            {
                key: 'state',
                label: t('field.DeviceConnection.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.DeviceConnection.${v}`),
            },
        ],
    };

    // HA groups (D-39): members and roles; whether they share a patch window or a site is a column, not a finding (D-22)
    const haGroups: ListDefinition<HaGroupRow> = {
        key: 'haGroups',
        title: t('list.haGroups'),
        read: 'haGroups',
        rows: haGroupRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/network-devices/ha-group-details/${r.id}`,
            },
            { key: 'mode', header: t('col.haMode'), text: (r) => haMode(r.mode), sortBy: (r) => haMode(r.mode) },
            {
                key: 'members',
                header: t('col.members'),
                text: (r) => list(r.members.map((m) => (m.role ? `${m.name} (${haRole(m.role)})` : m.name))),
                wrap: true,
            },
            { key: 'sites', header: t('col.sites'), text: (r) => list(r.sites), wrap: true },
            { key: 'patchWindows', header: t('col.memberWindows'), text: (r) => list(r.patchWindows), wrap: true },
            {
                key: 'sharesWindow',
                header: t('col.sharesWindow'),
                text: (r) => yesNo(r.sharesWindow),
                sortBy: (r) => (r.sharesWindow ? 0 : 1),
            },
            {
                key: 'sharesSite',
                header: t('col.sharesSite'),
                text: (r) => yesNo(r.sharesSite),
                sortBy: (r) => (r.sharesSite ? 0 : 1),
            },
            ownerColumn(),
            {
                key: 'state',
                header: t('field.HaGroup.state'),
                text: (r) => t(`state.HaGroup.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Dissolved' ? 'muted' : undefined),
            },
        ],
        filters: [
            ownerFilter(),
            { key: 'mode', label: t('col.haMode'), values: (r) => [r.mode], textOf: haMode },
            {
                key: 'sharesWindow',
                label: t('col.sharesWindow'),
                values: (r) => [r.sharesWindow ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
            {
                key: 'sharesSite',
                label: t('col.sharesSite'),
                values: (r) => [r.sharesSite ? 'yes' : 'no'],
                textOf: (v) => t(`value.${v}`),
            },
        ],
    };

    // teams and people (D-42, D-43): how to reach a team, its members, and how much of the landscape it owns
    const teams: ListDefinition<TeamRow> = {
        key: 'teams',
        title: t('list.teams'),
        read: 'teams',
        rows: teamRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/teams/${r.id}`,
            },
            { key: 'members', header: t('col.members'), text: (r) => list(r.members), wrap: true },
            { key: 'mail', header: t('col.mail'), text: (r) => r.mail },
            { key: 'chat', header: t('col.chat'), text: (r) => r.chat },
            { key: 'phone', header: t('col.phone'), text: (r) => r.phone },
            { key: 'onCall', header: t('col.onCall'), text: (r) => r.onCall, wrap: true },
            ...ownedKinds.map((k): TableColumn<TeamRow> => ({
                key: k,
                header: t(`owned.${k}`),
                text: (r) => String(r.counts[k]),
                sortBy: (r) => r.counts[k],
                sortFirst: 'descending',
                align: 'end',
            })),
            {
                key: 'state',
                header: t('field.Team.state'),
                text: (r) => t(`state.Team.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Disbanded' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'member', label: t('col.members'), values: (r) => r.members },
            {
                key: 'owns',
                label: t('col.owns'),
                values: (r) => ownedKinds.filter((k) => r.counts[k] > 0),
                textOf: (v) => t(`owned.${v}`),
            },
            {
                key: 'state',
                label: t('field.Team.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Team.${v}`),
            },
        ],
    };
    const people: ListDefinition<PersonRow> = {
        key: 'people',
        title: t('list.people'),
        read: 'people',
        rows: personRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/people/${r.id}`,
            },
            { key: 'teams', header: t('col.teams'), text: (r) => list(r.teams), wrap: true },
            { key: 'mail', header: t('col.mail'), text: (r) => r.mail },
            { key: 'phone', header: t('col.phone'), text: (r) => r.phone },
            {
                key: 'identityProvider',
                header: t('col.identityProvider'),
                text: (r) => r.identityProvider,
                sortBy: (r) => r.identityProvider,
                href: (r) => (r.identityProviderId ? `#/identity-providers/${r.identityProviderId}` : undefined),
            },
            { key: 'login', header: t('col.login'), text: (r) => r.login },
            {
                key: 'state',
                header: t('field.Person.state'),
                text: (r) => t(`state.Person.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Left' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'team', label: t('col.teams'), values: (r) => r.teams },
            {
                key: 'identityProvider',
                label: t('col.identityProvider'),
                values: (r) => (r.identityProvider ? [r.identityProvider] : []),
            },
            {
                key: 'state',
                label: t('field.Person.state'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.Person.${v}`),
            },
        ],
    };

    return {
        systems,
        subsystems,
        components,
        majors,
        stores,
        links,
        accounts,
        certificates,
        vendors,
        hosts,
        sites,
        siteConnections,
        segments,
        networkDevices,
        devices,
        haGroups,
        deviceConnections,
        clientNetworks,
        wireless,
        identityProviders,
        teams,
        people,
        signIns,
        exposed,
        openings,
        patchWindows,
        backups,
        patchImpact,
        patchCalendar,
        retention,
        due,
        questions,
    };
}
