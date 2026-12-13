<!--
  @component
  The scope statements: one link per active scope to its printable statement (the generated scope page can't link it yet,
  Tarol-Svelte 49).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import { requests, type ScopesRow } from './api';

    const t = getMessages();
    const scopes = query<Page<ScopesRow>>(() => requests.scopes({ limit: 200, state: 'Active' }));
</script>

<article>
    <h1>{t('statements.title')}</h1>
    <p>{t('statements.lead')}</p>
    {#if scopes.violation}
        <p role="alert">{t(scopes.violation.kind === 'invalid' ? 'error.generic' : scopes.violation.code)}</p>
    {:else if scopes.value === undefined}
        <p aria-busy="true">{t('statement.loading')}</p>
    {:else if scopes.value.items.length === 0}
        <p>{t('statements.none')} <a href="#/scopes">{t('statements.set')}</a></p>
    {:else}
        <ul>
            {#each scopes.value.items as s (s.id)}
                <li>
                    <a href="#/scopes/{s.id}/statement">{s.name}</a>
                    ({t(`enum.ManagementStandard.${s.standard}`)})
                </li>
            {/each}
        </ul>
    {/if}
</article>
