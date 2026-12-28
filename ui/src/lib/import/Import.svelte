<!--
  @component
  Import (D-146): choose the import workbook, see what is wrong with it or what it would add, then take it in. The browser
  reads and checks the file against the model's rules and what Atlas has; the file itself is not sent. Taking it in sends
  the model's own commands one by one as the signed-in editor, so guards, history and access are as for the forms.
-->
<script lang="ts">
    import { readAll } from '@clorat/tarol-client';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { getTarol } from '@clorat/tarol-svelte';
    import { onDestroy } from 'svelte';
    import { requests } from '../api';
    import { plan, type Lists, type Plan, type Step } from './plan';
    import { readRows, type Problem, type Rows } from './rows';
    import { newProgress, run, type Outcome, type Progress } from './run';
    import { topics } from './topics';
    import { limits, readWorkbook, WorkbookError } from './xlsx';

    interface Props {
        /** The person may change things (the server decides each command). */
        allowed: boolean;
    }
    const { allowed }: Props = $props();

    const t = getMessages();
    const { client } = getTarol();
    const shown = 200;

    let phase = $state<'choose' | 'reading' | 'checked' | 'running' | 'stopped' | 'done'>('choose');
    let failure = $state<string | null>(null);
    let interruption = $state<string | null>(null);
    let again = $state(false);
    let made = $state(0);
    let file = $state('');
    let stopping = false;
    let rows = $state.raw<Rows | null>(null);
    let lists: Lists = {};
    let checked = $state.raw<Plan | null>(null);
    let progress: Progress = newProgress();
    let refused = $state.raw<{ step: Step; outcome: Outcome }[]>([]);

    // the rows that send something: new ones, and with `again` those that finish an earlier import
    const sending = $derived(new Set(checked?.steps.map((s) => `${s.row.sheet}!${s.row.row}`)).size);
    const perSheet = $derived(
        (rows?.sheets ?? [])
            .map(({ name }) => ({
                name,
                fresh: (rows?.rows ?? []).filter((r) => r.sheet === name && !checked?.there.includes(r)).length,
                there: (checked?.there ?? []).filter((r) => r.sheet === name).length,
                problems: (checked?.problems ?? []).filter((p) => p.sheet === name).length,
            }))
            .filter((s) => s.fresh + s.there + s.problems > 0),
    );

    /** What Atlas has of everything the workbook can hold: every list whole, a failed one ends the check. */
    async function readLists(): Promise<Lists> {
        const all = requests as unknown as Record<string, () => { path: string }>;
        const names = topics.flatMap((topic) => topic.list ?? []);
        const read = await Promise.all(
            names.map(async (name) => {
                const request = all[name];
                if (!request) throw new Error(`no list ${name}`);
                const r = await readAll<Readonly<Record<string, unknown>>>(client, request().path, { max: 100_000 });
                if (!r.ok) throw new Refusal(r.violation.kind === 'error' ? r.violation.code : 'error.generic');
                return [name, r.value.items] as const;
            }),
        );
        const views = await Promise.all(
            topics
                .flatMap((topic) => topic.view ?? [])
                .map(async (name) => {
                    const request = all[name];
                    if (!request) throw new Error(`no view ${name}`);
                    const r = await client.read<Readonly<Record<string, unknown>>>(request().path);
                    if (!r.ok) throw new Refusal(r.violation.kind === 'error' ? r.violation.code : 'error.generic');
                    return [name, [r.value]] as const;
                }),
        );
        return Object.fromEntries([...read, ...views]);
    }
    class Refusal extends Error {}

    async function choose(event: Event & { currentTarget: HTMLInputElement }): Promise<void> {
        const input = event.currentTarget;
        const chosen = input.files?.[0];
        if (!chosen) return;
        file = chosen.name;
        phase = 'reading';
        failure = interruption = null;
        rows = checked = null;
        refused = [];
        again = false;
        made = 0;
        progress = newProgress();
        try {
            if (chosen.size > limits.file) throw new WorkbookError('import.file.tooLarge');
            const read = readRows(await readWorkbook(new Uint8Array(await chosen.arrayBuffer())));
            if (read.sheets.length === 0) throw new Refusal('import.file.noSheets');
            if (read.rows.length === 0 && read.problems.length === 0) throw new Refusal('import.file.empty');
            lists = await readLists();
            rows = read;
            checked = plan(read, lists);
            phase = 'checked';
        } catch (e) {
            phase = 'choose';
            failure = e instanceof WorkbookError ? e.code : e instanceof Refusal ? e.message : 'import.file.damaged';
            if (!(e instanceof WorkbookError || e instanceof Refusal || e instanceof DOMException)) throw e;
        } finally {
            // the same file, corrected, can be chosen again
            input.value = '';
        }
    }

    function check(): void {
        if (rows) checked = plan(rows, lists, { again });
    }

    async function start(): Promise<void> {
        const steps = checked?.steps ?? [];
        phase = 'running';
        interruption = null;
        stopping = false;
        const code = await run(
            steps,
            progress,
            (request, options) => client.change(request, options),
            () => {
                made = count();
                return !stopping;
            },
        );
        made = count();
        refused = steps.flatMap((step) => {
            const outcome = progress.outcomes.get(step.key);
            return outcome && outcome.kind !== 'done' ? [{ step, outcome }] : [];
        });
        interruption = code ?? null;
        phase = progress.outcomes.size < steps.length ? 'stopped' : 'done';
    }
    const count = (): number => [...progress.outcomes.values()].filter((o) => o.kind === 'done').length;

    function retry(): void {
        // as new intents: a key belongs to the answer it got
        const keys = new Map(refused.map(({ step }) => [step.key, crypto.randomUUID()]));
        for (const old of keys.keys()) progress.outcomes.delete(old);
        if (checked)
            checked = { ...checked, steps: checked.steps.map((s) => ({ ...s, key: keys.get(s.key) ?? s.key })) };
        void start();
    }

    // leaving the page ends the import; the browser asks before the tab is closed
    onDestroy(() => (stopping = true));
    function leaving(event: BeforeUnloadEvent): void {
        if (phase === 'running') event.preventDefault();
    }

    const reason = (step: Step, outcome: Outcome): Problem => {
        const at = { sheet: step.row.sheet, row: step.row.row };
        if (outcome.kind === 'blocked') {
            const cut = outcome.by.lastIndexOf('!');
            const params = { sheet: outcome.by.slice(0, cut), row: outcome.by.slice(cut + 1) };
            return { ...at, code: 'import.blocked', params };
        }
        if (outcome.kind === 'done') return { ...at, code: '' };
        const field = outcome.field?.replace(/[.[].*$/, '');
        const column = field
            ? (step.row.headers.get(`${step.command}.${field}`) ??
              step.row.headers.get(`${step.row.topic.create}.${field}`))
            : undefined;
        return { ...at, ...(column ? { column } : {}), code: outcome.code };
    };
</script>

<svelte:window onbeforeunload={leaving} />

{#snippet table(caption: string, problems: readonly Problem[])}
    {#if problems.length > shown}<p>{t('import.shown', { shown, count: problems.length })}</p>{/if}
    <table>
        <caption class="hidden">{caption}</caption>
        <thead>
            <tr>
                <th scope="col">{t('import.column.sheet')}</th>
                <th scope="col" class="number">{t('import.column.row')}</th>
                <th scope="col">{t('import.column.column')}</th>
                <th scope="col">{t('import.column.problem')}</th>
            </tr>
        </thead>
        <tbody>
            {#each problems.slice(0, shown) as p, i (i)}
                <tr>
                    <td>{p.sheet}</td>
                    <td class="number">{p.row ?? ''}</td>
                    <td>{p.column ?? ''}</td>
                    <td>{t(p.code, p.params)}</td>
                </tr>
            {/each}
        </tbody>
    </table>
{/snippet}

<article class="import">
    <h1>{t('screen.ImportScreen')}</h1>
    {#if !allowed}
        <p>{t('import.viewer')}</p>
    {:else}
        <p class="lead">{t('import.lead')}</p>
        <p><a href="./atlas-import.xlsx" download>{t('import.template')}</a></p>
        <label class="file">
            {t('import.choose')}
            <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={phase === 'reading' || phase === 'running'}
                onchange={choose}
            />
        </label>

        {#if failure}<p role="alert">{t(failure)}</p>{/if}
        {#if phase === 'reading'}<p role="status">{t('import.reading')}</p>{/if}

        {#if rows && checked}
            {#if phase === 'checked'}
                <p role="status">
                    {t('import.summary', {
                        file,
                        rows: rows.rows.length,
                        fresh: rows.rows.length - checked.there.length,
                        there: checked.there.length,
                    })}
                    {#if checked.there.length > 0 && !again}{t('import.there')}{/if}
                </p>
                {#if rows.ignored.length > 0}<p>{t('import.ignored', { sheets: rows.ignored.join(', ') })}</p>{/if}
                {#if checked.there.length > 0}
                    <label class="again">
                        <input type="checkbox" bind:checked={again} onchange={check} />
                        {t('import.again')}
                    </label>
                    {#if again}<p class="hint">{t('import.again.hint')}</p>{/if}
                {/if}
                {#if checked.problems.length > 0}
                    <h2>{t('import.problems', { count: checked.problems.length })}</h2>
                    <p>{t('import.problems.lead')}</p>
                    {@render table(t('import.problems', { count: checked.problems.length }), checked.problems)}
                {:else if checked.steps.length === 0}
                    <p>{t('import.nothing')}</p>
                {:else}
                    <p>{t('import.ready', { steps: checked.steps.length })}</p>
                    <Button onclick={() => void start()}>{t('import.start', { rows: sending })}</Button>
                {/if}
                {#if checked.remarks.length > 0}
                    <h2>{t('import.remarks', { count: checked.remarks.length })}</h2>
                    <p>{t('import.remarks.lead')}</p>
                    {@render table(t('import.remarks', { count: checked.remarks.length }), checked.remarks)}
                {/if}
                <h2>{t('import.sheets')}</h2>
                <table>
                    <caption class="hidden">{t('import.sheets')}</caption>
                    <thead>
                        <tr>
                            <th scope="col">{t('import.column.sheet')}</th>
                            <th scope="col" class="number">{t('import.column.fresh')}</th>
                            <th scope="col" class="number">{t('import.column.there')}</th>
                            <th scope="col" class="number">{t('import.column.problems')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each perSheet as s (s.name)}
                            <tr>
                                <td>{s.name}</td>
                                <td class="number">{s.fresh || '–'}</td>
                                <td class="number">{s.there || '–'}</td>
                                <td class="number">{s.problems || '–'}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {:else}
                {@const steps = checked.steps.length}
                <progress max={steps} value={made} aria-label={t('screen.ImportScreen')}></progress>
                {#if phase === 'running'}
                    <p>{t('import.running', { done: made, steps })}</p>
                    <Button variant="ghost" onclick={() => (stopping = true)}>{t('import.stop')}</Button>
                {:else if phase === 'stopped'}
                    {#if interruption}<p role="alert">
                            {t('import.interrupted', { reason: t(interruption) })}
                        </p>{/if}
                    <p role="status">{t('import.stopped', { done: made, steps })}</p>
                    <Button onclick={() => void start()}>{t('import.goOn')}</Button>
                {:else}
                    <p role="status">{t('import.done', { done: made, steps })}</p>
                {/if}
                {#if phase !== 'running' && refused.length > 0}
                    <h2>{t('import.refused', { count: refused.length })}</h2>
                    <p>{t('import.refused.lead')}</p>
                    {@render table(
                        t('import.refused', { count: refused.length }),
                        refused.map((r) => reason(r.step, r.outcome)),
                    )}
                    {#if phase === 'done'}<Button onclick={retry}>{t('import.retry')}</Button>{/if}
                {/if}
            {/if}
        {/if}
    {/if}
</article>

<style>
    .import {
        max-width: 72rem;
    }
    .lead,
    .hint {
        max-width: 60rem;
        color: var(--t-color-fg-muted);
    }
    .file {
        display: grid;
        gap: var(--t-space-1);
        justify-items: start;
        margin-block: var(--t-space-3);
        font-weight: var(--t-weight-medium);
    }
    .again {
        display: flex;
        gap: var(--t-space-2);
        align-items: center;
        margin-block: var(--t-space-3);
    }
    progress {
        width: 100%;
        max-width: 40rem;
    }
    table {
        border-collapse: collapse;
        width: 100%;
        margin-block: var(--t-space-3);
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    .number {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }
    .hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }
</style>
