<!--
  @component
  An owner team where it appears (D-44, ADR-006 E-2: "whom do I call?" is never a search): the team's name, linked to its
  page, and a button that opens its contact card: how to reach the team (mail, chat, phone), how it is on call (the note and
  the rota's address), and its members with their mail and phone. The card is a native popover (Escape and a click outside
  close it, it sits above the table's overflow); tarol-design has none (Tarol-Svelte suggestion 33). It is placed below the
  button when it opens.
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';
    import { teamCard } from './teams';

    interface Props {
        /** The team's id. */
        team: string;
        snapshot: Snapshot;
        t: Translate;
        /** The name to show when the snapshot doesn't know the team (a copied column). */
        fallback?: string;
    }

    const { team, snapshot, t, fallback = '' }: Props = $props();
    const card = $derived(teamCard(snapshot, team));
    const id = $props.id();
    let button = $state<HTMLButtonElement>();
    let pop = $state<HTMLDivElement>();

    // below the button, kept inside the window
    function place(e: ToggleEvent): void {
        if (e.newState !== 'open' || !button || !pop) return;
        const r = button.getBoundingClientRect();
        const width = Math.min(360, innerWidth - 16);
        pop.style.left = `${String(Math.max(8, Math.min(r.left, innerWidth - width - 8)))}px`;
        pop.style.top = `${String(r.bottom + 4)}px`;
        pop.style.width = `${String(width)}px`;
    }
</script>

<span class="team">
    <a href="#/teams/{team}">{card?.name ?? fallback}</a>
    {#if card}
        <button
            bind:this={button}
            type="button"
            class="toggle"
            popovertarget="card-{id}"
            aria-label={t('card.open', { team: card.name })}
            title={t('card.open', { team: card.name })}
        >
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
            </svg>
        </button>
        <div
            bind:this={pop}
            id="card-{id}"
            popover="auto"
            class="card"
            role="dialog"
            aria-label={card.name}
            ontoggle={place}
        >
            <h3>{card.name}</h3>
            {#if card.onCall || card.onCallSchedule}
                <p class="oncall">
                    <strong>{t('card.onCall')}</strong>
                    {card.onCall}
                    {#if card.onCallSchedule}<a href={card.onCallSchedule} rel="noreferrer">
                            {t('card.schedule')}
                        </a>{/if}
                </p>
            {/if}
            <dl>
                {#if card.mail}<dt>{t('col.mail')}</dt>
                    <dd><a href="mailto:{card.mail}">{card.mail}</a></dd>{/if}
                {#if card.chat}<dt>{t('col.chat')}</dt>
                    <dd>{card.chat}</dd>{/if}
                {#if card.phone}<dt>{t('col.phone')}</dt>
                    <dd><a href="tel:{card.phone.replace(/[^+0-9]/g, '')}">{card.phone}</a></dd>{/if}
            </dl>
            <h4>{t('col.members')}</h4>
            <ul>
                {#each card.members as m (m.id)}
                    <li>
                        <a href="#/people/{m.id}">{m.name}</a>
                        {#if m.mail}<a href="mailto:{m.mail}">{m.mail}</a>{/if}
                        {#if m.phone}<a href="tel:{m.phone.replace(/[^+0-9]/g, '')}">{m.phone}</a>{/if}
                    </li>
                {:else}
                    <li class="muted">{t('detail.none')}</li>
                {/each}
            </ul>
        </div>
    {/if}
</span>

<style>
    .team {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
    }
    .toggle {
        display: inline-flex;
        padding: 0.1rem;
        border: 1px solid var(--t-color-border, #c8ccd2);
        border-radius: 4px;
        background: transparent;
        color: inherit;
        cursor: pointer;
    }
    .toggle svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
    }
    .card {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0.75rem 1rem;
        border: 1px solid var(--t-color-border, #c8ccd2);
        border-radius: 8px;
        background: var(--t-color-surface, #fff);
        color: var(--t-color-text, #1b1f24);
        box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
        text-align: start;
        white-space: normal;
        font-size: 0.875rem;
    }
    h3 {
        margin: 0 0 0.5rem;
        font-size: 1rem;
    }
    h4 {
        margin: 0.5rem 0 0.25rem;
        font-size: 0.875rem;
    }
    .oncall {
        margin: 0 0 0.5rem;
    }
    dl {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 0.125rem 0.75rem;
        margin: 0;
    }
    dt {
        color: var(--t-color-text-muted, #5b6370);
    }
    dd {
        margin: 0;
    }
    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: flex;
        flex-wrap: wrap;
        gap: 0 0.75rem;
    }
    .muted {
        color: var(--t-color-text-muted, #5b6370);
    }
</style>
