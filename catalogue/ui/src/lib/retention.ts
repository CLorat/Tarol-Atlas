// Retention (D-37): one row per system and data category it holds, with how long it is kept, why and how it is deleted, or
// none recorded. It answers "which systems hold personal data without a retention period?" (category and "Recorded"
// filters), "retention by regime" (the regime filter, one row per category of each system under it) and, as CSV, the
// retention column of the record of processing activities. A recorded retention of a category the system no longer
// holds stays visible ("no longer held"). Pure functions, unit-tested in retention.test.ts.
import type {
    DataCategory,
    DataClassification,
    Deletion,
    EnvironmentKind,
    RetentionKind,
    SoftwareSystemState,
} from './api';
import type { Translate } from '@clorat/tarol-design';
import { dataOrder, personalCategories, type Snapshot } from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

export interface RetentionRow {
    /** `<system id>/<category>`. */
    readonly id: string;
    readonly systemId: string;
    readonly system: string;
    readonly environment: EnvironmentKind;
    readonly state: SoftwareSystemState;
    readonly classification: DataClassification | null;
    readonly category: DataCategory;
    /** Personal data in the GDPR's sense (personal, special categories, minors). */
    readonly personal: boolean;
    /** The regimes the system falls under, by name, sorted. */
    readonly regimes: readonly string[];
    /** `false`: a retention is recorded for a category the system no longer says it holds. */
    readonly held: boolean;
    /** The recorded retention; null: none. */
    readonly retention: {
        readonly kind: RetentionKind;
        readonly months: number | null;
        readonly basis: string | null;
        readonly note: string | null;
        readonly deletion: Deletion;
    } | null;
}

/** Every category every system not retired holds, and every recorded retention, by system and category. */
export function retentionRows(s: Snapshot): RetentionRow[] {
    const regimes = new Map(s.regimes.map((r) => [r.id, r.name]));
    const recorded = new Map(
        s.retentions.filter((r) => r.state === 'Recorded').map((r) => [`${r.system}/${r.category}`, r]),
    );
    return s.systems
        .filter((x) => x.state !== 'Retired')
        .flatMap((x) => {
            const categories = dataOrder.filter((k) => x.dataCategories.includes(k) || recorded.has(`${x.id}/${k}`));
            return categories.map((k): RetentionRow => {
                const r = recorded.get(`${x.id}/${k}`);
                return {
                    id: `${x.id}/${k}`,
                    systemId: x.id,
                    system: x.name,
                    environment: x.environment,
                    state: x.state,
                    classification: x.dataClassification,
                    category: k,
                    personal: personalCategories.has(k),
                    regimes: x.regimes.map((g) => regimes.get(g) ?? g).sort(byText),
                    held: x.dataCategories.includes(k),
                    retention: r
                        ? { kind: r.kind, months: r.months, basis: r.basis, note: r.note, deletion: r.deletion }
                        : null,
                };
            });
        })
        .sort((a, b) => byText(a.system, b.system) || dataOrder.indexOf(a.category) - dataOrder.indexOf(b.category));
}

/** A period in months as people say it: "10 years", "18 months", "1 month". */
export function periodParts(months: number): { readonly years: number } | { readonly months: number } {
    return months % 12 === 0 ? { years: months / 12 } : { months };
}

/** How long a category is kept, as the lists and the system's page say it: "10 years", "Until the purpose ends: …". */
export function periodText(t: Translate, kept: RetentionRow['retention']): string {
    if (!kept) return t('retention.none');
    if (kept.kind === 'UntilPurposeEnds' || kept.months === null)
        return kept.note ? t('retention.untilPurposeNote', { note: kept.note }) : t('retention.untilPurpose');
    const p = periodParts(kept.months);
    return 'years' in p
        ? t(p.years === 1 ? 'retention.year' : 'retention.years', { n: String(p.years) })
        : t(p.months === 1 ? 'retention.month' : 'retention.months', { n: String(p.months) });
}
