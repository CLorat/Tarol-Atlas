// Builders for the unit tests' snapshots (test-only; nothing in the app imports it).
import type { ComponentDetails, FrameworkDetails, FrameworkId, LinksRow, SoftwareSystemId, SystemsRow } from './api';

const sys = (id: string) => id as SoftwareSystemId;
const fw = (id: string) => id as FrameworkId;
export const component = (
    id: string,
    system: string,
    kind: ComponentDetails['kind'],
    uses: [string, string][] = [],
    state: ComponentDetails['state'] = 'Active',
): ComponentDetails => ({
    id,
    system: sys(system),
    name: id,
    kind,
    description: null,
    frameworks: uses.map(([framework, major]) => ({ framework: fw(framework), major })),
    confidentiality: null,
    integrity: null,
    availability: null,
    assessmentReason: null,
    state,
});
export const link = (
    source: string,
    target: string,
    kind: LinksRow['kind'],
    state: LinksRow['state'] = 'Active',
): LinksRow => ({
    id: `${source}>${target}`,
    source: source,
    target: target,
    kind,
    purpose: null,
    protocol: null,
    port: null,
    transport: null,
    authentication: null,
    account: null,
    state,
});
export const framework = (id: string, name: string, majors: [string, string | null][]): FrameworkDetails => ({
    id,
    name,
    category: 'Runtime',
    website: null,
    majors: majors.map(([version, endOfSupport]) => ({ version, endOfSupport })),
});

export const system = (id: string, name: string, state: SystemsRow['state'] = 'Live'): SystemsRow => ({
    id,
    name,
    owner: null,
    confidentiality: 'Normal',
    integrity: 'Normal',
    availability: 'Normal',
    state,
});
