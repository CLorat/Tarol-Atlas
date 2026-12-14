<!--
  @component
  Protection needs (D-21): every active space and application in use with the protection level and the confidentiality,
  integrity and availability needs it earns from the processes that need it (a space also from the spaces inside it), and
  which processes those are. Changes happen on the process (Set protection needs) or the needs; this page only shows.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import { requests, type ApplicationNeedsRow, type ApplicationsRow, type NeedsRow, type SpacesRow } from './api';
    import { protectionNeeds, type AssetProtection } from './protection';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const spaceNeeds = query<Page<NeedsRow>>(() => requests.needs({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const applicationNeeds = query<Page<ApplicationNeedsRow>>(() => requests.applicationNeeds({ limit: 200 }));
    const failed = $derived(
        spaces.violation ?? spaceNeeds.violation ?? applications.violation ?? applicationNeeds.violation,
    );
    const ready = $derived(
        spaces.value !== undefined &&
            spaceNeeds.value !== undefined &&
            applications.value !== undefined &&
            applicationNeeds.value !== undefined,
    );
    const p = $derived(
        protectionNeeds(
            spaces.value?.items ?? [],
            spaceNeeds.value?.items ?? [],
            applications.value?.items ?? [],
            applicationNeeds.value?.items ?? [],
        ),
    );
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
    const level = (v: string | undefined): string => (v === undefined ? '—' : label(`enum.ProtectionLevel.${v}`));
    const need = (v: string | undefined): string => (v === undefined ? '—' : label(`enum.ProtectionNeed.${v}`));
</script>

{#snippet table(kind: 'spaces' | 'applications', rows: readonly AssetProtection[])}
    <section aria-labelledby="protection-{kind}">
        <h2 id="protection-{kind}">{t(`protection.${kind}`)}</h2>
        {#if rows.length === 0}
            <p>{t('protection.empty')}</p>
        {:else}
            <table aria-labelledby="protection-{kind}">
                <thead>
                    <tr>
                        <th scope="col">{t('protection.name')}</th>
                        <th scope="col">{t(`protection.where.${kind}`)}</th>
                        <th scope="col">{t('protection.level')}</th>
                        <th scope="col">{t('protection.confidentiality')}</th>
                        <th scope="col">{t('protection.integrity')}</th>
                        <th scope="col">{t('protection.availability')}</th>
                        <th scope="col">{t('protection.from')}</th>
                    </tr>
                </thead>
                <tbody>
                    {#each rows as r (r.id)}
                        <tr>
                            <td><a href="#/{kind}/{r.id}">{r.name}</a></td>
                            <td>{kind === 'applications' ? label(`enum.HostingKind.${r.where}`) : r.where}</td>
                            <td>{level(r.protection)}</td>
                            <td>{need(r.confidentiality)}</td>
                            <td>{need(r.integrity)}</td>
                            <td>{need(r.availability)}</td>
                            <td>
                                {#if r.neededBy.length === 0 && r.through.length === 0}
                                    <span class="muted">{t('protection.nothing')}</span>
                                {:else}
                                    {r.neededBy.join(', ')}{#if r.through.length > 0}
                                        <span class="muted">
                                            {r.neededBy.length > 0 ? '; ' : ''}{t('protection.through', {
                                                spaces: r.through.join(', '),
                                            })}
                                        </span>
                                    {/if}
                                {/if}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        {/if}
    </section>
{/snippet}

<article class="protection">
    <h1>{t('protection.title')}</h1>
    <p>{t('protection.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('protection.loading')}</p>
    {:else}
        {@render table('spaces', p.spaces)}
        {@render table('applications', p.applications)}
    {/if}
</article>

<style>
    .protection {
        max-width: 72rem;
    }
    table {
        border-collapse: collapse;
        width: 100%;
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
</style>
