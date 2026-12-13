// Activity (ADR-006 E-14, D-58): the landscape-wide feed of changes from Tarol.Audit's change log, filtered by person,
// team, kind of object, system and period. A person filters on the server (`actor`, their login); a team keeps the
// changes of its members' logins among the pages read (the audit takes one actor per request); a system reads the
// system and its components as targets; the kind and the period go to the server. Pure functions, unit-tested in
// activity.test.ts.
import type { Column } from '@clorat/tarol-components';
import { changeEventId, changeFieldId, changeOwner, readableEvent, readableName } from '@clorat/tarol-components';
import type { Translate } from '@clorat/tarol-design';
import type { Change } from '@clorat/tarol-svelte';
import type { TarolAuditQuery } from './api';
import type { Snapshot } from './landscape';
import { fieldEnums } from './tarol/messages';

/** The feed's filters; empty strings are "all". */
export interface ActivityFilters {
    /** An actor id: a person's login, or another actor seen in the feed (`Seed`, `dev`). */
    readonly actor: string;
    /** A team's id: the changes of its members. */
    readonly team: string;
    /** A stream type (`software_system`). */
    readonly kind: string;
    /** A system's id: the system and its components. */
    readonly system: string;
    /** The first day (`YYYY-MM-DD`), inclusive. */
    readonly from: string;
    /** The last day (`YYYY-MM-DD`), inclusive. */
    readonly to: string;
}

export const noFilters: ActivityFilters = { actor: '', team: '', kind: '', system: '', from: '', to: '' };

/** Every audited kind of object (Program.cs audits each aggregate), as its stream type, in the order the menu shows. */
export const streamTypes = [
    'software_system',
    'subsystem',
    'component',
    'interface',
    'link',
    'framework',
    'account',
    'certificate',
    'vendor',
    'host',
    'ha_group',
    'maintenance_window',
    'site',
    'site_connection',
    'segment',
    'client_network',
    'network_device',
    'device',
    'device_connection',
    'wireless_network',
    'identity_provider',
    'sign_in',
    'compliance_regime',
    'data_retention',
    'team',
    'person',
    'review_campaign',
    'note',
] as const;

/** A kind's label: the search's type name, else a readable name. */
export function kindLabel(t: Translate, kind: string): string {
    const key = `search.type.${kind}`;
    return t.has?.(key) === true ? t(key) : capitalise(readableName(kind));
}

const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The query values the server filters by, beside the targets and the page: the actor, the kind and the period (the
 * first day's start to the last day's end, UTC).
 */
export function activityQuery(f: ActivityFilters): Pick<TarolAuditQuery, 'actor' | 'streamType' | 'from' | 'to'> {
    return {
        ...(f.actor ? { actor: f.actor } : {}),
        ...(f.kind ? { streamType: f.kind } : {}),
        ...(f.from ? { from: `${f.from}T00:00:00Z` } : {}),
        ...(f.to ? { to: `${f.to}T23:59:59.999Z` } : {}),
    };
}

/** The objects to read: a system and its components, else every object (`[]`). */
export function activityTargets(s: Snapshot, system: string): readonly string[] {
    if (!system) return [];
    return [system, ...s.components.filter((c) => c.system === system).map((c) => c.id)];
}

/** The logins of a team's members; `null` for no team filter. */
export function teamLogins(s: Snapshot, team: string): ReadonlySet<string> | null {
    if (!team) return null;
    const members = new Set(s.teams.find((x) => x.id === team)?.members ?? []);
    return new Set(s.people.flatMap((p) => (members.has(p.id) && p.login !== null ? [p.login] : [])));
}

/** The changes a team filter keeps: those whose actor (or on whose behalf) is one of its members. */
export function byTeam<C extends Pick<Change, 'actor'>>(
    changes: readonly C[],
    logins: ReadonlySet<string> | null,
): C[] {
    if (logins === null) return [...changes];
    return changes.filter(
        (c) => logins.has(c.actor.id) || (c.actor.onBehalfOf != null && logins.has(c.actor.onBehalfOf)),
    );
}

export interface ActorOption {
    readonly value: string;
    readonly label: string;
}

/**
 * The person menu: the people with a login (by name), then the other actors seen in the feed (the seed, a service, a
 * developer's sign-in) by their id.
 */
export function actorOptions(s: Snapshot, seen: readonly Pick<Change, 'actor'>[]): ActorOption[] {
    const people = s.people
        .flatMap((p) => (p.login === null ? [] : [{ value: p.login, label: p.name }]))
        .sort((a, b) => a.label.localeCompare(b.label, 'en'));
    const known = new Set(people.map((p) => p.value));
    const others = [...new Set(seen.map((c) => c.actor.id))]
        .filter((id) => !known.has(id))
        .sort((a, b) => a.localeCompare(b, 'en'))
        .map((id) => ({ value: id, label: id }));
    return [...people, ...others];
}

/** Every object's name by id, to name targets, references and actors (a login names its person). */
export function landscapeNames(s: Snapshot): ReadonlyMap<string, string> {
    const names = new Map<string, string>();
    for (const rows of Object.values(s)) {
        if (!Array.isArray(rows)) continue;
        for (const r of rows as readonly unknown[]) {
            if (typeof r !== 'object' || r === null) continue;
            const { id, name } = r as { id?: unknown; name?: unknown };
            if (typeof id === 'string' && typeof name === 'string') names.set(id, name);
        }
    }
    // the rows without a name are named by what they join
    const of = (id: string | null): string => (id === null ? '—' : (names.get(id) ?? id));
    for (const c of s.certificates) names.set(c.id, c.subject);
    for (const w of s.wirelessNetworks) names.set(w.id, w.ssid);
    for (const l of s.links) names.set(l.id, `${of(l.source)} → ${of(l.target)}`);
    for (const d of s.deviceConnections) names.set(d.id, `${of(d.device)} ↔ ${of(d.peer)}`);
    for (const x of s.signIns) names.set(x.id, `${of(x.system)} → ${of(x.identityProvider)}`);
    for (const r of s.retentions) names.set(r.id, `${of(r.system)}: ${r.category}`);
    for (const n of s.notes)
        names.set(n.id, `${of(n.about)}: ${n.text.length > 40 ? `${n.text.slice(0, 40)}…` : n.text}`);
    for (const p of s.people) if (p.login !== null) names.set(p.login, p.name);
    return names;
}

/** A value as text: a known id by its name, a list item by item, nothing as an empty string. */
function valueText(v: unknown, names: ReadonlyMap<string, string>): string {
    if (v === null || v === undefined) return '';
    if (Array.isArray(v)) return v.map((x) => valueText(x, names)).join(', ');
    if (typeof v === 'string') return names.get(v) ?? v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return JSON.stringify(v);
}

/** A message, else the fallback where the catalogue has none. */
function text(t: Translate, key: string, fallback: string): string {
    return t.has?.(key) === true ? t(key) : fallback;
}

/** The CSV's columns: when, who, what kind, which object, what happened, and the fields before → after. */
export function activityColumns(t: Translate, names: ReadonlyMap<string, string>): Column<Change>[] {
    return [
        { key: 'at', header: t('activity.col.at'), text: (c) => c.at },
        {
            key: 'actor',
            header: t('activity.col.actor'),
            text: (c) =>
                [
                    names.get(c.actor.id) ?? c.actor.id,
                    c.actor.onBehalfOf ? (names.get(c.actor.onBehalfOf) ?? c.actor.onBehalfOf) : null,
                ]
                    .filter(Boolean)
                    .join(' / '),
        },
        { key: 'kind', header: t('activity.col.kind'), text: (c) => kindLabel(t, c.streamType) },
        { key: 'object', header: t('activity.col.object'), text: (c) => names.get(c.target) ?? c.target },
        { key: 'event', header: t('activity.col.event'), text: (c) => text(t, changeEventId(c), readableEvent(c)) },
        {
            key: 'fields',
            header: t('activity.col.fields'),
            text: (c) =>
                c.fields
                    .map((f) => {
                        const label = text(t, changeFieldId(c, f.field), readableName(f.field));
                        const type = fieldEnums[`${changeOwner(c)}.${f.field}`];
                        const shown = (v: unknown): string =>
                            type !== undefined && typeof v === 'string'
                                ? text(t, `enum.${type}.${v}`, v)
                                : valueText(v, names);
                        const before = f.beforeWithheld ? t('activity.withheld') : shown(f.before);
                        const after = f.afterWithheld ? t('activity.withheld') : shown(f.after);
                        return before ? `${label}: ${before} → ${after}` : `${label}: ${after}`;
                    })
                    .join('; '),
        },
    ];
}
