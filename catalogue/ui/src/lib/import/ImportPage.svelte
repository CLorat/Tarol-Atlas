<!--
  @component
  Import a spreadsheet (D-70, ADR-006 E-17): what the file holds, the file (or text pasted), each field's column (guessed from
  the headers, changeable), and the preview: every line new, changed (field by field), unchanged or what is wrong with it,
  as a list with a status column and filter (D-72, not findings, D-22). Nothing is written yet; applying comes with D-71.
-->
<script lang="ts">
    import { ListScreen, type Column, type ListFilter } from '@clorat/tarol-components';
    import { Select, type Translate } from '@clorat/tarol-design';
    import type { Snapshot } from '../landscape';
    import { parseCsv, type Table } from './csv';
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
    }
    const { snapshot, t }: Props = $props();

    let kind = $state<ImportKind>('systems');
    let text = $state('');
    let fileName = $state<string | undefined>(undefined);
    const table: Table = $derived(parseCsv(text));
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
    const plan = $derived(table.headers.length > 0 ? planImport(kind, table, mapping, snapshot, show) : undefined);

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
        text = await file.text();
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
            }}
        />
        <label class="file">
            <span>{t('import.file')}</span>
            <input type="file" accept=".csv,text/csv,text/plain" onchange={(e) => void read(e)} />
        </label>
    </div>
    <label class="paste">
        <span>{t('import.paste')}</span>
        <textarea
            rows="4"
            bind:value={
                () => text,
                (v) => {
                    text = v;
                    fileName = undefined;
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
                    {:else}
                        {c.text?.(l)}
                    {/if}
                {/snippet}
            </ListScreen>
            <p class="muted">{t('import.nothingWritten')}</p>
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
    .muted {
        color: var(--t-color-fg-muted);
        margin: 0;
    }
</style>
