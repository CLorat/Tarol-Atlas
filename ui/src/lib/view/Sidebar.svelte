<!--
  @component
  Details of the selected zone, system box, element or edge (the prototype's Sidebar.tsx). Live status (GLPI, monitoring)
  is not shown: it is an extension point (docs/extensions.md).
-->
<script lang="ts">
    import type { Snippet } from 'svelte';
    import { readable } from './contrast';
    import { LandscapeIndex } from '../model/landscape-index';
    import { formatPorts } from '../model/net';
    import type { Analysis, Connection, Finding, FirewallRule, Meta, Risk } from '../model/types';
    import type { Selection } from './canvas';
    import CiaTable from './CiaTable.svelte';
    import FindingList from './FindingList.svelte';
    import { riskState } from './governance';
    import type { EdgeInfo } from './graph';
    import Icon from './Icon.svelte';
    import { KIND_ICON, TRUST_ICON } from './icons.svelte';
    import RiskPill from './RiskPill.svelte';
    import { locationPath, UNPLACED } from './locations';
    import { vendorsOf } from './vendors';
    import { CONNECTION_COLORS, CONNECTION_LABEL, EXPOSURE_STYLE, KIND_COLOR, TRUST_STYLE } from './theme';

    interface Props {
        analysis: Analysis;
        ix: LandscapeIndex;
        selection: Selection;
        edges: Map<string, EdgeInfo>;
        findingsByRef: Map<string, Finding[]>;
        onfocus: (id: string) => void;
        onfocusaspect: (id: string) => void;
        onfocussystem: (id: string) => void;
        /** The model as written (the current view may be derived from it). */
        base: Analysis;
        risks: Map<string, Risk>;
        onclose: () => void;
        /** The edit form of an edit session, shown above the details. */
        editor?: Snippet | undefined;
    }

    let {
        analysis,
        ix,
        selection,
        edges,
        findingsByRef,
        onfocus,
        onfocusaspect,
        onfocussystem,
        base,
        risks,
        onclose,
        editor,
    }: Props = $props();

    const baseEl = $derived(new Map(base.landscape.elements.map((e) => [e.id, e])));
    const baseIx = $derived(new LandscapeIndex(base.landscape));
    const baseConn = $derived(new Map(base.landscape.connections.map((c) => [c.id, c])));
    const systems = $derived(new Map(base.landscape.systems.map((s) => [s.id, s])));
    const rules = $derived(new Map(analysis.landscape.firewall.map((r) => [r.id, r])));
    const kindColor = (k: string) => (KIND_COLOR as Record<string, string | undefined>)[k] ?? '#475569';
    const ruleTitle = (r?: FirewallRule) =>
        r
            ? `${r.device ? r.device + ': ' : ''}${r.action} ${r.from.join(',')} → ${r.to.join(',')} ${r.protocol}/${formatPorts(r.ports)}${r.comment ? ' – ' + r.comment : ''}`
            : '';
    const where = (s: { file: string; line?: number }) => `${s.file}${s.line ? `:${s.line}` : ''}`;
    const metaText = (v: unknown): string =>
        typeof v === 'string' ? v : v === undefined || typeof v === 'function' ? '' : JSON.stringify(v);
    const via = (c: Connection) => {
        const v = c.meta['via'];
        return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    };

    const edge = $derived(selection?.kind === 'edge' ? edges.get(selection.id) : undefined);
    const zone = $derived(selection?.kind === 'node' ? ix.zone.get(selection.id) : undefined);
    const el = $derived(selection?.kind === 'node' ? ix.el.get(selection.id) : undefined);
    const title = $derived(
        edge ? `${ix.name(edge.source)} → ${ix.name(edge.target)}` : (zone?.name ?? el?.name ?? 'Details'),
    );
</script>

{#snippet link(id: string)}
    <button
        class="link"
        onclick={() => {
            onfocus(id);
        }}
    >
        {ix.name(id)}
    </button>
{/snippet}

{#snippet systemChips(ids: string[])}
    {#each ids as sid (sid)}
        {@const s = systems.get(sid)}
        {#if s}
            <button
                class="pill system-pill"
                style:border-color={s.color}
                style:color={readable(s.color)}
                onclick={() => {
                    onfocussystem(sid);
                }}
                title="Highlight this system"
            >
                <Icon name={s.icon} fallback="layout-grid" size={11} color={s.color} />
                {s.name}
            </button>
        {/if}
    {/each}
{/snippet}

{#snippet vendorRows(item: { vendor?: string; supportBy?: string[] })}
    {#each vendorsOf(base, item) as v (v.role + v.id)}
        <dt>{v.role === 'Vendor' ? 'vendor' : 'support'}</dt>
        <dd>
            <button
                class="link"
                onclick={() => {
                    onfocussystem('vendor:' + v.id);
                }}
                title="Highlight what this vendor provides or supports"
            >
                {v.name}
            </button>
        </dd>
    {/each}
{/snippet}

{#snippet metaTable(meta: Meta)}
    {@const entries = Object.entries(meta)}
    {#if entries.length}
        <h3>Metadata</h3>
        <table class="tbl small">
            <tbody>
                {#each entries as [k, v] (k)}
                    <tr><td class="muted">{k}</td><td>{metaText(v)}</td></tr>
                {/each}
            </tbody>
        </table>
    {/if}
{/snippet}

{#snippet ruleList(list: FirewallRule[])}
    {#if !list.length}
        <p class="muted small">none</p>
    {:else}
        <table class="tbl small">
            <tbody>
                {#each list as r (r.id)}
                    <tr>
                        <td>
                            <code>{r.id}</code>
                            {#if r.device}<div class="muted">{r.device}</div>{/if}
                        </td>
                        <td>
                            <span class={r.action === 'deny' ? 'danger-text' : ''}>{r.action}</span>
                            {r.from.join(', ')} → {r.to.join(', ')}
                            <b>{r.protocol}/{formatPorts(r.ports)}</b>
                            {#if r.comment}<div class="muted">{r.comment}</div>{/if}
                            <div class="muted">used by {analysis.ruleUsage[r.id]?.length ?? 0} connection(s)</div>
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
{/snippet}

{#snippet connectionCard(c: Connection, compact: boolean)}
    {@const ruleIds = analysis.connectionRules[c.id] ?? []}
    {@const filtered = analysis.connectionFiltered[c.id]}
    {@const fs = findingsByRef.get(c.id) ?? []}
    <div class="conn" style:border-left-color={CONNECTION_COLORS[c.type]}>
        <div>
            {@render link(c.from)} → {@render link(c.to)}
            {#if c.toInterface}<span class="muted">:{c.toInterface}</span>{/if}
        </div>
        <div class="muted small">
            <span style:color={readable(CONNECTION_COLORS[c.type])}>{CONNECTION_LABEL[c.type]}</span> · {c.protocol}/{formatPorts(
                c.ports,
            )}{c.app ? ` · ${c.app}` : ''} · {c.encrypted === true
                ? '🔒 encrypted'
                : c.encrypted === false
                  ? '🔓 plaintext'
                  : '❔ encryption unknown'}{c.auth ? ` · auth: ${c.auth}` : ''}{c.access ? ` · ${c.access}` : ''}
        </div>
        {#if c.aspect}<div class="muted small">generated by cross-cutting aspect “{c.aspect}”</div>{/if}
        {#if c.description}<div class="small">{c.description}</div>{/if}
        {#if c.data.length > 0}
            <div class="small">
                data: {#each c.data as d (d)}<span class="pill tag">{d}</span>{/each}
            </div>
        {/if}
        <div class="small">
            {#if filtered}
                {#if ruleIds.length}
                    🧱 allowed by
                    {#each ruleIds as r (r)}
                        {@const rule = rules.get(r)}
                        <code title={ruleTitle(rule)}>{r}{rule?.device ? ` @ ${rule.device}` : ''}</code>
                    {/each}
                {:else}
                    <span class="danger-text">🧱 no firewall rule allows this</span>
                {/if}
            {:else}
                <span class="muted">same zone – not filtered</span>
            {/if}
        </div>
        {#if !compact}<div class="muted small">defined in {where(c.source)}</div>{/if}
        {#if fs.length > 0}<FindingList findings={fs} {risks} />{/if}
    </div>
{/snippet}

<aside class="sidebar" aria-label="Details: {title}">
    <button class="close" onclick={onclose} title="Close (Esc)" aria-label="Close the details">✕</button>
    {#if editor}{@render editor()}{/if}
    {#if edge}
        <h2>{@render link(edge.source)} → {@render link(edge.target)}</h2>
        <p class="muted">{edge.connections.length} connection(s)</p>
        {#each edge.connections as c (c.id)}
            {@render connectionCard(c, false)}
            {@const v = via(c)}
            {#if v.length}
                <div class="via small">
                    <div class="muted">needed by {v.length} component connection{v.length > 1 ? 's' : ''}:</div>
                    {#each v as id (id)}
                        {@const x = baseConn.get(id)}
                        {#if x}
                            <div>
                                {baseEl.get(x.from)?.name ?? x.from} → {baseEl.get(x.to)?.name ??
                                    x.to}{#if x.toInterface}<span class="muted">
                                        :{x.toInterface}
                                    </span>{/if}{#if x.aspect}<span class="muted"> ({x.aspect})</span>{/if}
                            </div>
                        {/if}
                    {/each}
                </div>
            {/if}
        {/each}
    {:else if zone?.display}
        {@const z = zone}
        {@const display = zone.display}
        {@const members = analysis.landscape.elements.filter((e) => e.zone === z.id)}
        <h2>{z.name}</h2>
        <p class="muted small">{display.subtitle}</p>
        {#if display.location?.description}<p>{display.location.description}</p>{/if}
        <div class="pills">{@render systemChips(display.systems)}</div>
        {#each display.systems as sid (sid)}
            {@const s = systems.get(sid)}
            {#if s}
                {@const procs = base.landscape.processes.filter((p) => p.systems.includes(sid))}
                {@const rs = base.landscape.risks.filter((r) => r.systems.includes(sid))}
                <div class="system-block">
                    <p>
                        <b>{s.name}</b>
                        {#if s.owner}<span class="muted small"> · {s.owner}</span>{/if}
                        {#if s.hosting === 'saas'}<span class="muted small"> · SaaS</span>{/if}
                        {#if s.description}– {s.description}{/if}
                    </p>
                    {#if s.vendor ?? s.supportBy}
                        <dl>{@render vendorRows(s)}</dl>
                    {/if}
                    {#if procs.length > 0}
                        <CiaTable cia={s.cia} a={base} />
                        <p class="small muted">
                            supports {procs.map((p) => p.name).join(', ')}{s.rto ? ` · RTO ${s.rto}` : ''}{s.rpo
                                ? ` · RPO ${s.rpo}`
                                : ''}
                        </p>
                    {/if}
                    {#each rs as r (r.id)}
                        <p class="small">
                            <RiskPill level={r.level} /> <b>{r.id}</b>
                            {r.title} <span class={riskState(r).cls}>({riskState(r).text})</span>
                        </p>
                    {/each}
                </div>
            {/if}
        {/each}
        <h3>{display.location || z.id === UNPLACED ? 'Here' : 'Parts'} ({members.length})</h3>
        {#each members as m (m.id)}
            <div class="aspect-line">
                <span class="html-tile" style:background={kindColor(m.kind)}>
                    <Icon name={m.icon} fallback={KIND_ICON[m.kind]} size={12} color="#fff" />
                </span>
                {@render link(m.id)} <span class="muted small">{m.tech ?? m.kind}</span>
            </div>
        {/each}
    {:else if zone}
        {@const z = zone}
        {@const st = TRUST_STYLE[z.trust]}
        {@const inZone = (id: string) => ix.zoneChain(ix.el.get(id)?.zone).includes(z.id)}
        {@const ingress = analysis.landscape.firewall.filter((r) =>
            r.to.some((t) => t === z.id || (ix.el.has(t) && inZone(t)) || t === 'any'),
        )}
        {@const egress = analysis.landscape.firewall.filter((r) =>
            r.from.some((f) => f === z.id || (ix.el.has(f) && inZone(f))),
        )}
        <h2>
            <Icon name={z.icon} fallback={TRUST_ICON[z.trust]} size={18} color={st.stroke} />
            {z.name}
        </h2>
        <div class="pills">
            <span
                class="pill"
                style:background={st.fill}
                style:color={readable(st.stroke)}
                style:border-color={st.stroke}
            >
                {st.label}
            </span>
            {#if z.microsegmented}<span class="pill">micro-segmented</span>{/if}
        </div>
        <dl>
            <dt>id</dt>
            <dd><code>{z.id}</code></dd>
            {#if z.vlan !== undefined}<dt>VLAN</dt>
                <dd>{z.vlan}</dd>{/if}
            {#if z.cidrs.length > 0}<dt>CIDRs</dt>
                <dd>
                    {#each z.cidrs as c (c)}<code>{c}</code>
                    {/each}
                </dd>{/if}
            {#if z.parent}<dt>inside</dt>
                <dd>{@render link(z.parent)}</dd>{/if}
            <dt>defined in</dt>
            <dd class="muted">{where(z.source)}</dd>
        </dl>
        {#if z.description}<p>{z.description}</p>{/if}
        {@render metaTable(z.meta)}
        <h3>Ingress rules ({ingress.length})</h3>
        {@render ruleList(ingress)}
        <h3>Egress rules ({egress.length})</h3>
        {@render ruleList(egress)}
    {:else if el}
        {@const e = el}
        {@const outgoing = analysis.landscape.connections.filter((c) => c.from === e.id)}
        {@const incoming = analysis.landscape.connections.filter((c) => c.to === e.id)}
        {@const parents = ix.elementChain(e.id).slice(1)}
        {@const place = locationPath(base, e.id)}
        {@const netZone = baseEl.get(e.id)?.zone ?? e.zone}
        {@const children = ix.children.get(e.id) ?? []}
        {@const reach = analysis.reachability.filter((r) => r.element === e.id)}
        {@const fs = findingsByRef.get(e.id) ?? []}
        {@const exposed = analysis.exposed[e.id]}
        {@const hosted = analysis.view?.hosted?.[e.id]}
        {@const asp = analysis.landscape.aspects.filter(
            (a) => a.members.includes(e.id) || a.gaps.includes(e.id) || a.target === e.id,
        )}
        {@const profile = e.profile ? base.landscape.profiles.find((x) => x.id === e.profile) : undefined}
        <h2 class="with-tile">
            <span class="html-tile" style:background={kindColor(e.kind)}>
                <Icon name={e.icon} fallback={KIND_ICON[e.kind]} size={18} color="#fff" />
            </span>
            {e.name}
        </h2>
        <div class="pills">
            <span class="pill">{e.kind}</span>
            {#if exposed}<span class="pill danger">🌐 reachable from internet</span>{/if}
            {#each e.tags as t (t)}<span class="pill tag">#{t}</span>{/each}
        </div>
        {#if e.systems.length > 0}
            <div class="pills part-of">
                <span class="muted small">part of</span>
                {@render systemChips(e.systems)}
            </div>
        {/if}
        {#if profile}
            {@const roles = base.landscape.roles.filter((r) => profile.roles.includes(r.id))}
            <h3>Device profile {profile.shared ? '· shared device' : '· personal devices'}</h3>
            <p class="small muted">
                {profile.count ? `${profile.count} devices · ` : ''}managed by {#if profile.managedBy}{profile.managedBy}{:else}<span
                        class="danger-text"
                    >
                        nobody
                    </span>{/if}{profile.shared
                    ? ' · the role belongs to the device, not to the user'
                    : ' · roles come from the users (AD / Entra groups)'}
            </p>
            <table class="tbl small">
                <tbody>
                    {#each roles as r (r.id)}
                        <tr>
                            <td>
                                <b>{r.name}</b>
                                {#if r.privileged}<span class="pill danger">privileged</span>{/if}
                                {#if r.group}<div class="muted">{r.group}</div>{/if}
                            </td>
                            <td>
                                {#each r.access as t (t)}
                                    {@const [target = t, iface] = t.split(':')}
                                    <div>
                                        {@render link(target)}<span class="muted">{iface ? ':' + iface : ''}</span>
                                    </div>
                                {/each}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
            {#if profile.level}
                <h3>Required baseline: {profile.level.replace('-', ' ')}</h3>
                {#if profile.levelWhy}<p class="small muted">because {profile.levelWhy}</p>{/if}
                <div class="pills">
                    {#each profile.required as c (c)}
                        {@const ok = profile.controls.includes(c)}
                        <span
                            class="pill {ok ? 'ok-pill' : 'danger'}"
                            title={ok ? 'enforced' : 'required but not enforced yet'}
                        >
                            {ok ? '✓' : '✗'}
                            {c}
                        </span>
                    {/each}
                </div>
            {/if}
            {#if profile.software.length > 0}<p class="small">software: {profile.software.join(', ')}</p>{/if}
            {#if profile.elements.length > 1}
                <p class="small">
                    networks:
                    {#each profile.elements as x, i (x)}{i > 0 ? ', ' : ''}{@render link(x)}{/each}
                </p>
            {/if}
        {/if}
        {#if e.cia}
            <h3>Protection needs</h3>
            <CiaTable cia={e.cia} a={base} />
            {#if e.redundancy}<p class="small muted">redundancy: {e.redundancy}</p>{/if}
        {/if}
        {#if hosted}
            <h3>Runs ({hosted.length})</h3>
            {#each hosted as h (h.id)}
                <div class="aspect-line">
                    <span class="html-tile small-tile" style:background={kindColor(h.kind)}>
                        <Icon fallback={KIND_ICON[h.kind]} size={11} color="#fff" />
                    </span>
                    {h.name}
                    {#each h.systems as sid (sid)}
                        <span class="dot" style:background={systems.get(sid)?.color} title={systems.get(sid)?.name}
                        ></span>
                    {/each}
                </div>
            {/each}
        {/if}
        {#if e.description}<p>{e.description}</p>{/if}
        <dl>
            <dt>id</dt>
            <dd><code>{e.id}</code></dd>
            {#if e.tech}<dt>tech</dt>
                <dd>{e.tech}</dd>{/if}
            {#if e.owner}<dt>owner</dt>
                <dd>{e.owner}</dd>{/if}
            {@render vendorRows(e)}
            <dt>zone</dt>
            <dd>
                {#if netZone}
                    <!-- from the model as written: a derived view (locations) may have moved the element into another box -->
                    {#each baseIx.zoneChain(netZone).reverse() as zid, i (zid)}{i > 0
                            ? ' › '
                            : ''}{#if ix.zone.has(zid)}{@render link(zid)}{:else}{baseIx.name(zid)}{/if}{/each}
                {:else}
                    <span class="muted">none</span>
                {/if}
            </dd>
            {#if place.length > 0}
                <dt>location</dt>
                <dd>{place.map((l) => l.name).join(' › ')}</dd>
            {/if}
            {#if parents.length > 0}
                <dt>runs on</dt>
                <dd>
                    {#each parents as p, i (p)}{i > 0 ? ' › ' : ''}{@render link(p)}{/each}
                </dd>
            {/if}
            {#if e.ips.length > 0}
                <dt>IP</dt>
                <dd>
                    {#each e.ips as c (c)}<code>{c}</code>
                    {/each}
                </dd>
            {/if}
            {#if children.length > 0}
                <dt>hosts</dt>
                <dd>
                    {#each children as c, i (c.id)}{i > 0 ? ', ' : ''}{@render link(c.id)}{/each}
                </dd>
            {/if}
            <dt>defined in</dt>
            <dd class="muted">{where(e.source)}</dd>
        </dl>
        {#if Object.keys(e.links).length > 0}
            <div class="links">
                {#each Object.entries(e.links) as [k, v] (k)}
                    <a href={v} target="_blank" rel="noreferrer">{k} ↗</a>
                {/each}
            </div>
        {/if}
        {#if asp.length}
            <h3>Cross-cutting</h3>
            {#each asp as a (a.id)}
                <div class="aspect-line">
                    <button
                        class="link"
                        onclick={() => {
                            onfocusaspect(a.id);
                        }}
                    >
                        <span class="html-tile small-tile" style:background={a.color}>
                            <Icon name={a.icon} fallback="layers" size={12} color="#fff" />
                        </span>
                        {a.name}
                    </button>
                    {#if a.target === e.id}
                        <span class="muted small">provides this for {a.members.length} elements</span>
                    {:else if a.gaps.includes(e.id)}
                        <span class="danger-text small">✗ gap – expected but not covered</span>
                    {:else}
                        <span class="ok-text small">✓ covered</span>
                    {/if}
                </div>
            {/each}
        {/if}
        {#if fs.length > 0}
            <h3>Findings ({fs.length})</h3>
            <FindingList findings={fs} {risks} />
        {/if}
        {#if e.interfaces.length > 0}
            <h3>Interfaces</h3>
            <table class="tbl">
                <tbody>
                    {#each e.interfaces as i (i.id)}
                        {@const ex = EXPOSURE_STYLE[i.exposure]}
                        {@const r = reach.filter((x) => x.interfaceId === `${e.id}:${i.id}`)}
                        <tr>
                            <td>
                                <b>{i.name}</b>
                                {#if i.aspect}<div class="muted small">added by aspect {i.aspect}</div>{/if}
                                <div class="muted">{i.protocol}/{formatPorts(i.ports)} {i.app ?? ''}</div>
                                {#if i.endpoint}<div class="muted">{i.endpoint}</div>{/if}
                            </td>
                            <td>
                                <span class="pill" style:color={readable(ex.color)} style:border-color={ex.color}>
                                    {ex.icon}
                                    {ex.label}
                                </span>
                                <div class="muted small">
                                    {r.length === 0 ? 'no firewall rule opens it' : 'open for: '}
                                    {#each r as x (x.ruleId)}
                                        <div class={x.fromUntrusted ? 'danger-text' : ''}>
                                            {x.sources.join(', ')} <code>{x.ruleId}</code>
                                        </div>
                                    {/each}
                                </div>
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        {/if}
        <h3>Outgoing ({outgoing.length})</h3>
        {#each outgoing as c (c.id)}{@render connectionCard(c, true)}{/each}
        <h3>Incoming ({incoming.length})</h3>
        {#each incoming as c (c.id)}{@render connectionCard(c, true)}{/each}
        {@render metaTable(e.meta)}
    {/if}
</aside>
