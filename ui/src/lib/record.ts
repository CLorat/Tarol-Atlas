// The record of processing activities (D-90, GDPR Art. 30 (1)): every active process whose active flows carry personal data,
// with its purpose and legal basis, the personal data categories and whose they are, where the data comes from and goes to,
// the applications it goes through and how long those keep it. Pure, so it is tested without a server; worked out here, as
// the model can't follow a flow's categories to whether they are personal.
import type {
    ApplicationsRow,
    BusinessProcessesRow,
    DataCategoriesRow,
    DataProcessingsRow,
    DataSubject,
    LegalBasis,
    ProcessFlowsRow,
    ProcessingActivitiesRow,
} from './api';

export interface Named {
    readonly id: string;
    readonly name: string;
    readonly href: string;
}

export interface RecordEntry {
    readonly process: Named;
    readonly purpose: string | null;
    readonly basis: LegalBasis | null;
    readonly categories: readonly (Named & { readonly special: boolean })[];
    readonly subjects: readonly DataSubject[];
    readonly sources: readonly Named[];
    readonly recipients: readonly Named[];
    readonly applications: readonly Named[];
    /** What the applications keep of these categories, and for how long. */
    readonly retention: readonly {
        readonly application: string;
        readonly category: string;
        readonly keptFor: string;
    }[];
}

export interface RecordLists {
    readonly activities: readonly ProcessingActivitiesRow[];
    readonly processes: readonly BusinessProcessesRow[];
    readonly flows: readonly ProcessFlowsRow[];
    readonly categories: readonly DataCategoriesRow[];
    readonly applications: readonly ApplicationsRow[];
    readonly processings: readonly DataProcessingsRow[];
}

const byName = <T extends { readonly name: string }>(a: T, b: T): number => a.name.localeCompare(b.name);
const unique = <T extends { readonly id: string }>(items: readonly T[]): T[] => [
    ...new Map(items.map((i) => [i.id, i])).values(),
];

export function record(lists: RecordLists): RecordEntry[] {
    const personal = new Map(lists.categories.filter((c) => c.personal).map((c) => [c.id, c]));
    const processName = new Map(lists.processes.map((p) => [p.id, p.name]));
    const applicationName = new Map(lists.applications.map((a) => [a.id, a.name]));
    const counterpart = (f: ProcessFlowsRow): Named | null => {
        if (f.party) return { id: f.party, name: f.partyName ?? f.party, href: `#/interested-parties/${f.party}` };
        if (f.vendor) return { id: f.vendor, name: f.vendorName ?? f.vendor, href: `#/vendors/${f.vendor}` };
        if (f.counterpart)
            return {
                id: f.counterpart,
                name: processName.get(f.counterpart) ?? f.counterpart,
                href: `#/processes/${f.counterpart}`,
            };
        return null;
    };
    const entries: RecordEntry[] = [];
    for (const activity of lists.activities.filter((a) => a.state === 'Active')) {
        const flows = lists.flows.filter(
            (f) => f.process === activity.id && f.state === 'Active' && f.categories.some((c) => personal.has(c)),
        );
        if (flows.length === 0) continue;
        const categoryIds = new Set(flows.flatMap((f) => f.categories.filter((c) => personal.has(c))));
        const categories = [...categoryIds]
            .map((id) => personal.get(id))
            .filter((c): c is DataCategoriesRow => c !== undefined)
            .map((c) => ({ id: c.id, name: c.name, special: c.special, href: `#/data-categories/${c.id}` }))
            .sort(byName);
        const subjects = [...new Set(categories.flatMap((c) => personal.get(c.id)?.subjects ?? []))].sort();
        const side = (direction: ProcessFlowsRow['direction']): Named[] =>
            unique(
                flows
                    .filter((f) => f.direction === direction)
                    .map(counterpart)
                    .filter((n): n is Named => n !== null),
            ).sort(byName);
        const applicationIds = new Set(flows.flatMap((f) => f.applications));
        const applications = [...applicationIds]
            .map((id) => ({ id, name: applicationName.get(id) ?? id, href: `#/applications/${id}` }))
            .sort(byName);
        const retention = lists.processings
            .filter(
                (p) =>
                    p.state === 'Processed' &&
                    p.keptFor !== null &&
                    applicationIds.has(p.application) &&
                    categoryIds.has(p.category),
            )
            .map((p) => ({
                application: p.applicationName ?? applicationName.get(p.application) ?? p.application,
                category: p.categoryName ?? personal.get(p.category)?.name ?? p.category,
                keptFor: p.keptFor ?? '',
            }))
            .sort((a, b) => a.category.localeCompare(b.category) || a.application.localeCompare(b.application));
        entries.push({
            process: { id: activity.id, name: activity.name, href: `#/processes/${activity.id}` },
            purpose: activity.purpose,
            basis: activity.basis,
            categories,
            subjects,
            sources: side('Input'),
            recipients: side('Output'),
            applications,
            retention,
        });
    }
    return entries.sort((a, b) => a.process.name.localeCompare(b.process.name));
}
