<!--
  @component
  A review campaign's `systems` in StartReviewCampaign's form (D-56): not picked one by one, but the live systems its scope
  picks (the form's environment and owner team, each optional), named so the person sees what the campaign will cover.
  The model keeps the list it is given; a system that goes live later joins the next campaign.
-->
<script lang="ts">
    import type { Form } from '@clorat/tarol-svelte';
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';
    import { systemsInScope } from './reviews';

    interface Props {
        form: Form<Record<string, unknown>, unknown>;
        /** The input's path (`systems`). */
        path: string;
        label: string;
        snapshot: Snapshot | null;
        t: Translate;
    }

    const { form, path, label, snapshot, t }: Props = $props();
    const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
    const picked = $derived(
        snapshot ? systemsInScope(snapshot, text(form.values['scopeEnvironment']), text(form.values['scopeTeam'])) : [],
    );

    $effect(() => form.register(path));
    $effect(() => {
        const ids = picked.map((x) => x.id);
        const now = form.values[path];
        if (!Array.isArray(now) || now.join() !== ids.join()) form.values[path] = ids;
    });
    const error = $derived(form.error(path));
</script>

<div class="scope" role="group" aria-labelledby="scope-label">
    <span id="scope-label" class="label">{label}</span>
    <p aria-live="polite">
        {#if picked.length === 0}
            {t('review.scopeNone')}
        {:else}
            {t('review.scopePicks', { count: picked.length, systems: picked.map((x) => x.name).join(', ') })}
        {/if}
    </p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
</div>

<style>
    .scope {
        display: grid;
        gap: var(--t-space-1);
    }
    .label {
        font-weight: 600;
    }
    p {
        margin: 0;
    }
    .error {
        color: var(--t-color-danger);
    }
</style>
