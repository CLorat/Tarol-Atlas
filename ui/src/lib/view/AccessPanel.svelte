<!-- @component Roles and device profiles: focusing one highlights what it can reach. -->
<script lang="ts">
    import type { Analysis } from '../model/types';
    import Icon from './Icon.svelte';
    import { KIND_ICON } from './icons.svelte';
    import { KIND_COLOR } from './theme';

    interface Props {
        base: Analysis;
        focus: string | null;
        onfocus: (key: string | null) => void;
        onclose: () => void;
    }
    let { base, focus, onfocus, onclose }: Props = $props();
    const l = $derived(base.landscape);
    const profileName = (id: string) => l.profiles.find((x) => x.id === id)?.name ?? id;
</script>

<section class="panel aspects" aria-label="Roles and device profiles">
    <div class="panel-head">
        <h4>Roles</h4>
        {#if focus && /^(role|profile):/.test(focus)}
            <button
                class="link small"
                onclick={() => {
                    onfocus(null);
                }}
            >
                clear focus
            </button>
        {/if}
        <button class="close" onclick={onclose} aria-label="Close the roles panel">✕</button>
    </div>
    {#each l.roles as r (r.id)}
        {@const key = 'role:' + r.id}
        <div class="aspect-row" class:focused={focus === key}>
            <button
                class="aspect-name"
                aria-pressed={focus === key}
                onclick={() => {
                    onfocus(focus === key ? null : key);
                }}
                title={`${r.group ?? ''}\n${r.access.join('\n')}`}
            >
                <span class="html-tile" style:background={r.privileged ? '#dc2626' : '#475569'}>
                    <Icon name={r.privileged ? 'user-cog' : 'user'} size={13} color="#fff" />
                </span>
                <span>
                    {r.name}
                    <span class="muted small">
                        · {r.access.length} access · {r.profiles.map(profileName).join(', ')}
                    </span>
                </span>
            </button>
        </div>
    {/each}
    <h4>Device profiles</h4>
    {#each l.profiles as p (p.id)}
        {@const key = 'profile:' + p.id}
        <div class="aspect-row" class:focused={focus === key}>
            <button
                class="aspect-name"
                aria-pressed={focus === key}
                onclick={() => {
                    onfocus(focus === key ? null : key);
                }}
            >
                <span class="html-tile" style:background={KIND_COLOR[p.kind] ?? '#475569'}>
                    <Icon fallback={KIND_ICON[p.kind]} size={13} color="#fff" />
                </span>
                <span>
                    {p.name}
                    <span class="muted small">
                        · {p.shared ? 'shared' : `${p.roles.length} roles`}{p.level
                            ? ` · baseline ${p.level.replace('-', ' ')}`
                            : ''}
                    </span>
                    {#if p.missing.length > 0}<span class="gap-count"> {p.missing.length} missing</span>{/if}
                </span>
            </button>
        </div>
    {/each}
</section>
