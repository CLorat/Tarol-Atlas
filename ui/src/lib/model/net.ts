import type { PortRange } from './types';

/** `443`, `8000-8099,9000`, or `any` for no ports (as the prototype's `net.ts` and the server write them). */
export function formatPorts(r: PortRange[]): string {
    if (r.length === 0) return 'any';
    return r.map((p) => (p.from === p.to ? String(p.from) : `${String(p.from)}-${String(p.to)}`)).join(',');
}
