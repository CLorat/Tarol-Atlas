import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Analysis } from '../model/types';
import { filterFlows, flowsCsv } from './flows';

// tests/fixtures/servers-view.json is the servers view of the prototype's example, converted
// (`atlas export tests/fixtures/prototype-atlas --view servers`)
const repo = new URL('../../../../', import.meta.url);
const servers = JSON.parse(readFileSync(new URL('tests/fixtures/servers-view.json', repo), 'utf8')) as Analysis;

describe('flows CSV', () => {
    it('is byte-identical to the prototype and the server', () => {
        const expected = readFileSync(new URL('tests/fixtures/prototype-flows.csv', repo), 'utf8');
        expect(flowsCsv(servers, servers.view?.flows ?? [])).toBe(expected);
    });

    it('exports what the panel shows', () => {
        const flows = servers.view?.flows ?? [];
        const missing = filterFlows(flows, 'missing');
        expect(missing.length).toBeGreaterThan(0);
        expect(missing.every((f) => f.status !== 'allowed')).toBe(true);
        expect(filterFlows(flows, 'allowed').length + missing.length).toBe(flows.length);
        expect(flowsCsv(servers, missing).split('\n').length).toBe(missing.filter((f) => f.filtered).length + 2);
    });
});
