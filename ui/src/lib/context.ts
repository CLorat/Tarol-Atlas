// The context's figures and to-dos (ISO/IEC 27001 4.2), computed from the interested parties and their requirements (pure,
// so it is tested without a server).
import type { InterestedPartiesRow, RequirementSource, RequirementsRow } from './api';

/** What the overview shows of the interested parties and their requirements. */
export interface PartyContext {
    /** Active interested parties. */
    readonly parties: number;
    /** Requirements in force that the management system addresses (4.2 c). */
    readonly addressed: number;
    /** Requirements in force by source, most first. */
    readonly bySource: readonly { readonly source: RequirementSource; readonly count: number }[];
    /** Active parties without a requirement in force: what they require is not recorded yet. */
    readonly partiesWithoutRequirements: readonly { readonly id: string; readonly name: string }[];
    /**
     * Requirements in force that the management system addresses but that name no business area and no site: no scope (step 4) can take
     * them in until they say where they apply.
     */
    readonly requirementsWithoutPlace: readonly { readonly id: string; readonly title: string }[];
}

/** The context of the active parties and the requirements in force; retired parties and withdrawn requirements don't count. */
export function partyContext(
    parties: readonly InterestedPartiesRow[],
    requirements: readonly RequirementsRow[],
): PartyContext {
    const active = parties.filter((p) => p.state === 'Active');
    const inForce = requirements.filter((r) => r.state === 'InForce');
    const sources = new Map<RequirementSource, number>();
    for (const r of inForce) sources.set(r.source, (sources.get(r.source) ?? 0) + 1);
    return {
        parties: active.length,
        addressed: inForce.filter((r) => r.addressed).length,
        bySource: [...sources].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
        partiesWithoutRequirements: active
            .filter((p) => (p.requirements ?? 0) === 0)
            .map((p) => ({ id: p.id, name: p.name }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        requirementsWithoutPlace: inForce
            .filter((r) => r.addressed && r.areas.length === 0 && r.sites.length === 0)
            .map((r) => ({ id: r.id, title: r.title }))
            .sort((a, b) => a.title.localeCompare(b.title)),
    };
}
