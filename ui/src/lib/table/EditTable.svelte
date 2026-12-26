<!--
  @component
  A list as a table to edit in place (D-121, D-123), from a spec (`table/engine.ts`): every cell is a button in the grid
  (arrow keys, Home/End, Page Up/Down as DataTable gives them); Enter, F2 or typing opens it, Enter or Tab keeps the value and
  Escape drops it. A kept cell is sent at once as the command that owns it, so each is one event and the server's guards
  decide; a refusal shows at the cell it names and the row keeps its changed cells until the next one is sent. A stale row
  (someone else changed it meanwhile) says so and offers to save again over the new version or to discard. Pasting a
  spreadsheet's range fills the cells from the focused one on and adds rows past the last. The row's menu opens the item or
  retires it after a confirmation. Built in Atlas until Tarol-Svelte has an editable table (upstream suggestion 88).
-->
<script lang="ts" generics="N">
    import type { ChangeRequest } from '@clorat/tarol-client';
    import { DataTable, type Column } from '@clorat/tarol-components';
    import { Button, Dialog, getMessages, MenuButton, VisuallyHidden } from '@clorat/tarol-design';
    import { getTarol } from '@clorat/tarol-svelte';
    import { tick } from 'svelte';
    import { requests } from '../api';
    import { errorFields } from '../tarol/screens';
    import {
        omit,
        parseTsv,
        pasteRows,
        place,
        plan,
        same,
        type ColumnSpec,
        type Draft,
        type TableSpec,
        type Values,
        type Violation,
    } from './engine';

    /** A row of the list: its id, its values as the spec reads them, and whether it may still change. */
    interface TableRow {
        readonly key: string;
        readonly values: Values;
        readonly editable: boolean;
    }

    interface Props {
        spec: TableSpec<N>;
        names: N;
        /** The list's rows (the new ones are the table's own). */
        rows: readonly TableRow[];
        /** The table's accessible name. */
        caption: string;
    }
    const { spec, names, rows: listRows, caption }: Props = $props();

    const t = getMessages();
    const { client } = getTarol();
    // the words of ending an item: retire it (the default) or remove it (a firewall rule), `table.<word>…`
    const word = $derived(`table.${spec.aggregate.ending ?? 'retire'}`);
    // the generated requests by name: the spec names its commands, as the model's screens do
    const changes = requests as unknown as Record<string, (input: Record<string, unknown>) => ChangeRequest<unknown>>;
    const reads = requests as unknown as Record<string, (input: Record<string, unknown>) => { path: string }>;

    /** A row being edited: what its edit started from (the view, with its version), its changed cells and refusals. */
    interface Edit {
        base?: Values;
        version?: number;
        draft: Draft;
        errors: Readonly<Record<string, string>>;
        row?: string | undefined;
        saving: boolean;
        saved?: boolean;
    }
    let edits = $state<Record<string, Edit>>({});
    // the new rows, by their keys (`new-1`, …), in the order they were added
    let added = $state<string[]>([]);
    let counter = 0;
    let announce = $state('');
    // the cells are looked for in the table, not in the document: the page can be in a window of its own (D-139)
    let grid = $state<HTMLElement>();

    interface GridRow {
        readonly key: string;
        readonly row: TableRow | null;
    }
    const rows: GridRow[] = $derived([
        ...listRows.map((row) => ({ key: row.key, row })),
        ...added.map((key) => ({ key, row: null })),
    ]);
    const rowOf = (key: string): TableRow | null => rows.find((r) => r.key === key)?.row ?? null;
    const columnOf = (key: string): ColumnSpec<N> | undefined => spec.columns.find((c) => c.key === key);
    const keys = $derived(spec.columns.map((c) => c.key));

    // a row once the list shows what was saved: its edit is done (the list is read again after each own change)
    $effect(() => {
        for (const r of listRows) {
            const e = edits[r.key];
            if (!e?.saved || e.saving || Object.keys(e.draft).length > 0 || e.row) continue;
            if (e.base && keys.every((k) => same(r.values[k], e.base?.[k]))) edits = omit(edits, r.key);
        }
    });

    /** The values a row shows: what its edit started from (or the list's), with its changed cells on top. */
    function shown(key: string): Values {
        const e = edits[key];
        const start = e?.base ?? rowOf(key)?.values ?? spec.blank;
        return { ...start, ...(e?.draft ?? {}) };
    }
    const firstKey = $derived(spec.columns[0]?.key ?? '');
    const titleOf = (key: string): string => {
        const first = columnOf(firstKey);
        const name = first ? first.text(shown(key), names) : '';
        return name === '' ? t('table.newRow') : name;
    };
    const labelOf = (key: string): string => t(columnOf(key)?.label ?? key);
    const textOf = (key: string, column: string): string => columnOf(column)?.text(shown(key), names) ?? '';

    const columns: Column<GridRow>[] = $derived([
        ...spec.columns.map((c) => ({
            key: c.key,
            header: t(c.label),
            text: (r: GridRow) => textOf(r.key, c.key),
            ...(c.wrap ? { wrap: true } : {}),
            ...(c.width ? { width: c.width } : {}),
        })),
        { key: 'status', header: t('table.column.status') },
    ]);

    function edit(key: string): Edit {
        edits[key] ??= { draft: {}, errors: {}, saving: false };
        return edits[key];
    }

    /** Reads the view an edit starts from: its values and version (the list's row carries no version). */
    async function start(key: string, again = false): Promise<boolean> {
        const e = edit(key);
        if (!rowOf(key)) {
            e.base ??= spec.blank;
            return true;
        }
        if (e.base && e.version !== undefined && !again) return true;
        const view = reads[spec.aggregate.view]?.({ [spec.aggregate.id]: key });
        if (!view) return false;
        const r = await client.read<Readonly<Record<string, unknown>>>(view.path);
        if (!r.ok) {
            e.row = r.violation.kind === 'error' ? r.violation.code : 'table.invalid';
            return false;
        }
        e.base = spec.ofView(r.value);
        if (r.version !== undefined) e.version = r.version;
        return true;
    }

    /** Sends a row's changed cells: an existing one as its commands, a new one as its creation once its cells are in. */
    async function save(key: string): Promise<void> {
        const e = edit(key);
        if (e.saving) return;
        e.saving = true;
        e.row = undefined;
        try {
            if (!(await start(key))) return;
            if (!rowOf(key)) await create(key, e);
            else await change(key, e);
        } finally {
            e.saving = false;
        }
    }

    /** Sends the commands of a draft on one aggregate, one after another, each on the version the one before left. */
    async function sendAll(id: string, e: Edit, skip: readonly string[] = []): Promise<boolean> {
        const now = { ...(e.base ?? spec.blank), ...e.draft };
        for (const step of plan(spec, e.base ?? spec.blank, e.draft, skip)) {
            const request = changes[step.request];
            if (!request) return false;
            const r = await client.change(request({ [spec.aggregate.id]: id, ...step.body }), {
                ...(e.version !== undefined ? { expectedVersion: e.version } : {}),
            });
            if (!r.ok) {
                refuse(e, r.violation, step.request);
                return false;
            }
            if (r.version !== undefined) e.version = r.version;
            e.base = { ...(e.base ?? spec.blank), ...Object.fromEntries(step.columns.map((c) => [c, now[c]])) };
            e.draft = omit(e.draft, ...step.columns);
            e.errors = omit(e.errors, ...step.columns);
            e.saved = true;
        }
        return true;
    }

    async function change(key: string, e: Edit): Promise<void> {
        if (await sendAll(key, e)) {
            e.draft = {};
            announce = t('table.saved', { name: titleOf(key) });
        }
    }

    async function create(key: string, e: Edit): Promise<void> {
        const values = shown(key);
        if (spec.missing(values).length > 0) {
            e.row = 'table.fillIn';
            return;
        }
        const request = changes[spec.create.request];
        if (!request) return;
        const r = await client.change(request(spec.create.body(values)));
        if (!r.ok) {
            refuse(e, r.violation, spec.create.request);
            return;
        }
        const created = r.value as { id: string; version: number };
        added = added.filter((k) => k !== key);
        // the cells the creation doesn't take follow as their own commands on the new item
        const taken = spec.create.columns;
        const rest: Edit = {
            base: { ...spec.blank, ...Object.fromEntries(taken.map((c) => [c, values[c]])) },
            version: created.version,
            draft: omit(values, ...taken),
            errors: {},
            saving: false,
        };
        edits = { ...omit(edits, key), [created.id]: rest };
        if (await sendAll(created.id, rest)) rest.draft = {};
        rest.saved = true;
        announce = t('table.added', { name: titleOf(created.id) });
    }

    function refuse(e: Edit, violation: Violation, request: string): void {
        const placed = place(spec, violation, request, errorFields);
        e.errors = { ...e.errors, ...placed.cells };
        if (placed.row) e.row = placed.row === 'Stream.VersionConflict' ? 'table.stale' : placed.row;
        announce = t('table.notSaved');
    }

    /** Keeps a cell's value: into the row's draft, then the row is sent. */
    async function keep(key: string, column: string, value: unknown): Promise<void> {
        const e = edit(key);
        if (!(await start(key))) return;
        const before = (e.base ?? spec.blank)[column];
        e.errors = omit(e.errors, column);
        e.draft = same(value, before) ? omit(e.draft, column) : { ...e.draft, [column]: value };
        await save(key);
    }

    function discard(key: string): void {
        if (!rowOf(key)) added = added.filter((k) => k !== key);
        edits = omit(edits, key);
    }

    async function saveAgain(key: string): Promise<void> {
        const e = edit(key);
        e.row = undefined;
        // over the new version: read the view again, then send the changed cells on top of it
        if (rowOf(key) && !(await start(key, true))) return;
        await save(key);
    }

    // the row whose retiring waits for its confirmation (D-122, the owner's T-3)
    let retiring = $state<string | null>(null);
    async function retire(key: string): Promise<void> {
        retiring = null;
        const e = edit(key);
        const request = changes[spec.aggregate.retire];
        if (!request || !(await start(key, true))) return;
        const r = await client.change(request({ [spec.aggregate.id]: key }), {
            ...(e.version !== undefined ? { expectedVersion: e.version } : {}),
        });
        if (!r.ok) {
            refuse(e, r.violation, spec.aggregate.retire);
            return;
        }
        edits = omit(edits, key);
        announce = t(`${word}Done`, { name: titleOf(key) });
    }

    function addRow(): string {
        counter += 1;
        const key = `new-${String(counter)}`;
        added = [...added, key];
        edits[key] = { base: spec.blank, draft: {}, errors: {}, saving: false };
        return key;
    }

    const isFixed = (key: string, column: string): boolean => {
        const row = rowOf(key);
        return row !== null && (!row.editable || columnOf(column)?.fixed === true);
    };

    // the open editor: one cell at a time
    let open = $state<{
        key: string;
        column: string;
        text: string;
        value: unknown;
        error?: string | undefined;
    } | null>(null);
    const typed = (column: string): boolean => {
        const editor = columnOf(column)?.editor;
        return editor === 'text' || editor === 'lookup';
    };

    function openCell(key: string, column: string, typedText?: string): void {
        if (isFixed(key, column)) {
            edit(key).errors = {
                ...edit(key).errors,
                [column]: rowOf(key)?.editable === false ? `${word}Row` : 'table.fixed',
            };
            return;
        }
        open = { key, column, text: typedText ?? textOf(key, column), value: shown(key)[column] };
        void start(key);
        void tick().then(() => {
            const editor = grid?.querySelector<HTMLElement>(`[data-editor="${key}|${column}"]`);
            const input = editor instanceof HTMLFieldSetElement ? editor.querySelector('input') : editor;
            input?.focus();
            if (input instanceof HTMLInputElement && typedText === undefined) input.select();
        });
    }

    async function focusCell(key: string, column: string): Promise<void> {
        await tick();
        grid?.querySelector<HTMLElement>(`[data-cell="${key}|${column}"]`)?.focus();
    }

    function neighbour(key: string, column: string, move: 'down' | 'right' | 'left'): [string, string] {
        const i = rows.findIndex((r) => r.key === key);
        const c = keys.indexOf(column);
        if (move === 'down') return [rows[Math.min(i + 1, rows.length - 1)]?.key ?? key, column];
        const to = keys[Math.max(0, Math.min(keys.length - 1, c + (move === 'right' ? 1 : -1)))];
        return [key, to ?? column];
    }

    /**
     * Keeps the open cell (from its text, or its chosen value), moves on, then sends the row. Leaving it by a click elsewhere
     * (`refocus` false) keeps the focus where the click put it, so the next cell's editor isn't closed again.
     */
    function close(keepIt: boolean, move?: 'down' | 'right' | 'left', refocus = true): void {
        const o = open;
        if (!o) return;
        let value = o.value;
        const column = columnOf(o.column);
        if (keepIt && column && typed(o.column)) {
            const parsed = column.parse(o.text, names);
            if (!parsed.ok) {
                open = { ...o, error: parsed.code };
                return;
            }
            value = parsed.value;
        }
        open = null;
        const [key, to] = move ? neighbour(o.key, o.column, move) : [o.key, o.column];
        if (refocus) void focusCell(key, to);
        if (keepIt) void keep(o.key, o.column, value);
    }

    function editorKeys(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            e.preventDefault();
            close(false);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            close(true, 'down');
        } else if (e.key === 'Tab' && open && columnOf(open.column)?.editor !== 'multi') {
            e.preventDefault();
            close(true, e.shiftKey ? 'left' : 'right');
        }
    }

    function cellKeys(e: KeyboardEvent, key: string, column: string): void {
        if (e.key === 'Enter' || e.key === 'F2') {
            e.preventDefault();
            openCell(key, column);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isFixed(key, column)) {
            e.preventDefault();
            const parsed = columnOf(column)?.parse('', names);
            if (parsed?.ok) void keep(key, column, parsed.value);
            else if (parsed) edit(key).errors = { ...edit(key).errors, [column]: parsed.code };
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            openCell(key, column, typed(column) ? e.key : undefined);
        }
    }

    /** A spreadsheet's range pasted into a cell: its cells from there on, rows past the last added as new rows. */
    function paste(e: ClipboardEvent): void {
        const target = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]');
        const text = e.clipboardData?.getData('text/plain') ?? '';
        if (!target || !text || open) return;
        const [key = '', column = ''] = (target.dataset['cell'] ?? '').split('|');
        if (!keys.includes(column)) return;
        e.preventDefault();
        const pasted = pasteRows(spec, parseTsv(text), column, names);
        let i = rows.findIndex((r) => r.key === key);
        let count = 0;
        for (const { draft, errors } of pasted) {
            const row = rows[i]?.key ?? addRow();
            i += 1;
            count += 1;
            if (rowOf(row)?.editable === false) continue;
            const e = edit(row);
            // an existing row's fixed cells (no command changes them) are left as they are
            const fixed = spec.columns.filter((c) => c.fixed && rowOf(row)).map((c) => c.key);
            const kept = omit(draft, ...fixed);
            void start(row).then(async (ok) => {
                if (!ok) return;
                const base = e.base ?? spec.blank;
                for (const [c, v] of Object.entries(kept)) {
                    e.draft = same(v, base[c]) ? omit(e.draft, c) : { ...e.draft, [c]: v };
                }
                e.errors = { ...e.errors, ...errors };
                await save(row);
            });
        }
        announce = t('table.pasted', { count });
    }

    const missingText = (key: string): string =>
        t('table.fillIn', { cells: spec.missing(shown(key)).map(labelOf).join(', ') });
</script>

<p aria-live="polite"><VisuallyHidden>{announce}</VisuallyHidden></p>

{#each spec.columns.filter((c) => c.editor === 'lookup') as c (c.key)}
    <datalist id="table-{c.key}">
        {#each c.options?.(names) ?? [] as o (o.id)}
            <option value={o.name}></option>
        {/each}
    </datalist>
{/each}
<div class="grid" onpaste={paste} bind:this={grid}>
    <DataTable {columns} {rows} rowKey={(r: GridRow) => r.key} {caption} virtualizeAbove={400}>
        {#snippet cell(r: GridRow, c: Column)}
            {@const e = edits[r.key]}
            {#if c.key === 'status'}
                {#if e?.saving}
                    <span class="status">{t('table.saving')}</span>
                {:else if e?.row !== undefined || Object.keys(e?.errors ?? {}).length > 0 || (e && !r.row)}
                    <MenuButton
                        variant="ghost"
                        items={[
                            ...(r.row ? [{ id: 'again', label: t('table.saveAgain') }] : []),
                            { id: 'discard', label: t('table.discard') },
                        ]}
                        onselect={(id: string) => {
                            if (id === 'again') void saveAgain(r.key);
                            else discard(r.key);
                        }}
                    >
                        {t('table.resolve')}<VisuallyHidden>: {titleOf(r.key)}</VisuallyHidden>
                    </MenuButton>
                {:else if r.row?.editable}
                    <!-- one widget per cell: opening the item and retiring it are the row's menu (D-122, T-3) -->
                    <MenuButton
                        variant="ghost"
                        items={[
                            { id: 'open', label: t('table.openShort') },
                            { id: 'retire', label: t(word) },
                        ]}
                        onselect={(id: string) => {
                            if (id === 'open') location.hash = `#${spec.aggregate.route}/${r.key}`;
                            else retiring = r.key;
                        }}
                    >
                        {e?.saved ? t('table.savedShort') : t('table.actions')}<VisuallyHidden>
                            : {titleOf(r.key)}
                        </VisuallyHidden>
                    </MenuButton>
                {:else if r.row}
                    <a href="#{spec.aggregate.route}/{r.key}" aria-label={t('table.openRow', { name: titleOf(r.key) })}>
                        {t(`${word}Shown`)}
                    </a>
                {/if}
            {:else}
                {@const column = columnOf(c.key)}
                {@const key = c.key}
                {@const error = (open?.key === r.key && open.column === key ? open.error : undefined) ?? e?.errors[key]}
                {@const pending = e !== undefined && key in e.draft}
                {@const fixed = isFixed(r.key, key)}
                {#if column && open?.key === r.key && open.column === key}
                    {@const label = `${labelOf(key)}, ${titleOf(r.key)}`}
                    {#if column.editor === 'choice'}
                        <select
                            class="editor"
                            aria-label={label}
                            data-editor="{r.key}|{key}"
                            value={open.value ?? ''}
                            onchange={(ev) => {
                                if (open) open.value = ev.currentTarget.value === '' ? null : ev.currentTarget.value;
                            }}
                            onkeydown={editorKeys}
                            onblur={() => {
                                close(true, undefined, false);
                            }}
                        >
                            {#if column.empty}<option value="">—</option>{/if}
                            {#each column.options?.(names) ?? [] as o (o.id)}<option value={o.id}>
                                    {o.name}
                                </option>{/each}
                        </select>
                    {:else if column.editor === 'check'}
                        <label class="editor check">
                            <input
                                type="checkbox"
                                data-editor="{r.key}|{key}"
                                aria-label={label}
                                checked={open.value === true}
                                onchange={(ev) => {
                                    if (open) open.value = ev.currentTarget.checked;
                                }}
                                onkeydown={editorKeys}
                                onblur={() => {
                                    close(true, undefined, false);
                                }}
                            />
                            {open.value === true ? t('table.yes') : t('table.no')}
                        </label>
                    {:else if column.editor === 'multi'}
                        <fieldset class="editor multi" data-editor="{r.key}|{key}">
                            <legend><VisuallyHidden>{label}</VisuallyHidden></legend>
                            {#each column.options?.(names) ?? [] as o (o.id)}
                                <label>
                                    <input
                                        type="checkbox"
                                        onkeydown={editorKeys}
                                        onfocusout={(ev) => {
                                            const box = ev.currentTarget.closest('fieldset');
                                            if (!box?.contains(ev.relatedTarget as Node | null))
                                                close(true, undefined, false);
                                        }}
                                        checked={((open.value as readonly string[] | null) ?? []).includes(o.id)}
                                        onchange={(ev) => {
                                            if (!open) return;
                                            const now = (open.value as readonly string[] | null) ?? [];
                                            open.value = ev.currentTarget.checked
                                                ? [...now, o.id]
                                                : now.filter((x) => x !== o.id);
                                        }}
                                    />
                                    {o.name}
                                </label>
                            {/each}
                        </fieldset>
                    {:else}
                        <input
                            class="editor"
                            aria-label={label}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? `err-${r.key}-${key}` : undefined}
                            data-editor="{r.key}|{key}"
                            list={column.editor === 'lookup' ? `table-${key}` : undefined}
                            value={open.text}
                            oninput={(ev) => {
                                if (open) open = { ...open, text: ev.currentTarget.value, error: undefined };
                            }}
                            onkeydown={editorKeys}
                            onblur={() => {
                                close(true, undefined, false);
                            }}
                        />
                    {/if}
                {:else}
                    <button
                        type="button"
                        class="cell"
                        class:pending
                        class:invalid={!!error}
                        class:fixed
                        data-cell="{r.key}|{key}"
                        aria-label="{labelOf(key)}, {titleOf(r.key)}: {textOf(r.key, key) || '—'}"
                        aria-describedby={error ? `err-${r.key}-${key}` : undefined}
                        onclick={() => {
                            openCell(r.key, key);
                        }}
                        onkeydown={(ev) => {
                            cellKeys(ev, r.key, key);
                        }}
                    >
                        {textOf(r.key, key) || '—'}
                    </button>
                {/if}
                {#if error}
                    <span class="error" id="err-{r.key}-{key}">{t(error)}</span>
                {/if}
                {#if key === firstKey && (e?.row !== undefined || (e && !r.row && spec.missing(shown(r.key)).length > 0))}
                    <!-- what belongs to the row, under its name: always in view, however far the table scrolls -->
                    <span class="error row">
                        {#if e.row === undefined || e.row === 'table.fillIn'}
                            {missingText(r.key)}
                        {:else if e.row}
                            {t(e.row)}
                        {/if}
                    </span>
                {/if}
            {/if}
        {/snippet}
    </DataTable>
</div>
<Dialog
    open={retiring !== null}
    title={t(`${word}Title`, { name: retiring ? titleOf(retiring) : '' })}
    onclose={() => (retiring = null)}
>
    <p>{t(`${word}Body`)}</p>
    {#snippet footer()}
        <Button variant="secondary" onclick={() => (retiring = null)}>{t('table.cancel')}</Button>
        <Button
            variant="danger"
            onclick={() => {
                if (retiring) void retire(retiring);
            }}
        >
            {t(`${word}Confirm`)}
        </Button>
    {/snippet}
</Dialog>
<div class="actions">
    <Button
        variant="secondary"
        onclick={() => {
            const key = addRow();
            void focusCell(key, firstKey);
        }}
    >
        {t('table.add')}
    </Button>
    <span class="count">{t('table.count', { count: listRows.length })}</span>
</div>

<style>
    .grid :global(td) {
        vertical-align: top;
    }
    .cell {
        display: block;
        min-width: 4rem;
        max-width: 22rem;
        padding: 2px 4px;
        border: 1px solid transparent;
        border-radius: var(--t-radius-1);
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        white-space: normal;
        cursor: cell;
    }
    .cell:hover {
        border-color: var(--t-color-border);
    }
    .cell:focus-visible {
        outline: 2px solid var(--t-color-focus);
        outline-offset: 0;
    }
    .cell.pending {
        background: color-mix(in srgb, var(--t-color-warning) 18%, transparent);
    }
    .cell.invalid {
        border-color: var(--t-color-danger);
    }
    .cell.fixed {
        cursor: default;
        color: var(--t-color-fg-muted);
    }
    .editor {
        min-width: 10rem;
        font: inherit;
    }
    .editor.check {
        display: inline-flex;
        gap: var(--t-space-2);
        align-items: center;
        min-width: 0;
    }
    .editor.multi {
        display: grid;
        gap: 2px;
        max-height: 16rem;
        overflow-y: auto;
        margin: 0;
        padding: var(--t-space-2);
        border: 1px solid var(--t-color-border);
        background: var(--t-color-bg);
    }
    .error {
        display: block;
        max-width: 22rem;
        color: var(--t-color-danger);
        font-size: var(--t-text-xs);
        white-space: normal;
    }
    .status {
        display: block;
        font-size: var(--t-text-sm);
        white-space: normal;
    }
    .actions {
        display: flex;
        gap: var(--t-space-4);
        align-items: center;
        margin-block: var(--t-space-3);
    }
    .count {
        color: var(--t-color-fg-muted);
    }
</style>
