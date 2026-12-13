<!--
  @component
  Import a spreadsheet (D-70, ADR-006 E-17): what the file holds, the file (or text pasted), each field's column (guessed from
  the headers, changeable), and the preview: every line new, changed (field by field), unchanged or what is wrong with it,
  as a list with a status column and filter (D-72, not findings, D-22). An editor applies it (D-71): the new and changed
  lines become the model's commands, in the order of the file, each line's result in the list; the first refusal stops.
-->
<script lang="ts">
    import { ListScreen, type Column, type ListFilter } from '@clorat/tarol-components';
    import { Button, Select, type Translate } from '@clorat/tarol-design';
    import { getTarol } from '@clorat/tarol-svelte';
    import { applyPlan, readDescriptions, type Io, type Outcome } from './apply';
    import type { Snapshot } from '../landscape';
    import { parseCsv, type Table } from './csv';
    import { isZip, readXlsx, type Sheet } from './xlsx';
    import {
        fieldLabel,
        fieldsOf,
        guessMapping,
        importKinds,
        planImport,
        type ImportField,
        type ImportKind,
        type FieldChange,
        type LineError,
        type PlannedLine,
        type Value,
    } from './plan';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        /** Whether the person may apply it (the editor role). */
        canEdit: boolean;
        /** Reads the landscape again: after a line whose item changed since the preview (D-71), the preview is refreshed. */
        refresh: () => void;
    }
    const { snapshot, t, canEdit, refresh }: Props = $props();
    const client = getTarol().client;
    const io: Io = { change: (r) => client.change(r), read: (p) => client.read(p) };

    let kind = $state<ImportKind>('systems');
    let text = $state('');
    let fileName = $state<string | undefined>(undefined);
    // a workbook's sheets (D-73), when the file was one; else the CSV text (a file's or pasted)
    let sheets = $state<readonly Sheet[]>([]);
    let sheet = $state(0);
    let unreadable = $state<string | undefined>(undefined);
    const table: Table = $derived(sheets.length > 0 ? (sheets[sheet]?.table ?? parseCsv('')) : parseCsv(text));
    let chosen = $state<Record<string, number | null>>({});
    // a field's column: the one chosen, else the guess from the headers (a new file or kind guesses again)
    const guessed = $derived(guessMapping(kind, table.headers));
    const mapping = $derived(
        Object.fromEntries(
            fieldsOf(kind).map((f) => [f.key, f.key in chosen ? (chosen[f.key] ?? null) : (guessed[f.key] ?? null)]),
        ),
    );

    // the model's label of the field when it has one, else the import's own
    const label = (field: string): string => fieldLabel(kind, field) ?? t(`import.field.${field}`);
    // a value as the preview shows it: a choice by its label, an item by its name
    const names = $derived(
        new Map<string, string>(
            [...snapshot.people, ...snapshot.teams, ...snapshot.systems, ...snapshot.hosts].map((x) => [x.id, x.name]),
        ),
    );
    const show = (f: ImportField, v: Value): string => {
        if (v === null) return '—';
        const one = (x: string): string =>
            f.type.kind === 'choice' ? t(`enum.${f.type.enum}.${x}`) : f.type.kind === 'text' ? x : (names.get(x) ?? x);
        return typeof v === 'string' ? one(v) : v.length === 0 ? '—' : v.map(one).join(', ');
    };
    // the matched items' descriptions, read from their details (the lists carry none), to compare a description cell with
    let descriptions = $state(new Map<string, string | null>());
    // values read from an item's details during a run, newer than the lists (D-71)
    let fresher = $state(new Map<string, Readonly<Record<string, Value>>>());
    const plan = $derived(
        table.headers.length > 0
            ? planImport(kind, table, mapping, snapshot, { show, descriptions, fresher })
            : undefined,
    );
    $effect(() => {
        const missing = (plan?.lines ?? [])
            .filter((l) => l.id !== undefined && l.values['description'] !== undefined && !descriptions.has(l.id))
            .map((l) => l.id ?? '');
        if (missing.length === 0) return;
        void readDescriptions(kind, missing, io).then((read) => {
            descriptions = new Map([...descriptions, ...read]);
        });
    });

    // applying (D-71): each line's outcome by its number; a new run starts afresh
    let outcomes = $state(new Map<number, Outcome>());
    let running = $state(false);
    const toApply = $derived(plan ? plan.counts.new + plan.counts.changed : 0);
    async function apply(): Promise<void> {
        if (!plan || running) return;
        running = true;
        outcomes = new Map();
        fresher = new Map();
        try {
            await applyPlan(kind, plan.lines, io, t('import.reason', { file: fileName ?? t('import.pasted') }), (o) => {
                outcomes = new Map([...outcomes, [o.line, o]]);
            });
            // the app reads the landscape again after every change (App.svelte), so the lines done read as unchanged; an
            // item changed by someone else since the preview is read again here, so the preview shows what is there now
            descriptions = new Map();
            // the lists may not hold the other change yet: what the item's details said takes their place for it
            const stale = [...outcomes.values()].find((o) => o.status === 'stale');
            if (stale) {
                fresher = new Map([...fresher, [stale.id, stale.current]]);
                refresh();
            }
        } finally {
            running = false;
        }
    }
    const done = $derived([...outcomes.values()].filter((o) => o.status === 'done').length);
    const refusal = $derived([...outcomes.values()].find((o) => o.status === 'refused' || o.status === 'stale'));
    const outcomeText = (o: Outcome | undefined): string =>
        !o
            ? ''
            : o.status === 'refused'
              ? t('import.result.refused', { why: t(o.code) })
              : o.status === 'stale'
                ? t('import.result.stale', { fields: o.fields.map(label).join(', ') })
                : t(`import.result.${o.status}`);

    const kindOptions = $derived(importKinds.map((k) => ({ value: k, label: t(`import.kind.${k}`) })));
    const columnOptions = $derived([
        { value: '', label: t('import.notInFile') },
        ...table.headers.map((h, i) => ({
            value: String(i),
            label: h || t('import.columnNumber', { n: String(i + 1) }),
        })),
    ]);

    async function read(e: Event): Promise<void> {
        const file = (e.currentTarget as HTMLInputElement).files?.[0];
        if (!file) return;
        fileName = file.name;
        chosen = {};
        outcomes = new Map();
        fresher = new Map();
        unreadable = undefined;
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (isZip(bytes)) {
            try {
                const read = await readXlsx(bytes);
                // the first sheet with lines below its header, else the first
                sheet = Math.max(
                    0,
                    read.findIndex((x) => x.table.rows.length > 0),
                );
                sheets = read;
                text = '';
            } catch {
                sheets = [];
                text = '';
                unreadable = file.name;
            }
            return;
        }
        // the old binary Excel format starts with an OLE header: say so rather than read it as text
        if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
            sheets = [];
            text = '';
            unreadable = file.name;
            return;
        }
        sheets = [];
        text = new TextDecoder().decode(bytes);
    }

    const errorText = (e: LineError): string =>
        t(`import.error.${e.code}`, { field: e.field ? label(e.field) : '', value: e.value ?? '' });
    const statuses = ['new', 'changed', 'unchanged', 'error'] as const;
    const columns = $derived<Column<PlannedLine>[]>([
        {
            key: 'line',
            header: t('import.col.line'),
            text: (l: PlannedLine) => String(l.line),
            sortBy: (l: PlannedLine) => l.line,
            align: 'end',
            width: '5rem',
        },
        { key: 'status', header: t('import.col.status'), text: (l: PlannedLine) => t(`import.status.${l.status}`) },
        { key: 'name', header: t('import.col.name'), text: (l: PlannedLine) => l.name },
        {
            key: 'what',
            header: t('import.col.what'),
            text: (l: PlannedLine) =>
                l.status === 'error'
                    ? l.errors.map(errorText).join('; ')
                    : l.changes
                          .map((c: FieldChange) =>
                              t('import.change', { field: label(c.field), from: c.from, to: c.to }),
                          )
                          .join('; '),
        },
        ...(outcomes.size > 0
            ? [
                  {
                      key: 'result',
                      header: t('import.col.result'),
                      text: (l: PlannedLine) => outcomeText(outcomes.get(l.line)),
                  },
              ]
            : []),
    ]);
    const filters = $derived<ListFilter<PlannedLine>[]>([
        {
            key: 'status',
            label: t('import.col.status'),
            values: (l: PlannedLine) => [l.status],
            textOf: (v: string) => t(`import.status.${v}`),
            multiple: true,
        },
    ]);
</script>

<section class="import" aria-labelledby="import-title">
    <h1 id="import-title">{t('import.title')}</h1>
    <p class="muted">{t('import.intro')}</p>

    <div class="source">
        <Select
            label={t('import.kind')}
            options={kindOptions}
            value={kind}
            onchange={(e: Event) => {
                kind = (e.currentTarget as HTMLSelectElement).value as ImportKind;
                chosen = {};
                outcomes = new Map();
                fresher = new Map();
                descriptions = new Map();
            }}
        />
        <label class="file">
            <span>{t('import.file')}</span>
            <input
                type="file"
                accept=".csv,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onchange={(e) => void read(e)}
            />
        </label>
        {#if sheets.length > 1}
            <Select
                label={t('import.sheet')}
                options={sheets.map((x, i) => ({ value: String(i), label: x.name }))}
                value={String(sheet)}
                onchange={(e: Event) => {
                    sheet = Number((e.currentTarget as HTMLSelectElement).value);
                    chosen = {};
                    outcomes = new Map();
                    fresher = new Map();
                }}
            />
        {/if}
    </div>
    {#if unreadable}<p class="refused" role="alert">{t('import.unreadable', { file: unreadable })}</p>{/if}
    <label class="paste">
        <span>{t('import.paste')}</span>
        <textarea
            rows="4"
            bind:value={
                () => text,
                (v) => {
                    text = v;
                    fileName = undefined;
                    sheets = [];
                    unreadable = undefined;
                    outcomes = new Map();
                    fresher = new Map();
                }
            }></textarea>
    </label>

    {#if plan}
        <section aria-labelledby="import-columns">
            <h2 id="import-columns">{t('import.columns')}</h2>
            <p class="muted">
                {t('import.read', {
                    lines: String(table.rows.length),
                    columns: String(table.headers.length),
                    file: fileName ?? t('import.pasted'),
                })}
            </p>
            <div class="mapping">
                {#each fieldsOf(kind) as f (f.key)}
                    <Select
                        label={f.need === 'optional'
                            ? label(f.key)
                            : t('import.needed', { field: label(f.key), need: t(`import.need.${f.need}`) })}
                        options={columnOptions}
                        value={mapping[f.key] === null || mapping[f.key] === undefined ? '' : String(mapping[f.key])}
                        onchange={(e: Event) => {
                            const v = (e.currentTarget as HTMLSelectElement).value;
                            chosen = { ...chosen, [f.key]: v === '' ? null : Number(v) };
                        }}
                    />
                {/each}
            </div>
        </section>

        <section aria-labelledby="import-preview" class="preview">
            <p id="import-summary" class="summary" aria-live="polite">
                {#each statuses as s (s)}<span class="badge badge-{s}">
                        {t(`import.count.${s}`, { n: String(plan.counts[s]) })}
                    </span>{/each}
            </p>
            <ListScreen
                title={t('import.preview')}
                level={2}
                rows={plan.lines}
                {columns}
                {filters}
                rowKey={(l: PlannedLine) => String(l.line)}
                csv="import-preview"
            >
                {#snippet cell(l: PlannedLine, c: Column<PlannedLine>)}
                    {#if c.key === 'status'}
                        <span class="badge badge-{l.status}">{t(`import.status.${l.status}`)}</span>
                    {:else if c.key === 'what' && l.status === 'error'}
                        <ul class="what">
                            {#each l.errors as e, i (i)}<li class="error">{errorText(e)}</li>{/each}
                        </ul>
                    {:else if c.key === 'what'}
                        <ul class="what">
                            {#each l.changes as ch (ch.field)}
                                <li>{label(ch.field)}: <del>{ch.from}</del> → <ins>{ch.to}</ins></li>
                            {/each}
                        </ul>
                    {:else if c.key === 'result'}
                        {@const o = outcomes.get(l.line)}
                        {#if o}<span class="badge result-{o.status}">{outcomeText(o)}</span>{/if}
                    {:else}
                        {c.text?.(l)}
                    {/if}
                {/snippet}
            </ListScreen>
            <div class="apply">
                {#if canEdit}
                    <Button variant="primary" loading={running} disabled={toApply === 0} onclick={() => void apply()}>
                        {t('import.apply', { n: String(toApply) })}
                    </Button>
                    <p class="muted">{t('import.applyHow')}</p>
                {:else}
                    <p class="muted">{t('import.editorsOnly')}</p>
                {/if}
            </div>
            {#if outcomes.size > 0 && !running}
                <p role="status" class:refused={refusal !== undefined}>
                    {#if refusal}
                        {t('import.stopped', {
                            done: String(done),
                            line: String(refusal.line),
                            why: outcomeText(refusal),
                        })}
                        {#if refusal.status === 'stale'}{t('import.refreshed')}{/if}
                        {#if refusal.status === 'refused' && refusal.requestId}{t('import.reference', {
                                id: refusal.requestId,
                            })}{/if}
                    {:else}
                        {t('import.applied', { done: String(done) })}
                    {/if}
                </p>
            {/if}
        </section>
    {/if}
</section>

<style>
    .import {
        display: grid;
        gap: var(--t-space-4, 1rem);
        max-width: 80rem;
    }
    h1 {
        margin: 0;
    }
    h2 {
        margin: 0 0 0.5rem;
        font-size: 1.125rem;
    }
    .source {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-4, 1rem);
        align-items: end;
    }
    .source > :global(*) {
        min-width: 14rem;
    }
    .file,
    .paste {
        display: grid;
        gap: 0.25rem;
    }
    textarea {
        font-family: var(--t-font-mono, monospace);
        font-size: 0.875rem;
        inline-size: 100%;
    }
    .mapping {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
        gap: var(--t-space-3, 0.75rem);
    }
    .summary {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2, 0.5rem);
        margin: 0;
    }
    .badge {
        display: inline-block;
        padding: 0 0.5rem;
        border-radius: 999px;
        border: 1px solid var(--t-color-border);
        white-space: nowrap;
    }
    .badge-new {
        border-color: var(--t-color-success);
    }
    .badge-changed {
        border-color: var(--t-color-accent);
    }
    .badge-error {
        border-color: var(--t-color-danger);
        font-weight: 600;
    }
    .what {
        margin: 0;
        padding: 0;
        list-style: none;
        white-space: normal;
    }
    del {
        color: var(--t-color-fg-muted);
    }
    ins {
        text-decoration: none;
        font-weight: 600;
    }
    .apply {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--t-space-3, 0.75rem);
    }
    .result-done {
        border-color: var(--t-color-success);
    }
    .result-refused {
        border-color: var(--t-color-danger);
        font-weight: 600;
        white-space: normal;
    }
    .refused {
        color: var(--t-color-danger);
        font-weight: 600;
    }
    .muted {
        color: var(--t-color-fg-muted);
        margin: 0;
    }
</style>
