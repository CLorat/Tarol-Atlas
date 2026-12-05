<!--
@component Editing the selected item in an edit session (ADR-003 §4): the properties as written (not the inherited
values), each saved when it is left; the value it started from goes with the edit, so a field someone else changed
meanwhile is refused and shown instead of being overwritten. Delete, and add what fits inside the item.
-->
<script lang="ts">
    import type { Analysis } from '../model/types';
    import { track } from './track';
    import {
        edit,
        readItem,
        type Draft,
        type EditConflict,
        type EditableField,
        type EditOp,
        type ItemDetails,
    } from '../drafts';

    interface Props {
        draft: Draft;
        /** The item: a path, or the file and line it is declared at (connections). */
        target: { path: string } | { file: string; line: number };
        /** The model as written, for the choices of reference fields. */
        base: Analysis;
        readOnly: boolean;
        /** After an applied edit: the session as it is now. */
        onedited: (draft: Draft) => void;
        /** After the item was deleted. */
        ondeleted: () => void;
        /** Show the declaration in the code editor. */
        onsource?: (file: string, line: number) => void;
    }
    let { draft, target, base, readOnly, onedited, ondeleted, onsource }: Props = $props();

    let item = $state.raw<ItemDetails | null>(null);
    let failure = $state<string | null>(null);
    /** Text being typed, by property (kept while the session reloads under it). */
    let typing = $state<Record<string, string>>({});
    /** Fields refused because someone changed them: what they hold now. */
    let changed = $state<Record<string, string>>({});
    let busy = $state(false);
    let adding = $state<'element' | 'interface' | 'connection' | 'zone' | null>(null);
    let addId = $state('');
    let addName = $state('');
    let addKind = $state('service');
    let addTo = $state('');
    let addPort = $state('');

    const key = $derived('path' in target ? target.path : `${target.file}:${String(target.line)}`);

    async function load(): Promise<void> {
        const answer = await readItem(draft.id, target);
        if (answer.ok) {
            item = answer.value;
            failure = null;
        } else {
            item = null;
            failure = answer.status === 404 ? null : (answer.problem.detail ?? 'The item cannot be read.');
        }
    }

    // reload when the item or the session's revision changes (someone's edit, or one's own)
    $effect(() => {
        track(key, draft.revision);
        void load();
    });
    $effect(() => {
        track(key);
        typing = {};
        changed = {};
        adding = null;
    });

    const valueText = (v: string[] | undefined): string => (v ?? []).join(', ');
    const shown = (f: EditableField): string => typing[f.property] ?? valueText(item?.values[f.property]);
    const label = (p: string): string => p.replace('.', ' ');

    const choices = $derived.by(() => {
        const l = base.landscape;
        const by: Record<string, string[]> = {
            zone: l.zones.map((z) => z.id),
            element: l.elements.map((e) => e.id),
            system: l.systems.map((s) => s.id),
            aspect: l.aspects.map((a) => a.id),
            profile: l.profiles.map((p) => p.id),
            role: l.roles.map((r) => r.id),
            interface: l.elements.flatMap((e) => e.interfaces.map((i) => `${e.id}:${i.id}`)),
        };
        return by;
    });
    const options = (f: EditableField): string[] =>
        f.values.length > 0 ? f.values : f.references.flatMap((r) => choices[r] ?? []).sort();

    function parse(f: EditableField, text: string): string[] | null {
        const t = text.trim();
        if (t === '') return null;
        if (f.kind === 'list') {
            const parts = t
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);
            return parts.length ? parts : null;
        }
        return [t];
    }

    function same(a: string[] | null | undefined, b: string[] | null | undefined): boolean {
        if (!a || !b) return !a === !b;
        return a.length === b.length && a.every((x, i) => x === b[i]);
    }

    async function apply(operations: EditOp[]): Promise<boolean> {
        busy = true;
        const answer = await edit(draft.id, operations);
        busy = false;
        if (answer.ok) {
            failure = null;
            onedited(answer.value.draft);
            return true;
        }
        if (answer.status === 409) {
            const c = answer.body as EditConflict;
            const op = operations[0];
            if (op?.op === 'set')
                changed = { ...changed, [op.property]: c.current ? c.current.join(', ') : '(not set)' };
            failure = null;
            await load();
            return false;
        }
        failure = answer.problem.detail ?? answer.problem.title ?? `The edit failed (${String(answer.status)}).`;
        return false;
    }

    /** Saves one field with the value it started from. */
    async function commit(f: EditableField, value: string[] | null): Promise<void> {
        if (!item || readOnly) return;
        const before = item.values[f.property];
        const rest = Object.fromEntries(Object.entries(typing).filter(([k]) => k !== f.property));
        if (same(value, before)) {
            typing = rest;
            return;
        }
        const ok = await apply([
            {
                op: 'set',
                item: item.path,
                property: f.property,
                value,
                ...(before ? { expected: before } : { expectAbsent: true }),
            },
        ]);
        typing = rest;
        if (ok) changed = Object.fromEntries(Object.entries(changed).filter(([k]) => k !== f.property));
    }

    async function remove(): Promise<void> {
        if (!item || !confirm(`Delete ${item.kind} ${item.path} with everything inside it?`)) return;
        if (await apply([{ op: 'remove', item: item.path }])) ondeleted();
    }

    /** What can be added to the item. */
    const addable = $derived<('element' | 'interface' | 'connection' | 'zone')[]>(
        item?.kind === 'element'
            ? ['element', 'interface', 'connection']
            : item?.kind === 'zone'
              ? ['element', 'zone']
              : [],
    );
    const ID = /^[a-z0-9][a-z0-9._-]*$/;
    const addValid = $derived(
        adding === 'connection'
            ? addTo.trim().length > 0
            : ID.test(addId) && (adding !== 'interface' || /^\d+(-\d+)?$/.test(addPort)),
    );

    async function add(): Promise<void> {
        if (!item || !adding || !addValid) return;
        const props: Record<string, string[]> = {};
        let op: EditOp;
        if (adding === 'connection') {
            props['to'] = [addTo.trim()];
            props['type'] = ['sync'];
            op = { op: 'add', kind: 'connection', parent: item.path, properties: props };
        } else {
            props['id'] = [addId];
            if (addName.trim()) props['name'] = [addName.trim()];
            if (adding === 'interface') props['port'] = [addPort];
            if (adding === 'element') props['kind'] = [addKind];
            // an element in a zone is a top-level element with `zone`; the server picks the file where its zone's are
            if (adding === 'element' && item.kind === 'zone') {
                props['zone'] = [item.path.slice('zone:'.length)];
                op = { op: 'add', kind: 'element', properties: props };
            } else {
                op = { op: 'add', kind: adding, parent: item.path, properties: props };
            }
        }
        if (await apply([op])) {
            adding = null;
            addId = addName = addTo = addPort = '';
        }
    }

    const kinds = $derived(item?.fields.find((f) => f.property === 'kind' && item?.kind === 'element')?.values ?? []);
    const set = $derived.by(() => {
        const values = item?.values ?? {};
        return (item?.fields ?? []).filter((f) => values[f.property] !== undefined || typing[f.property] !== undefined);
    });
    const unset = $derived(item ? item.fields.filter((f) => !set.includes(f)) : []);
</script>

{#snippet field(f: EditableField)}
    {@const id = `edit-${f.property.replace('.', '-')}`}
    <div class="edit-row">
        <label for={id}>{label(f.property)}</label>
        {#if f.kind === 'flag'}
            <select
                {id}
                disabled={readOnly || busy}
                value={valueText(item?.values[f.property]) || ''}
                onchange={(e) => {
                    const v = e.currentTarget.value;
                    void commit(f, v ? [v] : null);
                }}
            >
                <option value="">unknown</option>
                <option value="true">yes</option>
                <option value="false">no</option>
            </select>
        {:else if f.kind === 'text' && f.values.length > 0}
            <select
                {id}
                disabled={readOnly || busy}
                value={valueText(item?.values[f.property])}
                onchange={(e) => {
                    const v = e.currentTarget.value;
                    void commit(f, v ? [v] : null);
                }}
            >
                <option value="">(not set)</option>
                {#each f.values as v (v)}<option value={v}>{v}</option>{/each}
            </select>
        {:else}
            {@const list = options(f)}
            <input
                {id}
                readonly={readOnly}
                disabled={busy}
                value={shown(f)}
                list={list.length ? `${id}-list` : undefined}
                placeholder={f.kind === 'list' ? 'a, b, c' : ''}
                oninput={(e) => {
                    typing = { ...typing, [f.property]: e.currentTarget.value };
                }}
                onchange={(e) => {
                    void commit(f, parse(f, e.currentTarget.value));
                }}
                onkeydown={(e) => {
                    if (e.key === 'Escape') {
                        typing = Object.fromEntries(Object.entries(typing).filter(([k]) => k !== f.property));
                        e.currentTarget.blur();
                        e.stopPropagation();
                    }
                }}
            />
            {#if list.length}<datalist id="{id}-list">
                    {#each list as o (o)}<option value={o}></option>{/each}
                </datalist>{/if}
        {/if}
        {#if changed[f.property] !== undefined}
            <div class="edit-changed small" role="status">
                Someone changed this meanwhile; it is now <b>{changed[f.property]}</b>. Your value was not saved.
            </div>
        {/if}
    </div>
{/snippet}

<section class="edit-form" aria-label="Edit">
    <h3>
        {readOnly ? 'As written' : 'Edit'}
        {#if item}
            {@const at = item}
            <button class="link small" onclick={() => onsource?.(at.file, at.line)} title="Open in the code editor">
                {at.file}:{at.line}
            </button>
        {/if}
    </h3>
    {#if failure}<p class="danger-text small" role="alert">{failure}</p>{/if}
    {#if !item && !failure}
        <p class="muted small">Not an item of the landscape files (generated by an aspect or a derived view).</p>
    {:else if item}
        {#each set as f (f.property)}{@render field(f)}{/each}
        {#if unset.length > 0 && !readOnly}
            <details>
                <summary class="small">More properties ({unset.length})</summary>
                {#each unset as f (f.property)}{@render field(f)}{/each}
            </details>
        {/if}
        {#if !readOnly}
            <div class="edit-actions">
                {#each addable as a (a)}
                    <button
                        class="small"
                        class:active={adding === a}
                        onclick={() => {
                            adding = adding === a ? null : a;
                        }}
                    >
                        ＋ {a}
                    </button>
                {/each}
                <button class="small danger-text" onclick={() => void remove()} disabled={busy}>Delete</button>
            </div>
            {#if adding}
                <form
                    class="edit-add"
                    onsubmit={(e) => {
                        e.preventDefault();
                        void add();
                    }}
                >
                    {#if adding === 'connection'}
                        <label>
                            To (element or element:interface)
                            <input bind:value={addTo} list="edit-add-to" required />
                        </label>
                        <datalist id="edit-add-to">
                            {#each [...(choices['element'] ?? []), ...(choices['interface'] ?? [])] as o (o)}<option
                                    value={o}
                                ></option>{/each}
                        </datalist>
                    {:else}
                        <label>Id <input bind:value={addId} pattern="[a-z0-9][a-z0-9._\-]*" required /></label>
                        {#if adding !== 'interface'}<label>Name <input bind:value={addName} /></label>{/if}
                        {#if adding === 'interface'}<label>
                                Port <input bind:value={addPort} inputmode="numeric" required />
                            </label>{/if}
                        {#if adding === 'element' && kinds.length}
                            <label>
                                Kind
                                <select bind:value={addKind}>
                                    {#each kinds as k (k)}<option value={k}>{k}</option>{/each}
                                </select>
                            </label>
                        {/if}
                    {/if}
                    <button class="primary small" disabled={!addValid || busy}>Add {adding}</button>
                </form>
            {/if}
        {/if}
    {/if}
</section>

<style>
    .edit-form {
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 6px 10px 10px;
        margin: 0 0 12px;
        background: #f8fafc;
    }
    .edit-form h3 {
        display: flex;
        gap: 8px;
        align-items: baseline;
    }
    .edit-row {
        display: grid;
        grid-template-columns: 100px 1fr;
        gap: 2px 8px;
        align-items: center;
        margin: 4px 0;
    }
    .edit-row label {
        font-size: 12px;
        color: var(--muted);
    }
    .edit-row input,
    .edit-row select,
    .edit-add input,
    .edit-add select {
        font: inherit;
        padding: 3px 6px;
        border: 1px solid var(--line);
        border-radius: 5px;
        background: #fff;
        min-width: 0;
    }
    .edit-changed {
        grid-column: 2;
        color: #b45309;
    }
    .edit-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
    }
    .edit-actions button {
        border: 1px solid var(--line);
        background: #fff;
        border-radius: 6px;
        padding: 3px 8px;
    }
    .edit-actions button.active {
        background: #dbeafe;
    }
    .edit-add {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 8px;
    }
    .edit-add label {
        display: flex;
        flex-direction: column;
        font-size: 12px;
        color: var(--muted);
    }
    details summary {
        cursor: pointer;
        margin: 6px 0;
        color: var(--muted);
    }
</style>
