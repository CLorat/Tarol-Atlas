<!--
@component Save / PR (ADR-003 §3): the rollback notes and, if the editors see more risk than the analysis, a raised
change risk (never a lower one); a preview of the pull request as the host will get it; then open or update it.
-->
<script lang="ts">
    import { untrack } from 'svelte';
    import { previewPullRequest, submitPullRequest, type Draft, type PullRequestPreview, type Risk } from '../drafts';
    import RiskPill from '../view/RiskPill.svelte';
    import Markdown from './Markdown.svelte';

    interface Props {
        draft: Draft;
        onsubmitted: (draft: Draft) => void;
        onclose: () => void;
    }
    let { draft, onsubmitted, onclose }: Props = $props();

    const LEVELS: Risk[] = ['low', 'medium', 'high', 'critical'];
    let dialog = $state<HTMLDialogElement>();
    // the dialog is made for one Save / PR: it starts from what was given last time
    let rollback = $state(untrack(() => draft.rollback ?? ''));
    let raised = $state<Risk | ''>(untrack(() => draft.raisedRisk ?? ''));
    /** The analysis's risk: the floor of what can be chosen. */
    let computed = $state<Risk | null>(null);
    let preview = $state.raw<PullRequestPreview | null>(null);
    let failure = $state<string | null>(null);
    let busy = $state(false);

    async function refresh(): Promise<void> {
        busy = true;
        const answer = await previewPullRequest(draft.id, rollback.trim() || null, raised || null);
        busy = false;
        if (!answer.ok) {
            failure = answer.problem.detail ?? 'The preview failed.';
            return;
        }
        failure = null;
        preview = answer.value;
        if (computed === null) {
            const floor = await previewPullRequest(draft.id, null, null);
            computed = floor.ok ? floor.value.risk : answer.value.risk;
        }
    }

    async function submit(): Promise<void> {
        busy = true;
        const answer = await submitPullRequest(draft.id, rollback.trim() || null, raised || null);
        busy = false;
        if (!answer.ok) {
            failure = answer.problem.detail ?? 'The pull request could not be opened.';
            return;
        }
        onsubmitted(answer.value);
        dialog?.close();
    }

    $effect(() => {
        dialog?.showModal();
        void refresh();
    });
</script>

<dialog bind:this={dialog} class="help-dialog submit-dialog" aria-label="Save / PR" {onclose}>
    <h3>{draft.pullRequest ? 'Update the pull request' : 'Save / PR'}: {draft.title}</h3>
    <p class="small muted">Why: {draft.reason}</p>
    <label class="field">
        How to roll back (besides reverting the merge)
        <textarea bind:value={rollback} rows="3" placeholder="Close the firewall change CHG-1235 again"></textarea>
    </label>
    <label class="field">
        Change risk
        <select bind:value={raised}>
            <option value="">as analysed{computed ? ` (${computed})` : ''}</option>
            {#each LEVELS.filter((l) => computed && LEVELS.indexOf(l) > LEVELS.indexOf(computed)) as l (l)}
                <option value={l}>raise to {l}</option>
            {/each}
        </select>
    </label>
    <div class="dialog-actions">
        <button type="button" onclick={() => void refresh()} disabled={busy}>Update the preview</button>
    </div>
    {#if failure}<p class="danger-text small" role="alert">{failure}</p>{/if}
    {#if preview}
        <div class="preview" aria-label="Preview of the pull request">
            <div><b>{preview.title}</b> <RiskPill level={preview.risk} /></div>
            <div class="small muted">{preview.host} · labels {preview.labels.join(', ')}</div>
            <Markdown text={preview.description} />
        </div>
    {/if}
    <div class="dialog-actions">
        <button type="button" onclick={() => dialog?.close()}>Cancel</button>
        <button class="primary" onclick={() => void submit()} disabled={busy || !preview}>
            {draft.pullRequest ? 'Update the pull request' : 'Open the pull request'}
        </button>
    </div>
</dialog>

<style>
    .submit-dialog {
        max-width: 720px;
        width: 92vw;
    }
    .preview {
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 8px 12px;
        max-height: 45vh;
        overflow: auto;
        margin: 8px 0;
    }
</style>
