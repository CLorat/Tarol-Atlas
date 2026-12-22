<!--
  @component
  The interfaces as a table to edit in place (D-121, `#/interfaces/table`), for editors. Every cell is a button in the
  grid (arrow keys, Home/End, Page Up/Down as DataTable gives them); Enter, F2 or typing opens it, Enter or Tab keeps the
  value and Escape drops it. A kept cell is sent at once as the command that owns it (Rename, Change, Change owner), so
  each is one event and the server's guards decide; a refusal shows at the cell it names and the row keeps its changed
  cells until the next one is sent. A stale row (someone else changed it meanwhile) says so and offers to save again over
  the new version or to discard. Pasting a spreadsheet's range fills the cells from the focused one on and adds rows past
  the last. The rules are in `interfacetable.ts`; built in Atlas until Tarol-Svelte has an editable table (upstream
  suggestion 88).
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { DataTable, type Column } from '@clorat/tarol-components';
    import { Button, Dialog, getMessages, MenuButton, VisuallyHidden } from '@clorat/tarol-design';
    import { getTarol, query } from '@clorat/tarol-svelte';
    import { tick } from 'svelte';
    import {
        requests,
        type ApplicationsRow,
        type DataCategoriesRow,
        type DataStoresRow,
        type DevicesRow,
        type InterfaceDetails,
        type InterfacesRow,
        type ManagementRolesRow,
        type TeamsRow,
    } from './api';
    import {
        addition,
        blank,
        cellText,
        columnKeys,
        commandColumns,
        editable,
        missing,
        omit,
        parseCell,
        parseTsv,
        pasteRows,
        place,
        plan,
        same,
        valuesOfRow,
        valuesOfView,
        type ColumnKey,
        type Command,
        type Draft,
        type Names,
        type RowValues,
        type Violation,
    } from './interfacetable';
    import { errorFields } from './tarol/screens';

    const t = getMessages();
    const { client } = getTarol();

    let retired = $state(false);
    const interfaces = query<Page<InterfacesRow>>(() =>
        requests.interfaces({ limit: 200, ...(retired ? {} : { state: 'Active' }) }),
    );
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const dataStores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const roles = query<Page<ManagementRolesRow>>(() => requests.managementRoles({ limit: 200 }));
    const reads = [interfaces, devices, applications, dataStores, categories, teams, roles];
    const failed = $derived(reads.find((r) => r.violation)?.violation);
    const ready = $derived(reads.every((r) => r.value !== undefined));

    // what names are matched against; retired components, categories, teams and roles stay so old rows still show names
    const names: Names = $derived({
        components: [
            ...(devices.value?.items ?? []).map((d) => ({ id: d.id, name: d.name, kind: 'device' as const })),
            ...(applications.value?.items ?? []).map((a) => ({ id: a.id, name: a.name, kind: 'application' as const })),
            ...(dataStores.value?.items ?? []).map((d) => ({ id: d.id, name: d.name, kind: 'dataStore' as const })),
        ],
        categories: (categories.value?.items ?? []).map((c) => ({ id: c.id, name: c.name })),
        teams: (teams.value?.items ?? []).map((x) => ({ id: x.id, name: x.name })),
        roles: (roles.value?.items ?? []).map((x) => ({ id: x.id, name: x.name })),
        kinds: (['Automatic', 'FileTransfer', 'ManualEntry', 'Email', 'Paper'] as const).map((k) => ({
            id: k,
            name: t(`enum.TransferKind.${k}`),
        })),
        frequencies: (['OnDemand', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly'] as const).map((f) => ({
            id: f,
            name: t(`enum.TransferFrequency.${f}`),
        })),
    });
    // what a choice offers: only what is in use (a retired team or role can't be chosen; the server refuses it too)
    const activeTeams = $derived((teams.value?.items ?? []).filter((x) => x.state === 'Active'));
    const activeRoles = $derived((roles.value?.items ?? []).filter((x) => x.state === 'Active'));
    const activeCategories = $derived((categories.value?.items ?? []).filter((c) => c.state === 'Active'));
    const kindOf = {
        device: 'table.end.device',
        application: 'table.end.application',
        dataStore: 'table.end.dataStore',
    };

    /** A row being edited: what its edit started from (the view, with its version), its changed cells and refusals. */
    interface Edit {
        base?: RowValues;
        version?: number;
        draft: Draft;
        errors: Partial<Record<ColumnKey, string>>;
        row?: string | undefined;
        saving: boolean;
        saved?: boolean;
    }
    let edits = $state<Record<string, Edit>>({});
    // the new rows, by their keys (`new-1`, …), in the order they were added
    let added = $state<string[]>([]);
    let counter = 0;
    let announce = $state('');

    interface GridRow {
        readonly key: string;
        readonly row: InterfacesRow | null;
    }
    const rows: GridRow[] = $derived([
        ...(interfaces.value?.items ?? []).map((row) => ({ key: row.id, row })),
        ...added.map((key) => ({ key, row: null })),
    ]);
    const rowOf = (key: string): InterfacesRow | null => rows.find((r) => r.key === key)?.row ?? null;

    // a row once the list shows what was saved: its edit is done (the list read again after each own change)
    $effect(() => {
        const items = interfaces.value?.items ?? [];
        for (const r of items) {
            const e = edits[r.id];
            if (!e?.saved || e.saving || Object.keys(e.draft).length > 0 || e.row) continue;
            const shown = valuesOfRow(r);
            if (e.base && columnKeys.every((k) => same(shown[k], e.base?.[k]))) edits = omit(edits, r.id);
        }
    });

    /** The values a row shows: what its edit started from (or the list's), with its changed cells on top. */
    function shown(key: string): RowValues {
        const e = edits[key];
        const row = rowOf(key);
        const start = e?.base ?? (row ? valuesOfRow(row) : blank);
        return { ...start, ...(e?.draft ?? {}) };
    }
    const titleOf = (key: string): string => (shown(key).name === '' ? t('table.newRow') : shown(key).name);
    const labelOf = (c: ColumnKey): string => t(`table.column.${c}`);
    const textOf = (key: string, c: ColumnKey): string => cellText(c, shown(key), names, t('table.external'));

    const columns: Column<GridRow>[] = $derived([
        ...columnKeys.map((key) => ({
            key,
            header: labelOf(key),
            text: (r: GridRow) => textOf(r.key, key),
            wrap: key === 'purpose' || key === 'data',
            ...(key === 'purpose'
                ? { width: '16rem' }
                : key === 'name' || key === 'from' || key === 'to'
                  ? { width: '10rem' }
                  : {}),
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
            e.base ??= blank;
            return true;
        }
        if (e.base && e.version !== undefined && !again) return true;
        const r = await client.read<InterfaceDetails>(requests.interfaceDetails({ interface: key as never }).path);
        if (!r.ok) {
            e.row = r.violation.kind === 'error' ? r.violation.code : 'table.invalid';
            return false;
        }
        e.base = valuesOfView(r.value);
        if (r.version !== undefined) e.version = r.version;
        return true;
    }

    function send(command: Command, id: string, body: Readonly<Record<string, unknown>>) {
        const input = { interface: id, ...body } as never;
        if (command === 'renameInterface') return requests.renameInterface(input);
        if (command === 'changeInterfaceOwner') return requests.changeInterfaceOwner(input);
        if (command === 'reconnectInterface') return requests.reconnectInterface(input);
        return requests.changeInterface(input);
    }

    /** Sends a row's changed cells: an existing one as its commands, a new one as Add once its required cells are in. */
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

    async function change(key: string, e: Edit): Promise<void> {
        for (const step of plan(e.base ?? blank, e.draft)) {
            const r = await client.change(send(step.command, key, step.body), {
                ...(e.version !== undefined ? { expectedVersion: e.version } : {}),
            });
            if (!r.ok) {
                refuse(e, r.violation, step.command);
                return;
            }
            if (r.version !== undefined) e.version = r.version;
            const columns: readonly ColumnKey[] = commandColumns[step.command];
            const now = shown(key);
            e.base = { ...(e.base ?? blank), ...Object.fromEntries(columns.map((c) => [c, now[c]])) };
            e.draft = omit(e.draft, ...columns);
            e.errors = omit(e.errors, ...columns);
            e.saved = true;
            announce = t('table.saved', { name: titleOf(key) });
        }
        e.draft = {};
    }

    async function create(key: string, e: Edit): Promise<void> {
        const values = shown(key);
        const lacking = missing(values);
        if (lacking.length > 0) {
            e.row = 'table.fillIn';
            return;
        }
        const r = await client.change(requests.addInterface(addition(values) as never));
        if (!r.ok) {
            refuse(e, r.violation, 'addInterface');
            return;
        }
        added = added.filter((k) => k !== key);
        edits = omit(edits, key);
        announce = t('table.added', { name: values.name });
    }

    function refuse(e: Edit, violation: Violation & { kind: string }, request: string): void {
        const placed = place(violation, request, errorFields);
        e.errors = { ...e.errors, ...placed.cells };
        if (placed.row) e.row = placed.row === 'Stream.VersionConflict' ? 'table.stale' : placed.row;
        announce = t('table.notSaved');
    }

    /** Keeps a cell's value: into the row's draft, then the row is sent. */
    async function keep(key: string, column: ColumnKey, value: unknown): Promise<void> {
        const e = edit(key);
        if (!(await start(key))) return;
        const before = (e.base ?? blank)[column];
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
        if (!(await start(key, true))) return;
        const r = await client.change(requests.retireInterface({ interface: key as never }), {
            ...(e.version !== undefined ? { expectedVersion: e.version } : {}),
        });
        if (!r.ok) {
            refuse(e, r.violation, 'retireInterface');
            return;
        }
        edits = omit(edits, key);
        announce = t('table.retiredDone', { name: titleOf(key) });
    }

    function addRow(): string {
        counter += 1;
        const key = `new-${String(counter)}`;
        added = [...added, key];
        edits[key] = { base: blank, draft: {}, errors: {}, saving: false };
        return key;
    }

    // the open editor: one cell at a time
    let open = $state<{
        key: string;
        column: ColumnKey;
        text: string;
        value: unknown;
        error?: string | undefined;
    } | null>(null);
    const kind = (c: ColumnKey): 'text' | 'end' | 'choice' | 'data' =>
        c === 'from' || c === 'to'
            ? 'end'
            : c === 'data'
              ? 'data'
              : c === 'kind' || c === 'frequency' || c === 'performedBy' || c === 'performedByRole' || c === 'owner'
                ? 'choice'
                : 'text';

    function openCell(key: string, column: ColumnKey, typed?: string): void {
        if (!editable(rowOf(key)?.state)) {
            edit(key).errors[column] = 'table.retiredRow';
            return;
        }
        const v = shown(key);
        open = { key, column, text: typed ?? textOf(key, column), value: v[column] };
        void start(key);
        void tick().then(() => {
            const editor = document.querySelector<HTMLElement>(`[data-editor="${key}|${column}"]`);
            const input = editor instanceof HTMLFieldSetElement ? editor.querySelector('input') : editor;
            input?.focus();
            if (input instanceof HTMLInputElement && typed === undefined) input.select();
        });
    }

    async function focusCell(key: string, column: string): Promise<void> {
        await tick();
        document.querySelector<HTMLElement>(`[data-cell="${key}|${column}"]`)?.focus();
    }

    function neighbour(key: string, column: ColumnKey, move: 'down' | 'right' | 'left'): [string, ColumnKey] {
        const i = rows.findIndex((r) => r.key === key);
        const c = columnKeys.indexOf(column);
        if (move === 'down') return [rows[Math.min(i + 1, rows.length - 1)]?.key ?? key, column];
        const to = columnKeys[Math.max(0, Math.min(columnKeys.length - 1, c + (move === 'right' ? 1 : -1)))];
        return [key, to ?? column];
    }

    /** Keeps the open cell (from its text, or its chosen value), moves on, then sends the row. */
    function close(keepIt: boolean, move?: 'down' | 'right' | 'left'): void {
        const o = open;
        if (!o) return;
        let value = o.value;
        if (keepIt && (kind(o.column) === 'text' || kind(o.column) === 'end')) {
            const parsed = parseCell(o.column, o.text, names);
            if (!parsed.ok) {
                open = { ...o, error: parsed.code };
                return;
            }
            value = parsed.value;
        }
        open = null;
        const [key, column] = move ? neighbour(o.key, o.column, move) : [o.key, o.column];
        void focusCell(key, column);
        if (keepIt) void keep(o.key, o.column, value);
    }

    function editorKeys(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            e.preventDefault();
            close(false);
        } else if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement && e.target.type === 'checkbox')) {
            e.preventDefault();
            close(true, 'down');
        } else if (e.key === 'Tab' && open && kind(open.column) !== 'data') {
            e.preventDefault();
            close(true, e.shiftKey ? 'left' : 'right');
        }
    }

    function cellKeys(e: KeyboardEvent, key: string, column: ColumnKey): void {
        if (e.key === 'Enter' || e.key === 'F2') {
            e.preventDefault();
            openCell(key, column);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && editable(rowOf(key)?.state)) {
            e.preventDefault();
            const parsed = parseCell(column, '', names);
            if (parsed.ok) void keep(key, column, parsed.value);
            else edit(key).errors[column] = parsed.code;
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            openCell(key, column, kind(column) === 'text' || kind(column) === 'end' ? e.key : undefined);
        }
    }

    /** A spreadsheet's range pasted into a cell: its cells from there on, rows past the last added as new rows. */
    function paste(e: ClipboardEvent): void {
        const target = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]');
        const text = e.clipboardData?.getData('text/plain') ?? '';
        if (!target || !text || open) return;
        const [key, column] = (target.dataset['cell'] ?? '').split('|') as [string, ColumnKey];
        if (!columnKeys.includes(column)) return;
        e.preventDefault();
        const pasted = pasteRows(parseTsv(text), column, names);
        let i = rows.findIndex((r) => r.key === key);
        let count = 0;
        for (const { draft, errors } of pasted) {
            const target = rows[i]?.key ?? addRow();
            i += 1;
            count += 1;
            if (!editable(rowOf(target)?.state)) continue;
            const e = edit(target);
            const kept = draft;
            void start(target).then(async (ok) => {
                if (!ok) return;
                const base = e.base ?? blank;
                for (const [c, v] of Object.entries(kept)) {
                    e.draft = same(v, base[c as ColumnKey]) ? omit(e.draft, c) : { ...e.draft, [c]: v };
                }
                e.errors = { ...e.errors, ...errors };
                await save(target);
            });
        }
        announce = t('table.pasted', { count });
    }
</script>

<header class="head">
    <h1>{t('table.title')}</h1>
    <a href="#/interfaces">{t('table.back')}</a>
</header>
<p class="lead">{t('table.lead')}</p>
<p class="keys">{t('table.keys')}</p>
<label class="retired"><input type="checkbox" bind:checked={retired} /> {t('table.retired')}</label>

<p aria-live="polite"><VisuallyHidden>{announce}</VisuallyHidden></p>

{#if failed}
    <p role="alert">{t(failed.kind === 'error' ? failed.code : 'error.generic')}</p>
{:else if !ready}
    <p>{t('app.loading')}</p>
{:else}
    <datalist id="interface-table-components">
        {#each names.components as c (c.id)}
            <option value={c.name}>{t(kindOf[c.kind])}</option>
        {/each}
    </datalist>
    <div class="grid" onpaste={paste}>
        <DataTable {columns} {rows} rowKey={(r: GridRow) => r.key} caption={t('table.title')} virtualizeAbove={400}>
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
                    {:else if r.row && editable(r.row.state)}
                        <!-- one widget per cell: opening the interface and retiring it are the row's menu (D-122, T-3) -->
                        <MenuButton
                            variant="ghost"
                            items={[
                                { id: 'open', label: t('table.openShort') },
                                { id: 'retire', label: t('table.retire') },
                            ]}
                            onselect={(id: string) => {
                                if (id === 'open') location.hash = `#/interfaces/${r.key}`;
                                else retiring = r.key;
                            }}
                        >
                            {e?.saved ? t('table.savedShort') : t('table.actions')}<VisuallyHidden>
                                : {titleOf(r.key)}
                            </VisuallyHidden>
                        </MenuButton>
                    {:else if r.row}
                        <a href="#/interfaces/{r.key}" aria-label={t('table.openRow', { name: titleOf(r.key) })}>
                            {t('table.retiredShort')}
                        </a>
                    {/if}
                {:else}
                    {@const column = c.key as ColumnKey}
                    {@const error =
                        (open?.key === r.key && open.column === column ? open.error : undefined) ?? e?.errors[column]}
                    {@const pending = e !== undefined && column in e.draft}
                    {@const fixed = !editable(r.row?.state)}
                    {#if open?.key === r.key && open.column === column}
                        {@const label = `${labelOf(column)}, ${titleOf(r.key)}`}
                        {#if kind(column) === 'choice'}
                            {@const options =
                                column === 'kind'
                                    ? names.kinds
                                    : column === 'frequency'
                                      ? names.frequencies
                                      : column === 'performedByRole'
                                        ? activeRoles
                                        : activeTeams}
                            <select
                                class="editor"
                                aria-label={label}
                                data-editor="{r.key}|{column}"
                                value={open.value ?? ''}
                                onchange={(ev) => {
                                    if (open)
                                        open.value = ev.currentTarget.value === '' ? null : ev.currentTarget.value;
                                }}
                                onkeydown={editorKeys}
                                onblur={() => {
                                    close(true);
                                }}
                            >
                                {#if column !== 'kind' && column !== 'owner'}<option value="">—</option>{/if}
                                {#each options as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
                            </select>
                        {:else if kind(column) === 'data'}
                            <fieldset class="editor data" data-editor="{r.key}|{column}">
                                <legend><VisuallyHidden>{label}</VisuallyHidden></legend>
                                {#each activeCategories as cat (cat.id)}
                                    <label>
                                        <input
                                            type="checkbox"
                                            onkeydown={editorKeys}
                                            onfocusout={(ev) => {
                                                const box = ev.currentTarget.closest('fieldset');
                                                if (!box?.contains(ev.relatedTarget as Node | null)) close(true);
                                            }}
                                            checked={(open.value as string[]).includes(cat.id)}
                                            onchange={(ev) => {
                                                if (!open) return;
                                                const now = open.value as string[];
                                                open.value = ev.currentTarget.checked
                                                    ? [...now, cat.id]
                                                    : now.filter((x) => x !== cat.id);
                                            }}
                                        />
                                        {cat.name}
                                    </label>
                                {/each}
                            </fieldset>
                        {:else}
                            <input
                                class="editor"
                                aria-label={label}
                                aria-invalid={error ? true : undefined}
                                aria-describedby={error ? `err-${r.key}-${column}` : undefined}
                                data-editor="{r.key}|{column}"
                                list={kind(column) === 'end' ? 'interface-table-components' : undefined}
                                value={open.text}
                                oninput={(ev) => {
                                    if (open) open = { ...open, text: ev.currentTarget.value, error: undefined };
                                }}
                                onkeydown={editorKeys}
                                onblur={() => {
                                    close(true);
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
                            data-cell="{r.key}|{column}"
                            aria-label="{labelOf(column)}, {titleOf(r.key)}: {textOf(r.key, column) || '—'}"
                            aria-describedby={error ? `err-${r.key}-${column}` : undefined}
                            onclick={() => {
                                openCell(r.key, column);
                            }}
                            onkeydown={(ev) => {
                                cellKeys(ev, r.key, column);
                            }}
                        >
                            {textOf(r.key, column) || '—'}
                        </button>
                    {/if}
                    {#if error}
                        <span class="error" id="err-{r.key}-{column}">{t(error)}</span>
                    {/if}
                    {#if column === 'name' && (e?.row !== undefined || (e && !r.row && missing(shown(r.key)).length > 0))}
                        <!-- what belongs to the row, under its name: always in view, however far the table scrolls -->
                        <span class="error row">
                            {#if e.row === undefined || e.row === 'table.fillIn'}
                                {t('table.fillIn', { cells: missing(shown(r.key)).map(labelOf).join(', ') })}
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
        title={t('table.retireTitle', { name: retiring ? titleOf(retiring) : '' })}
        onclose={() => (retiring = null)}
    >
        <p>{t('table.retireBody')}</p>
        {#snippet footer()}
            <Button variant="secondary" onclick={() => (retiring = null)}>{t('table.cancel')}</Button>
            <Button
                variant="danger"
                onclick={() => {
                    if (retiring) void retire(retiring);
                }}
            >
                {t('table.retireConfirm')}
            </Button>
        {/snippet}
    </Dialog>
    <div class="actions">
        <Button
            variant="secondary"
            onclick={() => {
                const key = addRow();
                void focusCell(key, 'name');
            }}
        >
            {t('table.add')}
        </Button>
        <span class="count">{t('table.count', { count: interfaces.value?.items.length ?? 0 })}</span>
    </div>
{/if}

<style>
    .head {
        display: flex;
        align-items: baseline;
        gap: var(--t-space-4);
    }
    .lead,
    .keys {
        max-width: 60rem;
        color: var(--t-color-fg-muted);
    }
    .keys {
        font-size: var(--t-text-sm);
    }
    .retired {
        display: inline-flex;
        gap: var(--t-space-2);
        align-items: center;
        margin-block-end: var(--t-space-3);
    }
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
    .editor.data {
        display: grid;
        gap: 2px;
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
