// The servers view's required firewall flows as CSV: the same bytes as the prototype's flowsCsv, the server's
// Views.FlowsCsv and `atlas rules --csv` (tests/fixtures/prototype-flows.csv), so the panel can export exactly its filter.
import { formatPorts } from '../model/net';
import type { Analysis, RequiredFlow } from '../model/types';

export type FlowFilter = 'all' | 'missing' | 'allowed';

export const filterFlows = (flows: RequiredFlow[], filter: FlowFilter): RequiredFlow[] =>
    flows.filter((f) =>
        filter === 'all' ? true : filter === 'missing' ? f.status !== 'allowed' : f.status === 'allowed',
    );

export function flowsCsv(a: Analysis, flows: RequiredFlow[]): string {
    const names = new Map(a.landscape.elements.map((e) => [e.id, e.name]));
    const name = (id: string) => names.get(id) ?? id;
    const esc = (s: string) => (/[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const rows = [
        [
            'status',
            'source',
            'source zone',
            'source addresses',
            'destination',
            'destination zone',
            'destination addresses',
            'protocol',
            'ports',
            'application',
            'covering rules',
            'needed by',
        ],
    ];
    for (const f of flows) {
        if (!f.filtered) continue;
        rows.push([
            f.status,
            name(f.from),
            f.fromZone ?? '',
            f.sources.join(' '),
            name(f.to),
            f.toZone ?? '',
            f.destinations.join(' '),
            f.protocol,
            formatPorts(f.ports),
            f.apps.join('/'),
            f.rules.join(' '),
            f.via.join(' '),
        ]);
    }
    return rows.map((r) => r.map(esc).join(',')).join('\n') + '\n';
}

/** Offers text as a file download. */
export function download(text: string, type: string, file: string): void {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = file;
    a.click();
    setTimeout(() => {
        URL.revokeObjectURL(a.href);
    }, 1000);
}
