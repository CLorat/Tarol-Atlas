// The GDPR page (D-80): every data category that is personal data, with where it is stored and processed, what for, on what
// legal basis and how long; close to a record of processing activities (Art. 30). Pure, so it is tested without a server.
// The server keeps the lists and the to-dos it can say (findings); one to-do the model can't say yet is worked out here:
// personal data an interface carries into a data store that doesn't declare storing it (upstream suggestion 77).
import type {
    DataCategoriesRow,
    DataProcessingsRow,
    DataStoragesRow,
    DataSubject,
    InterfacesRow,
    LegalBasis,
} from './api';

/** One use of a category: a data store that stores it, or an application that processes it. */
export interface GdprUse {
    readonly id: string;
    readonly kind: 'stored' | 'processed';
    /** The data store's or application's id and name, and the page it opens. */
    readonly where: { readonly id: string; readonly name: string; readonly href: string };
    readonly href: string;
    readonly purpose: string | null;
    readonly basis: LegalBasis | null;
    readonly keptFor: string | null;
}

/** A category of personal data with its uses: stores first, then applications, each by name. */
export interface GdprCategory {
    readonly id: string;
    readonly name: string;
    readonly special: boolean;
    readonly subjects: readonly DataSubject[];
    readonly uses: readonly GdprUse[];
}

/** An interface that carries personal data into a data store that doesn't declare storing it. */
export interface Undeclared {
    readonly interfaceId: string;
    readonly interfaceName: string;
    readonly storeId: string;
    readonly storeName: string;
    readonly categoryId: string;
    readonly categoryName: string;
}

export interface GdprInput {
    readonly categories: readonly DataCategoriesRow[];
    readonly storages: readonly DataStoragesRow[];
    readonly processings: readonly DataProcessingsRow[];
    readonly interfaces: readonly InterfacesRow[];
}

export interface Gdpr {
    readonly categories: readonly GdprCategory[];
    readonly undeclared: readonly Undeclared[];
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

export function gdpr(input: GdprInput): Gdpr {
    const personal = input.categories.filter((c) => c.state === 'Active' && c.personal).sort(byName);
    const personalIds = new Set(personal.map((c) => c.id));
    const storages = input.storages.filter((s) => s.state === 'Stored');
    const processings = input.processings.filter((p) => p.state === 'Processed');

    const categories = personal.map((c): GdprCategory => {
        const stored = storages
            .filter((s) => s.category === c.id)
            .map((s): GdprUse => ({
                id: s.id,
                kind: 'stored',
                where: { id: s.dataStore, name: s.dataStoreName ?? '', href: `#/data-stores/${s.dataStore}` },
                href: `#/data-storage/${s.id}`,
                purpose: s.purpose,
                basis: s.basis,
                keptFor: s.keptFor,
            }));
        const processed = processings
            .filter((p) => p.category === c.id)
            .map((p): GdprUse => ({
                id: p.id,
                kind: 'processed',
                where: { id: p.application, name: p.applicationName ?? '', href: `#/applications/${p.application}` },
                href: `#/data-processing/${p.id}`,
                purpose: p.purpose,
                basis: p.basis,
                keptFor: p.keptFor,
            }));
        const order = (a: GdprUse, b: GdprUse) => a.where.name.localeCompare(b.where.name);
        return {
            id: c.id,
            name: c.name,
            special: c.special,
            subjects: c.subjects,
            uses: [...stored.sort(order), ...processed.sort(order)],
        };
    });

    const declared = new Set(storages.map((s) => `${s.dataStore} ${s.category}`));
    const names = new Map(personal.map((c) => [c.id, c.name]));
    const undeclared: Undeclared[] = [];
    for (const i of input.interfaces) {
        if (i.state !== 'Active' || i.toDataStore === null) continue;
        for (const category of i.data) {
            if (!personalIds.has(category) || declared.has(`${i.toDataStore} ${category}`)) continue;
            undeclared.push({
                interfaceId: i.id,
                interfaceName: i.name,
                storeId: i.toDataStore,
                storeName: i.toDataStoreName ?? '',
                categoryId: category,
                categoryName: names.get(category) ?? '',
            });
        }
    }
    undeclared.sort(
        (a, b) => a.interfaceName.localeCompare(b.interfaceName) || a.categoryName.localeCompare(b.categoryName),
    );
    return { categories, undeclared };
}
