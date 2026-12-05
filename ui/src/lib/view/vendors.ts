// Vendors in the viewer: the findings about each vendor, and the vendors named on a system or element.
import type { Analysis, Finding } from '../model/types';

/** The vendor codes of Atlas's checks (docs/language/findings.md, "Vendors and SaaS"). */
export const VENDOR_CODES = ['contract-expired', 'contract-notice', 'vendor-without-dpa'] as const;

/** Findings about a vendor (contract, data processing agreement), by vendor id; accepted findings left out. */
export function vendorFindings(analysis: Analysis): Map<string, Finding[]> {
    const ids = new Set((analysis.landscape.vendors ?? []).map((v) => v.id));
    const by = new Map<string, Finding[]>();
    for (const f of analysis.findings) {
        if (f.accepted || !(VENDOR_CODES as readonly string[]).includes(f.code)) continue;
        // the vendor is the first ref (VendorRules.cs); vendor-without-dpa adds the elements involved
        const id = f.refs[0];
        if (id && ids.has(id)) by.set(id, [...(by.get(id) ?? []), f]);
    }
    return by;
}

/** The vendors of a system or element: who provides it and who supports it, by name. */
export function vendorsOf(
    analysis: Analysis,
    item: { vendor?: string; supportBy?: string[] },
): { role: 'Vendor' | 'Support'; id: string; name: string }[] {
    const name = (id: string) => analysis.landscape.vendors?.find((v) => v.id === id)?.name ?? id;
    return [
        ...(item.vendor ? [{ role: 'Vendor' as const, id: item.vendor, name: name(item.vendor) }] : []),
        ...(item.supportBy ?? []).map((id) => ({ role: 'Support' as const, id, name: name(id) })),
    ];
}
