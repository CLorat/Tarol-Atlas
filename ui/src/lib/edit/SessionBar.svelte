<!--
@component The bar of an open edit session (ADR-003 §2): title and reason, changes, who is in it, the pull request's
status (read-only, with its link), and the actions: code, impact, Save / PR, discard, leave.
-->
<script lang="ts">
    import type { Draft, PresentUser } from '../drafts';
    import RiskPill from '../view/RiskPill.svelte';

    interface Props {
        draft: Draft;
        /** Who is in the session (the hub's presence). */
        present: PresentUser[];
        readOnly: boolean;
        /** Where Save / PR opens the pull request (`none`: nowhere). */
        host: string;
        /** Space kept free on the left (the rail and its panels) and on the right (the sidebar). */
        left?: number;
        right?: number;
        codeOpen: boolean;
        impactOpen: boolean;
        oncode: () => void;
        onimpact: () => void;
        onsubmit: () => void;
        ondiscard: () => void;
        onleave: () => void;
    }
    let {
        draft,
        present,
        readOnly,
        host,
        left = 54,
        right = 0,
        codeOpen,
        impactOpen,
        oncode,
        onimpact,
        onsubmit,
        ondiscard,
        onleave,
    }: Props = $props();

    const pr = $derived(draft.pullRequest);
    const closed = $derived(draft.status === 'merged' || draft.status === 'discarded');
    const nameOf = (u: PresentUser): string => u.name ?? u.id;
    const initials = (name: string): string =>
        name
            .split(/\s+/)
            .map((w) => w[0] ?? '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
    const PR_TEXT: Record<string, string> = {
        open: 'open',
        approved: 'approved',
        'changes-requested': 'changes requested',
        merged: 'merged',
        abandoned: 'abandoned',
    };
</script>

<div class="session-bar" role="region" aria-label="Edit session" style:left="{left}px" style:right="{right}px">
    <span class="session-title" title={draft.reason}>
        ✎ <b>{draft.title}</b>
        <span class="muted small">
            {draft.changes} change{draft.changes === 1 ? '' : 's'} · {draft.branch}{readOnly && !closed
                ? ' · read-only'
                : ''}
        </span>
    </span>
    <span class="present" aria-label="In the session: {present.map(nameOf).join(', ') || 'nobody else'}">
        {#each present as u (u.id)}
            <span class="avatar" title={nameOf(u)}>{initials(nameOf(u))}</span>
        {/each}
    </span>
    {#if draft.conflicts.length > 0}
        <span class="danger-text small" title={draft.conflicts.join(', ')}>
            ⚠ {draft.conflicts.length} file{draft.conflicts.length === 1 ? '' : 's'} conflict with main
        </span>
    {/if}
    {#if pr}
        <span class="small pr-status">
            {#if pr.url}<a href={pr.url} target="_blank" rel="noopener noreferrer">Pull request {pr.id}</a>{:else}Pull
                request {pr.id}{/if}: <b>{PR_TEXT[pr.status] ?? pr.status}</b>
            {#if pr.risk}<RiskPill level={pr.risk} />{/if}
        </span>
    {/if}
    {#if draft.status === 'merged'}<span class="ok-text small">merged – the session is closed</span>{/if}
    <span class="session-actions">
        <button class:active={codeOpen} aria-pressed={codeOpen} onclick={oncode} title="The session's files">
            Code
        </button>
        <button class:active={impactOpen} aria-pressed={impactOpen} onclick={onimpact} title="What the change does">
            Impact
        </button>
        {#if !readOnly && !closed}
            <button
                class="primary"
                onclick={onsubmit}
                disabled={draft.changes === 0 || host === 'none'}
                title={host === 'none'
                    ? 'No pull request host is configured'
                    : pr
                      ? 'Update the pull request (rollback, risk)'
                      : 'Open a pull request with the impact, the rollback and the reason'}
            >
                {pr ? 'Pull request…' : 'Save / PR…'}
            </button>
            <button class="danger-text" onclick={ondiscard} title="Delete the branch and close the session">
                Discard
            </button>
        {/if}
        <button onclick={onleave} title="Back to main (the session stays open)">Leave</button>
    </span>
</div>

<style>
    .session-bar {
        position: absolute;
        top: 8px;
        margin: 0 auto;
        width: fit-content;
        z-index: 5;
        display: flex;
        align-items: center;
        gap: 12px;
        background: #fffbeb;
        border: 1px solid #fcd34d;
        border-radius: 10px;
        padding: 6px 10px;
        box-shadow: 0 6px 24px rgba(15, 23, 42, 0.1);
        flex-wrap: wrap;
    }
    .session-title {
        display: flex;
        gap: 8px;
        align-items: baseline;
    }
    .present {
        display: flex;
        gap: 2px;
    }
    .avatar {
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: #1d4ed8;
        color: #fff;
        font-size: 10px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }
    .session-actions {
        display: flex;
        gap: 6px;
    }
    .session-actions button:not(.primary) {
        border: 1px solid var(--line);
        background: #fff;
        border-radius: 6px;
        padding: 4px 10px;
    }
    .session-actions button.active {
        background: #dbeafe;
    }
    .session-actions .primary {
        padding: 4px 12px;
    }
</style>
