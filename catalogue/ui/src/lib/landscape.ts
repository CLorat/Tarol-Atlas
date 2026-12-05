// The rows of the catalogue's lists, computed in the browser from the generated reads. The server's list rows hold no
// list-valued columns (a component's frameworks: Tarol-Language request 04) and no values of another aggregate (a link's
// component and system names: Tarol-Net request 03). Until then the app reads every row and every component's and
// framework's details once (`load.ts`) and derives the lists here. Pure functions, so every column is unit-tested.
import type {
    ComponentDetails,
    ComponentKind,
    ComponentState,
    FrameworkCategory,
    FrameworkDetails,
    LinkKind,
    LinksRow,
    ProtectionNeed,
    SoftwareSystemState,
    SystemsRow,
} from './api';

/** Everything the lists are computed from. */
export interface Snapshot {
    readonly systems: readonly SystemsRow[];
    readonly components: readonly ComponentDetails[];
    readonly frameworks: readonly FrameworkDetails[];
    readonly links: readonly LinksRow[];
}

/** One end of a link, as a list shows it. */
export interface Neighbour {
    readonly component: string;
    /** `System/component`, unique in the landscape. */
    readonly label: string;
    readonly kind: LinkKind;
}

export interface SystemRow {
    readonly id: string;
    readonly name: string;
    readonly owner: string;
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
    readonly state: SoftwareSystemState;
    /** Active components. */
    readonly components: number;
    /** `Name major` of every framework the active components use, sorted. */
    readonly frameworks: readonly string[];
}

export interface ComponentRow {
    readonly id: string;
    readonly name: string;
    readonly system: string;
    readonly systemId: string;
    readonly kind: ComponentKind;
    readonly state: ComponentState;
    readonly frameworks: readonly string[];
    /** Active links from this component to active components. */
    readonly needs: readonly Neighbour[];
    /** Active links to this component from active components. */
    readonly neededBy: readonly Neighbour[];
}

/** Support of a framework's major on a day. */
export type Support = 'supported' | 'ending' | 'ended' | 'unknown';

export interface MajorRow {
    /** `<framework id>/<major>`. */
    readonly id: string;
    readonly framework: string;
    readonly category: FrameworkCategory;
    readonly major: string;
    readonly endOfSupport: string | null;
    readonly support: Support;
    /** Active components using this major, as `System/component`, sorted. */
    readonly usedBy: readonly string[];
    /** Systems of those components, sorted. */
    readonly systems: readonly string[];
}

export interface StoreRow {
    readonly id: string;
    readonly name: string;
    readonly system: string;
    readonly kind: ComponentKind;
    /** The protection needs of the store's system: its data needs them too. */
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    /** The engine: the frameworks the store component uses. */
    readonly engine: readonly string[];
    /** Active components with an active link to the store, with how they use it. */
    readonly users: readonly Neighbour[];
    /** Systems of the users other than the store's own, sorted: who else depends on this data. */
    readonly otherSystems: readonly string[];
}

/** A major ends within this many days: `ending`. */
export const endingWithinDays = 180;

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

function index(s: Snapshot) {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const label = (id: string): string => {
        const c = components.get(id);
        if (!c) return id;
        return `${systems.get(c.system)?.name ?? c.system}/${c.name}`;
    };
    const uses = (c: ComponentDetails): string[] =>
        sorted(c.frameworks.map((u) => `${frameworks.get(u.framework)?.name ?? u.framework} ${u.major}`));
    // a link counts while it and both its components are active
    const live = (id: string): boolean => components.get(id)?.state === 'Active';
    const active = s.links.filter((l) => l.state === 'Active' && live(l.source) && live(l.target));
    return { systems, components, label, uses, active };
}

/** The systems list: owner, protection needs (C, I, A), lifecycle, number of components, frameworks. */
export function systemRows(s: Snapshot): SystemRow[] {
    const { uses } = index(s);
    return s.systems.map((x) => {
        const own = s.components.filter((c) => c.system === x.id && c.state === 'Active');
        return {
            id: x.id,
            name: x.name,
            owner: x.owner ?? '',
            confidentiality: x.confidentiality,
            integrity: x.integrity,
            availability: x.availability,
            state: x.state,
            components: own.length,
            frameworks: sorted(own.flatMap(uses)),
        };
    });
}

/** The components list: system, kind, frameworks, what it needs and what needs it. */
export function componentRows(s: Snapshot): ComponentRow[] {
    const { systems, label, uses, active } = index(s);
    const neighbour = (component: string, kind: LinkKind): Neighbour => ({ component, label: label(component), kind });
    const byLabel = (a: Neighbour, b: Neighbour): number => byText(a.label, b.label);
    return s.components.map((c) => ({
        id: c.id,
        name: c.name,
        system: systems.get(c.system)?.name ?? c.system,
        systemId: c.system,
        kind: c.kind,
        state: c.state,
        frameworks: uses(c),
        needs: active
            .filter((l) => l.source === c.id)
            .map((l) => neighbour(l.target, l.kind))
            .sort(byLabel),
        neededBy: active
            .filter((l) => l.target === c.id)
            .map((l) => neighbour(l.source, l.kind))
            .sort(byLabel),
    }));
}

/** Support of a major with this end of support (ISO date or null) on `today` (ISO date). */
export function support(endOfSupport: string | null, today: string): Support {
    if (!endOfSupport) return 'unknown';
    if (endOfSupport < today) return 'ended';
    const days = (Date.parse(endOfSupport) - Date.parse(today)) / 86_400_000;
    return days <= endingWithinDays ? 'ending' : 'supported';
}

/** Frameworks by major: one row per major, with its support on `today` and the active components using it. */
export function majorRows(s: Snapshot, today: string): MajorRow[] {
    const { systems, label } = index(s);
    return s.frameworks.flatMap((f) =>
        f.majors.map((m) => {
            const users = s.components.filter(
                (c) => c.state === 'Active' && c.frameworks.some((u) => u.framework === f.id && u.major === m.version),
            );
            return {
                id: `${f.id}/${m.version}`,
                framework: f.name,
                category: f.category,
                major: m.version,
                endOfSupport: m.endOfSupport,
                support: support(m.endOfSupport, today),
                usedBy: sorted(users.map((c) => label(c.id))),
                systems: sorted(users.map((c) => systems.get(c.system)?.name ?? c.system)),
            };
        }),
    );
}

/** Databases and shares with the components that use them. */
export function storeRows(s: Snapshot): StoreRow[] {
    const rows = componentRows(s);
    const systemOf = new Map(rows.map((r) => [r.id, r.system]));
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    return rows
        .filter((r) => (r.kind === 'Database' || r.kind === 'Share') && r.state === 'Active')
        .map((r) => ({
            id: r.id,
            name: r.name,
            system: r.system,
            kind: r.kind,
            confidentiality: systems.get(r.systemId)?.confidentiality ?? 'Normal',
            integrity: systems.get(r.systemId)?.integrity ?? 'Normal',
            engine: r.frameworks,
            users: r.neededBy,
            otherSystems: sorted(
                r.neededBy.map((n) => systemOf.get(n.component) ?? '').filter((x) => x !== '' && x !== r.system),
            ),
        }));
}
