// Builders for the unit tests' snapshots (test-only; nothing in the app imports it).
import type {
    AccountsRow,
    CertificatesRow,
    ComponentDetails,
    FrameworkDetails,
    FrameworkId,
    LinksRow,
    SoftwareSystemId,
    SystemsRow,
    VendorId,
    VendorsRow,
} from './api';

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
    vendor: null,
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
    vendor: null,
    supportBy: [],
    state,
});
export const account = (
    id: string,
    system: string | null,
    kind: AccountsRow['kind'] = 'Service',
    more: Partial<AccountsRow> = {},
): AccountsRow => ({
    id,
    name: id,
    kind,
    system,
    directory: null,
    owner: null,
    credential: 'Password',
    certificate: null,
    rotationDays: null,
    rotatedOn: null,
    state: 'Active',
    ...more,
});
export const certificate = (
    id: string,
    expires: string,
    installedOn: string[],
    more: Partial<CertificatesRow> = {},
): CertificatesRow => ({
    id,
    subject: id,
    kind: 'Server',
    issuer: null,
    expires,
    renewal: 'Manual',
    owner: null,
    installedOn,
    state: 'Active',
    ...more,
});
export const vendor = (id: string, roles: VendorsRow['roles'], more: Partial<VendorsRow> = {}): VendorsRow => ({
    id,
    name: id,
    roles,
    owner: null,
    contractEnds: null,
    notice: null,
    dpa: false,
    certifications: [],
    state: 'Active',
    ...more,
});
export const vendorId = (id: string): VendorId => id as VendorId;
