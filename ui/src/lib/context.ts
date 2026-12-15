// The context's figures (ISO/IEC 27001 4.2), computed from the interested parties and their requirements (pure, so it is
// tested without a server). Its to-dos (parties without requirements, requirements that apply nowhere) are the server's
// (D-31).
import type { InterestedPartiesRow, RequirementSource, RequirementsRow } from './api';

/** What the overview shows of the interested parties and their requirements. */
export interface PartyContext {
    /** Active interested parties. */
    readonly parties: number;
    /** Requirements in force that the management system addresses (4.2 c). */
    readonly addressed: number;
    /** Requirements in force by source, most first. */
    readonly bySource: readonly { readonly source: RequirementSource; readonly count: number }[];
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
    };
}
