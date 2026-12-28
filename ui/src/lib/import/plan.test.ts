import { describe, expect, it } from 'vitest';
import type { ChangeRequest, Result } from '@clorat/tarol-client';
import { shapes } from '../api';
import { appEn } from '../messages';
import { draft, plan, type Lists, type Plan } from './plan';
import { readRows, shapeOf, type FieldType, type Row } from './rows';
import { newProgress, run } from './run';
import { fill, template, type Filled } from './testworkbook';
import { topics } from './topics';
import { readWorkbook } from './xlsx';

const rowsOf = async (sheets: Parameters<typeof fill>[0]) => readRows(await readWorkbook(fill(sheets)));
const planOf = async (sheets: Readonly<Record<string, Filled>>, lists: Lists = {}, again = false): Promise<Plan> =>
    plan(await rowsOf(sheets), lists, { again });
const codes = (p: Plan) => p.problems.map((x) => `${x.sheet} ${x.row ?? ''} ${x.column ?? ''}: ${x.code}`);
const commands = (p: Plan) => p.steps.map((s) => s.command);

const it1 = { Name: 'IT' };
const ham = { Name: 'HAM', 'Verantwortet von': 'IT' };
const teams = { teams: [{ id: 't1', name: 'IT', state: 'Active' }] };

describe('the template and the model', () => {
    // the template is built from the model (tools/import-template); these fail when the model has moved on without it
    it('has a sheet for every topic, and every column is an input the model has', async () => {
        const read = readRows(await readWorkbook(template()));
        expect(read.problems).toEqual([]);
        expect(read.rows).toEqual([]);
        expect(read.ignored).toEqual([]);
        expect(read.sheets.map((s) => s.topic.entity).sort()).toEqual(topics.map((t) => t.entity).sort());
    });

    it('has a column for every input of the creating commands', async () => {
        const book = await readWorkbook(template());
        const keys = book.sheets.flatMap((s) => [...(s.rows.get(3)?.values() ?? [])].map(String)).join('|');
        // the older free texts, replaced by a choice from the makers (D-91)
        const missing = topics.flatMap((t) =>
            Object.keys(shapeOf(t.create)?.fields ?? {})
                .filter((f) => !new RegExp(`\\b${t.create}\\.${f}\\b`).test(keys))
                .map((f) => `${t.create}.${f}`),
        );
        expect(missing).toEqual(['AddEquipment.vendor', 'AddApplication.vendor', 'AddDevice.vendor']);
    });

    it('offers every member of the enums its columns take', async () => {
        const book = await readWorkbook(template());
        const lists = book.sheets.find((s) => s.name === 'Listen')!;
        const offered = new Set([...lists.rows.values()].flatMap((r) => [...r.values()].map(String)));
        const read = readRows(await readWorkbook(fill('examples')));
        const used = new Set<string>();
        for (const row of read.rows)
            for (const path of row.headers.keys()) {
                const [command = '', field = ''] = path.split('.');
                const type: FieldType | undefined = shapeOf(command)?.fields[field];
                const name = type?.enum ?? type?.of?.enum;
                if (name) used.add(name);
            }
        expect(used.size).toBeGreaterThan(20);
        const enums = shapes.enums as unknown as Record<string, readonly string[]>;
        const missing = [...used].flatMap((e) => enums[e]!.filter((m) => !offered.has(m)).map((m) => `${e}.${m}`));
        expect(missing).toEqual([]);
    });
});

describe('the plan of a workbook', () => {
    it('takes every sheet’s example as it stands, each item after those it names', async () => {
        const read = await rowsOf('examples');
        expect(read.rows).toHaveLength(topics.length);
        // the two examples that name a second row of another sheet: added here
        const p = plan(read, {
            managementRoles: [{ id: 'r', name: 'Datenschutzbeauftragte', state: 'Active' }],
            businessAreas: [{ id: 'a', name: 'Werkstatt', state: 'Active' }],
        });
        expect(p.problems).toEqual([]);
        const made = new Set<string>();
        for (const s of p.steps) {
            for (const v of Object.values(s.input).flat())
                if (typeof v === 'object' && v && 'row' in v)
                    expect(made, `${s.command} needs ${v.row}`).toContain(v.row);
            if (s.makes) made.add(s.makes);
        }
        expect(made.size).toBe(topics.length);
    });

    it('sends a row as its creating command and the commands of its further columns', async () => {
        const p = await planOf({
            'ORG Teams': [it1],
            'ITK Host-Typen': [{ Name: 'Hypervisor', 'Verhält sich wie': 'Physischer Server' }],
            'IT Hosts': [
                { Hostname: 'vm-1', Art: 'Virtuelle Maschine', 'Läuft auf (Host)': 'SRV-1', 'Verantwortet von': 'it' },
                {
                    Hostname: 'srv-1',
                    Art: 'Physischer Server',
                    Typ: 'Hypervisor',
                    Zustand: 'Geplant',
                    'Verantwortet von': 'IT',
                },
            ],
        });
        expect(codes(p)).toEqual([]);
        // the host it runs on first, though it stands below; names are matched as Excel matches them
        expect(commands(p)).toEqual(['FormTeam', 'DefineHostType', 'PlanHost', 'AddHost', 'SetHostType']);
        expect(p.steps[3]!.input).toMatchObject({
            name: 'vm-1',
            kind: 'Virtual',
            runsOn: { row: 'IT Hosts!8' },
            owner: { row: 'ORG Teams!7' },
            space: null,
        });
        expect(p.steps[4]!.input).toEqual({ host: { row: 'IT Hosts!8' }, type: { row: 'ITK Host-Typen!7' } });
    });

    it('names a team’s lead once the role is there, and puts spaces inside spaces', async () => {
        const p = await planOf({
            'ORG Teams': [{ Name: 'IT', 'Geleitet von': 'CISO' }],
            'ORG Rollen': [
                {
                    Name: 'CISO',
                    Rollenart: 'Operativ',
                    'Verantwortet von': 'IT',
                    Verantwortlichkeiten: 'Leitet das ISMS.',
                },
            ],
            'GEB Raumtypen': [{ Name: 'Raum', 'Ortsfest oder mobil': 'Ortsfest' }],
            'GEB Standorte': [ham],
            'GEB Räume': [
                {
                    'Standort (Heimatstandort, wenn mobil)': 'HAM',
                    Name: 'Käfig',
                    Raumtyp: 'Raum',
                    'Teil von (Schlüssel)': 'HAM/Halle',
                    'Verantwortet von': 'IT',
                },
                {
                    'Standort (Heimatstandort, wenn mobil)': 'HAM',
                    Name: 'Halle',
                    Raumtyp: 'Raum',
                    'Verantwortet von': 'IT',
                },
            ],
        });
        expect(codes(p)).toEqual([]);
        expect(commands(p)).toEqual([
            'FormTeam',
            'DefineSpaceType',
            'OpenSite',
            'AddSpace',
            'AddSubSpace',
            'EstablishOperationalRole',
            'ChangeTeam',
        ]);
        expect(p.steps[0]!.input).toMatchObject({ name: 'IT', lead: null });
        expect(p.steps[4]!.input).not.toHaveProperty('site');
        expect(p.steps[6]!.input).toMatchObject({ team: { row: 'ORG Teams!7' }, lead: { row: 'ORG Rollen!7' } });
    });

    it('uses what Atlas has, leaves out what is there, and sends its further columns again when asked', async () => {
        const sheets = {
            'ORG Teams': [it1],
            'IT Hosts': [
                { Hostname: 'SRV-1', Art: 'Physischer Server', 'Verantwortet von': 'IT', 'IP-Adresse': '10.0.0.1' },
                { Hostname: 'srv-2', Art: 'Physischer Server', 'Verantwortet von': 'IT' },
            ],
        };
        const lists = { ...teams, hosts: [{ id: 'h1', name: 'srv-1', state: 'InUse' }] };
        const p = await planOf(sheets, lists);
        expect(commands(p)).toEqual(['AddHost']);
        expect(p.steps[0]!.input).toMatchObject({ name: 'srv-2', owner: { id: 't1' } });
        expect(p.there.map((r) => r.row)).toEqual([7, 7]);
        const again = await planOf(sheets, lists, true);
        expect(commands(again)).toEqual(['AddHost', 'SetHostAddress']);
        expect(again.steps[1]!.input).toEqual({ host: { id: 'h1' }, address: '10.0.0.1' });
        // a retired one is gone: its name is free, and nothing new may name it
        const retired = await planOf(sheets, { ...teams, hosts: [{ id: 'h1', name: 'srv-1', state: 'Retired' }] });
        expect(retired.there).toHaveLength(1);
    });

    it('describes the organisation once, and leaves it once it has a name', async () => {
        const sheets = { 'ORG Organisation': [{ Name: 'Muster Logistik GmbH' }] };
        const one = (name: string | null) => ({ organisationDetails: [{ id: 'o', name }] });
        expect(commands(await planOf(sheets, one(null)))).toEqual(['DescribeOrganisation']);
        expect((await planOf(sheets, one('Muster AG'))).there).toHaveLength(1);
    });

    it('knows rows without a name by what they link', async () => {
        const sheets = {
            'GES Raumbedarfe': [
                { Prozess: 'Lagerung', Raum: 'HAM/Halle', 'Wie sehr': 'Notwendig', Schutzstufe: 'Eingeschränkt' },
            ],
        };
        const lists = {
            businessProcesses: [{ id: 'p', name: 'Lagerung', state: 'Active' }],
            spaces: [{ id: 's', name: 'Halle', siteName: 'HAM', state: 'Active' }],
        };
        const need = { id: 'n', process: 'p', space: 's', state: 'Active' };
        expect((await planOf(sheets, { ...lists, needs: [need] })).there).toHaveLength(1);
        expect((await planOf(sheets, { ...lists, needs: [{ ...need, space: 'other' }] })).there).toHaveLength(0);
        expect((await planOf(sheets, { ...lists, needs: [{ ...need, state: 'Dropped' }] })).there).toHaveLength(0);
    });

    it('says what is wrong at its sheet, row and column, each once', async () => {
        const p = await planOf(
            {
                'ORG Teams': [it1, { Name: ' it ' }, { Name: 'Leitstand', 'E-Mail': 'leitstand' }],
                'ORG Rollen': [{ Name: 'CISO', Verantwortlichkeiten: 'Leitet das ISMS.' }],
                'IT Hosts': [
                    { Hostname: 'srv-1', Art: 'Mainframe', 'Verantwortet von': 'Einkauf' },
                    { Art: 'Physischer Server', 'Verantwortet von': 'Doppelt', 'IP-Adresse': '10.0.0' },
                ],
                'LIE Verträge': [
                    {
                        Lieferant: 'ACME',
                        Gegenstand: 'Wartung',
                        'Verantwortet von': 'IT',
                        Beginnt: '31.02.2026',
                        'Kündigung (Tage)': 'drei',
                    },
                ],
            },
            {
                vendors: [{ id: 'v', name: 'ACME', state: 'Active' }],
                teams: ['a', 'b'].map((id) => ({ id, name: 'Doppelt', state: 'Active' })),
            },
        );
        expect(codes(p)).toEqual(
            expect.arrayContaining([
                'ORG Teams 8 Name: import.twice',
                'ORG Teams 9 E-Mail: Email',
                'IT Hosts 7 Art: import.notInList',
                'ORG Rollen 7 Rollenart: Required',
                'IT Hosts 7 Verantwortet von: import.unknownName',
                'IT Hosts 8 Hostname: Required',
                'IT Hosts 8 Verantwortet von: import.ambiguous',
                'LIE Verträge 7 Beginnt: import.notDay',
                'LIE Verträge 7 Kündigung (Tage): import.notInteger',
            ]),
        );
        expect(new Set(codes(p)).size).toBe(p.problems.length);
        const own = p.problems.filter((x) => x.code.startsWith('import.'));
        expect(own.filter((x) => !(x.code in appEn))).toEqual([]);
    });

    it('refuses a label whose code the model no longer has', async () => {
        const book = await readWorkbook(
            fill({
                'ORG Teams': [it1],
                'IT Hosts': [{ Hostname: 'a', Art: 'Physischer Server', 'Verantwortet von': 'IT' }],
            }),
        );
        const older = book.sheets.map((s) =>
            s.name !== 'Listen'
                ? s
                : {
                      ...s,
                      rows: new Map(
                          [...s.rows].map(([n, r]) => [
                              n,
                              new Map([...r].map(([c, v]) => [c, v === 'Physical' ? 'Mainframe' : v])),
                          ]),
                      ),
                  },
        );
        expect(codes(plan(readRows({ ...book, sheets: older }), {}))).toEqual(['IT Hosts 7 Art: import.notInList']);
        expect(codes(plan(readRows(book), {}))).toEqual([]);
    });

    it('doesn’t drop a result given for an objective that is still open', async () => {
        const goal = {
            Titel: 'Ausfälle senken',
            'Verantwortet von': 'IT',
            'Fällig am': 46387,
            Zielwert: '< 2',
            Ergebnis: '1,4',
        };
        expect(codes(await planOf({ 'STE Ziele': [goal] }, teams))).toContain('STE Ziele 7 Ergebnis: import.outcome');
        const reached = await planOf({ 'STE Ziele': [{ ...goal, Stand: 'Erreicht' }] }, teams);
        expect(codes(reached)).toEqual([]);
        expect(reached.steps[1]?.input).toMatchObject({ outcome: '1,4' });
    });

    it('refuses a planned part of a system, which the model has no command for', async () => {
        const erp = { Name: 'ERP', Anlagentyp: 'IT', 'Verantwortet von': 'IT' };
        const p = await planOf(
            { 'IT Technische Anlagen': [erp, { ...erp, Name: 'ERP-Kern', 'Teil von': 'ERP', Zustand: 'Geplant' }] },
            { ...teams, systemTypes: [{ id: 's', name: 'IT', state: 'Active' }] },
        );
        expect(codes(p)).toEqual(['IT Technische Anlagen 8 Zustand: import.notPlanned']);
    });

    it('finds a circle of rows that need each other first', async () => {
        const p = await planOf({
            'ORG Teams': [
                { Name: 'A', 'Teil von': 'B' },
                { Name: 'B', 'Teil von': 'A' },
            ],
        });
        expect(p.problems.map((x) => x.code)).toEqual(['import.circle']);
    });

    it('accepts days as Excel’s and as typed, yes and no as words and as cells, and numbers as names', async () => {
        const p = await planOf(
            {
                'LIE Verträge': [
                    {
                        Lieferant: 'ACME',
                        Gegenstand: 2024,
                        'Verantwortet von': 'IT',
                        'Autom. Verlängerung': 'Nein',
                        'AVV liegt vor': 'JA',
                        Beginnt: 46387,
                        Endet: '1.2.2027',
                    },
                ],
                'DS Datenkategorien': [
                    { Name: 'Touren', Personenbezogen: true, 'Besondere Kategorie (Art. 9)': 'nein' },
                ],
            },
            { ...teams, vendors: [{ id: 'v', name: 'ACME', state: 'Active' }] },
        );
        const contract = p.steps.find((s) => s.command === 'ConcludeContract');
        expect(contract?.input).toMatchObject({ subject: '2024', starts: '2026-12-31', ends: '2027-02-01' });
        expect(p.steps.find((s) => s.command === 'DefineDataCategory')?.input).toMatchObject({
            personal: true,
            special: false,
        });
    });

    it('turns every variant of a row into a command the model has', async () => {
        const read = await rowsOf('examples');
        const variants = [
            { zustand: 'Geplant' },
            { rollenart: 'Operativ' },
            { stand: 'Erreicht' },
            { stand: 'Verfehlt' },
        ];
        for (const v of variants)
            for (const row of read.rows) {
                if (!row.choices.has(Object.keys(v)[0]!)) continue;
                const chosen: Row = { ...row, choices: new Map([...row.choices, ...Object.entries(v)]) };
                const d = draft(chosen);
                for (const c of [d.create, ...d.more])
                    expect(c && shapeOf(c.command), `${row.sheet}: ${c?.command ?? ''}`).toBeDefined();
            }
    });
});

describe('a run', () => {
    const answer = (status: number, code?: string): Result<unknown> =>
        code
            ? { ok: false, status, violation: { kind: 'error', code } }
            : ({ ok: true, value: { id: `id${status}` } } as Result<unknown>);

    it('puts in the new ids, notes a refusal, and leaves out what needed the refused', async () => {
        const p = await planOf({
            'ORG Teams': [it1],
            'GEB Standorte': [ham],
            'ITK Hersteller': [{ Name: 'Dell' }],
        });
        const sent: ChangeRequest<unknown>[] = [];
        const progress = newProgress();
        const stopped = await run(p.steps, progress, (request) => {
            sent.push(request);
            return Promise.resolve(request.path.endsWith('/teams') ? answer(409, 'Team.TeamNameTaken') : answer(200));
        });
        expect(stopped).toBeUndefined();
        expect(sent.map((r) => r.path)).toEqual(['/api/teams', '/api/makers']);
        expect(p.steps.map((s) => progress.outcomes.get(s.key))).toEqual([
            { kind: 'refused', code: 'Team.TeamNameTaken' },
            { kind: 'blocked', by: 'ORG Teams!7' },
            { kind: 'done' },
        ]);
    });

    it('stops at a lost connection and goes on from there with the same key', async () => {
        const p = await planOf({ 'ORG Teams': [it1], 'GEB Standorte': [ham] });
        const sent: { key: string; body: unknown }[] = [];
        let online = false;
        const send = (request: ChangeRequest<unknown>, { key }: { key: string }) => {
            sent.push({ key, body: request.body });
            const lost = sent.length === 2 && !online;
            return Promise.resolve(lost ? answer(0, 'Network') : answer(200));
        };
        const progress = newProgress();
        expect(await run(p.steps, progress, send)).toBe('Network');
        expect(progress.outcomes.size).toBe(1);
        online = true;
        expect(await run(p.steps, progress, send)).toBeUndefined();
        expect(sent).toHaveLength(3);
        expect(sent[2]).toEqual(sent[1]);
        expect(sent[2]?.body).toMatchObject({ name: 'HAM', owner: 'id200' });
    });
});
