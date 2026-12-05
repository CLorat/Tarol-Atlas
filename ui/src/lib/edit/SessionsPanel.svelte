<!--
@component The edit sessions (ADR-003 §2), a panel of the left rail: the open sessions to join (viewers read-only), and
for editors a new session, opened with its title and the reason of the change (that creates the branch).
-->
<script lang="ts">
    import { track } from './track';
    import { draftPresence, listDrafts, openDraft, type Draft } from '../drafts';

    interface Props {
        canEdit: boolean;
        /** The session shown now, or null (main). */
        current: Draft | null;
        onjoin: (draft: Draft) => void;
        onclose: () => void;
    }
    let { canEdit, current, onjoin, onclose }: Props = $props();

    let drafts = $state.raw<Draft[] | null>(null);
    let failure = $state<string | null>(null);
    let dialog = $state<HTMLDialogElement>();
    let title = $state('');
    let reason = $state('');
    let busy = $state(false);

    async function refresh(): Promise<void> {
        const answer = await listDrafts();
        drafts = answer.ok ? answer.value.filter((d) => d.status === 'open' || d.status === 'submitted') : [];
        failure = answer.ok ? null : (answer.problem.detail ?? 'The sessions cannot be listed.');
    }

    // listed when the panel opens, and again when another session is shown or the shown one has a new change
    const currentId = $derived(current?.id ?? null);
    const currentChanges = $derived(current?.changes ?? 0);
    $effect(() => {
        track(currentId, currentChanges);
        void refresh();
    });

    // who is in each listed session, live (watching does not count as being in it)
    let inIt = $state<Record<string, number>>({});
    $effect(() => {
        const closes = (drafts ?? []).map((d) =>
            draftPresence(d.id, (users) => {
                inIt[d.id] = users.length;
            }),
        );
        return () => {
            for (const close of closes) close();
        };
    });

    async function create(): Promise<void> {
        busy = true;
        const answer = await openDraft(title.trim(), reason.trim());
        busy = false;
        if (!answer.ok) {
            failure = answer.problem.detail ?? 'The session cannot be opened.';
            return;
        }
        dialog?.close();
        title = reason = '';
        failure = null;
        onjoin(answer.value);
    }
</script>

<section class="panel aspects sessions-panel" aria-label="Edit sessions">
    <div class="panel-head">
        <h4>Edit sessions</h4>
        <button class="close" onclick={onclose} aria-label="Close the edit sessions">✕</button>
    </div>
    {#if canEdit}
        <button
            class="primary small new-session"
            onclick={() => {
                failure = null;
                dialog?.showModal();
            }}
        >
            New edit session…
        </button>
    {:else}
        <p class="small muted">You can look at the sessions; editing needs the editor role.</p>
    {/if}
    {#if failure}<p class="danger-text small" role="alert">{failure}</p>{/if}
    {#if drafts === null}
        <p class="muted small">Loading…</p>
    {:else if drafts.length === 0}
        <p class="muted small">No open sessions.</p>
    {:else}
        <ul class="session-list">
            {#each drafts as d (d.id)}
                <li>
                    <button
                        class:current={current?.id === d.id}
                        aria-current={current?.id === d.id ? 'true' : undefined}
                        onclick={() => {
                            onjoin(d);
                        }}
                        title={d.reason}
                    >
                        <b>{d.title}</b>
                        <span class="muted small">
                            {d.createdBy.name} · {d.changes} change{d.changes === 1 ? '' : 's'}{d.pullRequest
                                ? ` · PR ${d.pullRequest.status}`
                                : ''}{inIt[d.id] ? ` · ${String(inIt[d.id])} in it` : ''}
                        </span>
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
</section>

<dialog bind:this={dialog} class="help-dialog" aria-label="New edit session">
    <form
        method="dialog"
        onsubmit={(e) => {
            e.preventDefault();
            void create();
        }}
    >
        <h3>New edit session</h3>
        <p class="small muted">
            The session is a branch of the landscape. Every change is saved and committed at once; Save / PR opens the
            pull request.
        </p>
        <label class="field">
            Title
            <input bind:value={title} maxlength="120" required placeholder="Move the shop to the new cluster" />
        </label>
        <label class="field">
            Why the change (ticket numbers are linked)
            <textarea bind:value={reason} rows="4" required placeholder="CHG-1234: the old cluster is end of life"
            ></textarea>
        </label>
        {#if failure}<p class="danger-text small" role="alert">{failure}</p>{/if}
        <div class="dialog-actions">
            <button type="button" onclick={() => dialog?.close()}>Cancel</button>
            <button class="primary" disabled={busy || !title.trim() || !reason.trim()}>Open the session</button>
        </div>
    </form>
</dialog>

<style>
    .new-session {
        margin: 6px 0;
    }
    .session-list {
        list-style: none;
        margin: 6px 0 0;
        padding: 0;
    }
    .session-list button {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        width: 100%;
        text-align: left;
        border: 0;
        background: transparent;
        padding: 4px 6px;
        border-radius: 6px;
    }
    .session-list button:hover {
        background: var(--bg);
    }
    .session-list button.current {
        background: #fef3c7;
    }
</style>
