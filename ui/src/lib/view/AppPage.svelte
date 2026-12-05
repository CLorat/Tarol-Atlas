<!--
  @component
  An app (system) as a page instead of a diagram: what it is, its parts and where they run, every connection in and out
  with the firewall rule that allows it, its findings and risks. The list on the left picks the app; links go back into
  the diagram.
-->
<script lang="ts">
    import { readable } from './contrast';
    import { formatPorts } from '../model/net';
    import type { Analysis, FirewallRule, Risk } from '../model/types';
    import { appList, appReport, type AppConnection } from './apps';
    import CiaChips from './CiaChips.svelte';
    import FindingList from './FindingList.svelte';
    import { riskState } from './governance';
    import Icon from './Icon.svelte';
    import { KIND_ICON } from './icons.svelte';
    import RiskPill from './RiskPill.svelte';
    import { CONNECTION_COLORS, CONNECTION_LABEL, EXPOSURE_STYLE, KIND_COLOR } from './theme';
    import { vendorsOf } from './vendors';

    interface Props {
        analysis: Analysis;
        /** The app shown (a system id); null: the first one. */
        app: string | null;
        risks: Map<string, Risk>;
        onapp: (id: string) => void;
        /** Show an element in the network diagram. */
        onshow: (id: string) => void;
        /** Open the system in the systems diagram. */
        onshowsystem: (id: string) => void;
    }

    let { analysis, app, risks, onapp, onshow, onshowsystem }: Props = $props();

    let filter = $state('');
    const apps = $derived(appList(analysis));
    const shown = $derived(
        apps.filter((s) => !filter.trim() || s.name.toLowerCase().includes(filter.trim().toLowerCase())),
    );
    const current = $derived(app && apps.some((s) => s.id === app) ? app : (apps[0]?.id ?? null));
    const r = $derived(current ? appReport(analysis, current) : null);
    const el = $derived(new Map(analysis.landscape.elements.map((e) => [e.id, e])));
    const systems = $derived(new Map(analysis.landscape.systems.map((s) => [s.id, s])));
    const rules = $derived(new Map(analysis.landscape.firewall.map((x) => [x.id, x])));
    const name = (id: string) => el.get(id)?.name ?? id;
    const kindColor = (k: string) => (KIND_COLOR as Record<string, string | undefined>)[k] ?? '#475569';
    const ruleTitle = (x?: FirewallRule) =>
        x
            ? `${x.device ? x.device + ': ' : ''}${x.action} ${x.from.join(',')} → ${x.to.join(',')} ${x.protocol}/${formatPorts(x.ports)}${x.comment ? ' – ' + x.comment : ''}`
            : '';
    const ifaceOf = (c: AppConnection) =>
        c.connection.toInterface
            ? el.get(c.connection.to)?.interfaces.find((i) => i.id === c.connection.toInterface)
            : undefined;
</script>

{#snippet elementLink(id: string)}
    <button
        class="link"
        onclick={() => {
            onshow(id);
        }}
        title="Show in the network diagram"
    >
        {name(id)}
    </button>
{/snippet}

{#snippet connections(title: string, list: AppConnection[], dir: 'in' | 'out' | 'internal')}
    <section class="block">
        <h3>{title} <span class="muted">({list.length})</span></h3>
        {#if list.length === 0}
            <p class="muted small">none</p>
        {:else}
            <table class="grid">
                <thead>
                    <tr>
                        <th>{dir === 'in' ? 'From' : 'Part'}</th>
                        <th>{dir === 'in' ? 'To part' : dir === 'internal' ? 'To part' : 'To'}</th>
                        <th>Port</th>
                        <th>Type</th>
                        <th>Security</th>
                        <th>Firewall</th>
                        <th>Purpose</th>
                    </tr>
                </thead>
                <tbody>
                    {#each list as x (x.connection.id)}
                        {@const c = x.connection}
                        {@const i = ifaceOf(x)}
                        <tr>
                            <td>
                                {@render elementLink(c.from)}
                                {#if dir === 'in'}
                                    {#each x.otherSystems as s (s)}
                                        {@const sys = systems.get(s)}
                                        <button
                                            class="pill system-pill"
                                            style:border-color={sys?.color}
                                            style:color={sys ? readable(sys.color) : undefined}
                                            onclick={() => {
                                                onapp(s);
                                            }}
                                            title="Open this app's page"
                                        >
                                            {sys?.name ?? s}
                                        </button>
                                    {/each}
                                {/if}
                            </td>
                            <td>
                                {@render elementLink(c.to)}{#if c.toInterface}<span class="muted">
                                        :{c.toInterface}
                                    </span>{/if}
                                {#if dir === 'out'}
                                    {#each x.otherSystems as s (s)}
                                        {@const sys = systems.get(s)}
                                        <button
                                            class="pill system-pill"
                                            style:border-color={sys?.color}
                                            style:color={sys ? readable(sys.color) : undefined}
                                            onclick={() => {
                                                onapp(s);
                                            }}
                                            title="Open this app's page"
                                        >
                                            {sys?.name ?? s}
                                        </button>
                                    {/each}
                                {/if}
                            </td>
                            <td class="mono">
                                {c.protocol}/{formatPorts(c.ports)}{c.app ? ` ${c.app}` : ''}
                                {#if i}<span class="small" style:color={EXPOSURE_STYLE[i.exposure].color}>
                                        {EXPOSURE_STYLE[i.exposure].label}
                                    </span>{/if}
                            </td>
                            <td>
                                <span style:color={readable(CONNECTION_COLORS[c.type])}>
                                    {CONNECTION_LABEL[c.type]}
                                </span>
                            </td>
                            <td class="small">
                                {c.encrypted === true
                                    ? '🔒 encrypted'
                                    : c.encrypted === false
                                      ? '🔓 plaintext'
                                      : '❔ not declared'}{c.auth ? ` · ${c.auth}` : ''}
                            </td>
                            <td class="small">
                                {#if !x.filtered}
                                    <span class="muted">not filtered</span>
                                {:else if x.rules.length}
                                    {#each x.rules as id (id)}
                                        {@const rule = rules.get(id)}
                                        <code title={ruleTitle(rule)}>
                                            {id}{rule?.device ? ` @ ${rule.device}` : ''}
                                        </code>
                                    {/each}
                                {:else}
                                    <span class="danger-text">no rule allows it</span>
                                {/if}
                            </td>
                            <td class="small">
                                {c.description ?? ''}
                                {#each c.data as d (d)}<span class="pill tag">{d}</span>{/each}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        {/if}
    </section>
{/snippet}

<div class="apps-page">
    <nav class="apps-list" aria-label="Apps">
        <input type="search" placeholder="Filter apps" bind:value={filter} aria-label="Filter apps" />
        <ul>
            {#each shown as s (s.id)}
                <li>
                    <button
                        class:active={s.id === current}
                        aria-current={s.id === current ? 'page' : undefined}
                        onclick={() => {
                            onapp(s.id);
                        }}
                    >
                        <Icon
                            name={s.icon}
                            fallback={s.hosting === 'saas' ? 'cloud' : 'layout-grid'}
                            size={14}
                            color={s.color}
                        />
                        <span>{s.name}</span>
                        {#if s.hosting === 'saas'}<span class="muted small">SaaS</span>{/if}
                    </button>
                </li>
            {/each}
        </ul>
    </nav>

    {#if r}
        {@const s = r.system}
        <article class="app-doc" aria-label="App {s.name}">
            <header>
                <h2>
                    <Icon
                        name={s.icon}
                        fallback={s.hosting === 'saas' ? 'cloud' : 'layout-grid'}
                        size={20}
                        color={s.color}
                    />
                    {s.name}
                </h2>
                <button
                    onclick={() => {
                        onshowsystem(s.id);
                    }}
                >
                    Open in the diagram
                </button>
            </header>
            {#if s.description}<p>{s.description}</p>{/if}
            <dl class="facts">
                {#if s.owner}<dt>owner</dt>
                    <dd>{s.owner}</dd>{/if}
                {#if s.criticality}<dt>criticality</dt>
                    <dd>{s.criticality}</dd>{/if}
                <dt>hosting</dt>
                <dd>{s.hosting ?? 'on-prem'}</dd>
                {#each vendorsOf(analysis, s) as v (v.role + v.id)}
                    <dt>{v.role === 'Vendor' ? 'vendor' : 'support'}</dt>
                    <dd>{v.name}</dd>
                {/each}
                <dt>protection needs</dt>
                <dd><CiaChips cia={s.cia} a={analysis} /></dd>
                {#if s.rto ?? s.rpo}
                    <dt>RTO / RPO</dt>
                    <dd>{s.rto ?? '–'} / {s.rpo ?? '–'}</dd>
                {/if}
                {#if r.processes.length}
                    <dt>processes</dt>
                    <dd>{r.processes.map((p) => p.name).join(', ')}</dd>
                {/if}
                {#each Object.entries(s.links) as [k, href] (k)}
                    <dt>{k}</dt>
                    <dd><a {href} target="_blank" rel="noreferrer noopener">{href}</a></dd>
                {/each}
                <dt>defined in</dt>
                <dd class="mono">{s.source.file}{s.source.line ? `:${s.source.line}` : ''}</dd>
            </dl>

            <section class="block">
                <h3>Parts <span class="muted">({r.parts.length})</span></h3>
                <table class="grid">
                    <thead>
                        <tr>
                            <th>Part</th><th>Kind</th><th>Runs on</th><th>Zone</th><th>Location</th><th>Address</th><th>
                                Interfaces
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each r.parts as p (p.element.id)}
                            {@const e = p.element}
                            <tr>
                                <td>
                                    <Icon
                                        name={e.icon}
                                        fallback={KIND_ICON[e.kind]}
                                        size={13}
                                        color={kindColor(e.kind)}
                                    />
                                    {@render elementLink(e.id)}
                                    {#if e.tech}<div class="muted small">{e.tech}</div>{/if}
                                </td>
                                <td>{e.kind}</td>
                                <td>
                                    {#each p.runsOn as h, n (h.id)}{n ? ' › ' : ''}{@render elementLink(h.id)}{/each}
                                </td>
                                <td>{p.zones.join(' › ')}</td>
                                <td>{p.location.map((l) => l.name).join(' › ')}</td>
                                <td class="mono small">{[...e.ips, e.hostname].filter(Boolean).join(' ')}</td>
                                <td class="small">
                                    {#each p.interfaces as i (i.id)}
                                        <div>
                                            <span class="mono">{formatPorts(i.ports)}</span>
                                            {i.app ?? i.protocol}
                                            <span style:color={EXPOSURE_STYLE[i.exposure].color}>
                                                {EXPOSURE_STYLE[i.exposure].label}
                                            </span>
                                        </div>
                                    {/each}
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </section>

            {@render connections('Incoming', r.incoming, 'in')}
            {@render connections('Outgoing', r.outgoing, 'out')}
            {@render connections('Between its parts', r.internal, 'internal')}
            {#if r.aspects.length}
                <details class="block">
                    <summary>
                        Cross-cutting connections ({r.aspects.length}): monitoring, backup, log shipping …
                    </summary>
                    {@render connections('Cross-cutting', r.aspects, 'out')}
                </details>
            {/if}

            <section class="block">
                <h3>Findings <span class="muted">({r.findings.length})</span></h3>
                {#if r.findings.length}<FindingList findings={r.findings} {risks} />{:else}<p class="muted small">
                        none
                    </p>{/if}
            </section>
            {#if r.risks.length}
                <section class="block">
                    <h3>Risks <span class="muted">({r.risks.length})</span></h3>
                    {#each r.risks as risk (risk.id)}
                        {@const st = riskState(risk)}
                        <div class="risk">
                            <RiskPill level={risk.level} />
                            <strong>{risk.id}</strong>
                            {risk.title}
                            <span class="small {st.cls}">{st.text}</span>
                        </div>
                    {/each}
                </section>
            {/if}
        </article>
    {:else}
        <p class="muted empty">This landscape has no systems yet.</p>
    {/if}
</div>

<style>
    .apps-page {
        position: absolute;
        inset: 0;
        z-index: 10; /* over the rail, the panels and the zoom buttons */
        display: grid;
        grid-template-columns: 240px 1fr;
        background: var(--bg);
        overflow: hidden;
    }
    .apps-list {
        border-right: 1px solid var(--line);
        background: var(--panel);
        overflow: auto;
        padding: 10px;
    }
    .apps-list input {
        width: 100%;
        margin-bottom: 8px;
    }
    .apps-list ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }
    .apps-list button {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 6px 8px;
        border: 0;
        border-radius: 6px;
        background: none;
        text-align: left;
        cursor: pointer;
    }
    .apps-list button:hover {
        background: var(--bg);
    }
    .apps-list button.active {
        background: #e0e7ff;
        font-weight: 600;
    }
    .apps-list button span:first-of-type {
        flex: 1;
    }
    .app-doc {
        overflow: auto;
        padding: 20px 28px 40px;
    }
    .app-doc header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }
    .app-doc h2 {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
    }
    .facts {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 4px 16px;
        margin: 12px 0 0;
    }
    .facts dt {
        color: var(--muted);
    }
    .facts dd {
        margin: 0;
    }
    .block {
        margin-top: 22px;
    }
    .block h3 {
        margin: 0 0 8px;
        font-size: 14px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }
    .grid {
        width: 100%;
        border-collapse: collapse;
        background: var(--panel);
        font-size: 13px;
    }
    .grid th,
    .grid td {
        border-bottom: 1px solid var(--line);
        padding: 6px 8px;
        text-align: left;
        vertical-align: top;
    }
    .grid th {
        color: var(--muted);
        font-weight: 600;
        font-size: 12px;
    }
    .mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .risk {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 0;
    }
    .empty {
        padding: 24px;
    }
    details.block summary {
        cursor: pointer;
        color: var(--muted);
    }
</style>
