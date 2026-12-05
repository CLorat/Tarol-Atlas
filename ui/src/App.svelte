<!--
  @component
  Tarol Atlas: the landscape as diagrams, with findings, risks and the attack surface (the prototype's App.tsx, on the
  server's API). State that is worth sharing lives in the URL (view, focus, selection, search, attack surface).
-->
<script lang="ts">
    import { readable } from './lib/view/contrast';
    import type { AuthState } from './lib/auth';
    import { ThemeRoot } from '@clorat/tarol-design';
    import type { ElkNode } from 'elkjs/lib/elk-api';
    import {
        landscapeInfo,
        loadExample,
        revisions,
        view as fetchView,
        type LandscapeInfo,
        type ViewKind,
    } from './lib/api';
    import { LandscapeIndex } from './lib/model/landscape-index';
    import type {
        Analysis,
        CiaDim,
        ConnectionType,
        Finding,
        LocationLevel,
        Risk,
        Severity,
        Vendor,
    } from './lib/model/types';
    import { LEVEL_LABEL, LEVELS, locationCollapsed, locationView } from './lib/view/locations';
    import AccessPanel from './lib/view/AccessPanel.svelte';
    import AspectsPanel from './lib/view/AspectsPanel.svelte';
    import AppPage from './lib/view/AppPage.svelte';
    import Canvas from './lib/view/Canvas.svelte';
    import type { CanvasApi, Selection } from './lib/view/canvas';
    import { toggled, without, withEntry } from './lib/immutable';
    import {
        DISPLAY_LABEL,
        loadDisplay,
        PRESETS,
        presetOf,
        saveDisplay,
        type DetailLevel,
        type Display,
    } from './lib/view/display';
    import FindingList from './lib/view/FindingList.svelte';
    import type { FlowFilter } from './lib/view/flows';
    import FlowsPanel from './lib/view/FlowsPanel.svelte';
    import {
        defaultCollapsed,
        emphasis as computeEmphasis,
        focusSet as computeFocusSet,
        focusTargets,
        indexFindings,
        levelCollapsed,
        systemGroups,
        tintBy,
    } from './lib/view/focus';
    import {
        ancestors,
        aspectBadges,
        buildEdges,
        buildTree,
        isLargeGraph,
        layout,
        representative,
        visibleElements,
        type SystemFilter,
        type ViewState,
    } from './lib/view/graph';
    import { WorkerLayout } from './lib/view/elk-engine';
    import Icon from './lib/view/Icon.svelte';
    import LegendPanel from './lib/view/LegendPanel.svelte';
    import RisksPanel from './lib/view/RisksPanel.svelte';
    import Sidebar from './lib/view/Sidebar.svelte';
    import SystemsPanel from './lib/view/SystemsPanel.svelte';
    import VendorsPanel from './lib/view/VendorsPanel.svelte';
    import { vendorFindings } from './lib/view/vendors';
    import { CONNECTION_LABEL, SEVERITY_COLOR, SEVERITY_ICON } from './lib/view/theme';
    import { exportSvg } from './lib/view/svg-export';
    import {
        discardDraft,
        draftEvents,
        draftPresence,
        getDraft,
        type Draft,
        type DraftEvent,
        type PresentUser,
        type SourceLocation,
    } from './lib/drafts';
    import ImpactPanel from './lib/edit/ImpactPanel.svelte';
    import ItemEditor from './lib/edit/ItemEditor.svelte';
    import SessionBar from './lib/edit/SessionBar.svelte';
    import SessionsPanel from './lib/edit/SessionsPanel.svelte';
    import SubmitDialog from './lib/edit/SubmitDialog.svelte';

    type Bottom = 'checks' | 'flows' | 'risks' | 'vendors' | 'impact' | null;
    const ALL_TYPES = Object.keys(CONNECTION_LABEL) as ConnectionType[];

    // ------------------------------------------------------------------ who is logged in (Root.svelte)
    let { auth }: { auth: Extract<AuthState, { kind: 'ready' }> } = $props();
    const user = $derived(auth.info.user ?? null);
    const initials = (name: string): string =>
        name
            .split(/\s+/)
            .map((w) => w[0] ?? '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
    /** Editing needs the editor role and a repository source (ADR-003 §1). */
    const canEdit = $derived(auth.info.editing && auth.info.roles.includes('editor'));

    // ------------------------------------------------------------------ the URL (deep links)
    const url = new URL(location.href);
    const param = (k: string) => url.searchParams.get(k);
    /** The server's views, and the locations view the browser builds from the network view. */
    type Mode = ViewKind | 'locations';
    const initialView: Mode =
        (['network', 'systems', 'servers', 'locations'] as const).find((v) => v === param('view')) ?? 'network';

    // ------------------------------------------------------------------ data
    let info = $state.raw<LandscapeInfo | null>(null);
    /** The landscape could not be read: why, and the request id to quote. */
    let failure = $state.raw<{ code: string; detail?: string | undefined; requestId?: string | undefined } | null>(
        null,
    );
    let base = $state.raw<Analysis | null>(null);
    /** Derived views, by `kind:open`. */
    let views = $state.raw(new Map<string, Analysis>());
    let revision = $state<string | null>(null);
    let live = $state<'connecting' | 'open' | 'offline'>('connecting');
    let loadingExample = $state(false);

    // ------------------------------------------------------------------ the edit session (ADR-003 §2)
    /** The session shown instead of main; null: main. */
    let session = $state.raw<Draft | null>(null);
    const sessionId = $derived(session?.id ?? null);
    /** The session's last live update (the code editor reloads files from it). */
    let sessionEvent = $state.raw<DraftEvent | null>(null);
    let showCode = $state(false);
    let codeAt = $state.raw<SourceLocation | null>(null);
    let showSubmit = $state(false);
    const sessionReadOnly = $derived(
        !session || !canEdit || session.status === 'merged' || session.status === 'discarded',
    );

    // ------------------------------------------------------------------ view state
    let viewMode = $state<Mode>(initialView);
    /** Locations view: the deepest level drawn as a box. */
    let depth = $state<LocationLevel>(LEVELS.find((l) => l === param('depth')) ?? 'room');
    /** The app page (a system as a page, `?page=apps&app=<id>`) instead of the diagram. */
    let page = $state<'diagram' | 'apps'>(param('page') === 'apps' ? 'apps' : 'diagram');
    let appId = $state<string | null>(param('app'));
    let systemFocus = $state<string | null>(param('focus'));
    let aspectFocus = $state<string | null>(param('aspect'));
    let bottom = $state<Bottom>(initialView === 'servers' ? 'flows' : null);
    let display = $state.raw<Display>(loadDisplay());
    let showDisplay = $state(false);
    let showAccepted = $state(false);
    let ciaColor = $state<CiaDim | null>(null);
    let flowFilter = $state<FlowFilter>('all');
    let showSystems = $state(initialView !== 'servers');
    let showAccess = $state(false);
    let showAspects = $state(false);
    let showLegend = $state(false);
    let showSessions = $state(false);
    let collapsed = $state.raw(new Set<string>());
    let types = $state.raw(new Set<ConnectionType>(ALL_TYPES));
    let direction = $state<'RIGHT' | 'DOWN'>('RIGHT');
    let filter = $state.raw<SystemFilter>({ hidden: new Set(), only: new Set(), neighbours: true, showHidden: false });
    const selected = param('select');
    let selection = $state.raw<Selection>(selected ? { kind: 'node', id: selected } : null);
    let exposure = $state(param('exposure') === '1');
    let query = $state(param('q') ?? '');
    let elk = $state.raw<ElkNode | null>(null);
    let layoutNote = $state('');
    const engine = new WorkerLayout();
    let layoutBusy = $state(false);
    let layoutError = $state<string | null>(null);
    let sevFilter = $state.raw(new Set<Severity>(['error', 'warning']));
    let pendingFocus = $state<string | null>(selected);
    let aspectsOn = $state.raw(new Set<string>());
    let canvas = $state<CanvasApi>();
    let help = $state<HTMLDialogElement>();
    let search = $state<HTMLInputElement>();
    /** Set when the model's defaults (direction, detail, hidden systems) were applied for this landscape. */
    let defaultsFor: string | null = null;

    const openSystem = $derived(
        viewMode === 'systems' && systemFocus && base?.landscape.systems.some((s) => s.id === systemFocus)
            ? systemFocus
            : null,
    );
    const viewKey = $derived(viewMode === 'network' ? 'network:' : `${viewMode}:${openSystem ?? ''}`);
    const located = $derived(viewMode === 'locations' && base ? locationView(base, depth) : null);
    const analysis = $derived(
        viewMode === 'network' ? base : viewMode === 'locations' ? located : (views.get(viewKey) ?? null),
    );

    async function loadInfo(): Promise<void> {
        const r = await landscapeInfo();
        if (r.ok) {
            info = r.value;
            failure = null;
        } else if (r.violation.kind === 'error') {
            failure = { code: r.violation.code, detail: r.violation.detail, requestId: r.requestId };
        }
    }

    /** Loads a view (network = the model as written); a failure is shown, the last good data stays. */
    async function load(kind: ViewKind, open: string | null): Promise<Analysis | null> {
        const r = await fetchView(kind, open, session?.id);
        if (!r.ok) {
            if (r.violation.kind === 'error')
                failure = { code: r.violation.code, detail: r.violation.detail, requestId: r.requestId };
            return null;
        }
        failure = null;
        if (kind === 'network') {
            if (r.value !== base) base = r.value;
        } else {
            const key = `${kind}:${open ?? ''}`;
            if (views.get(key) !== r.value) views = withEntry(views, key, r.value);
        }
        return r.value;
    }

    /** A new revision: everything is read again (the client's ETag cache makes unchanged reads cheap). */
    async function reload(): Promise<void> {
        await loadInfo();
        if (!info?.configured || !info.revision) return;
        views = new Map();
        const a = await load('network', null);
        if (a) applyDefaults(a);
        if (viewMode !== 'network' && viewMode !== 'locations') await load(viewMode, openSystem);
    }

    /** The model's viewer defaults, once per landscape (a reload keeps what the user changed). */
    function applyDefaults(a: Analysis): void {
        const key = a.landscape.title + (info?.source ?? '');
        if (defaultsFor === key) return;
        defaultsFor = key;
        display = loadDisplay(a.landscape.diagram.detail);
        direction = a.landscape.diagram.direction === 'down' ? 'DOWN' : 'RIGHT';
        filter = { ...filter, hidden: new Set(a.landscape.systems.filter((s) => s.hidden).map((s) => s.id)) };
        if (viewMode === 'network') collapsed = defaultCollapsed(a);
        else if (viewMode === 'servers') collapsed = new Set();
        else if (viewMode === 'locations') collapsed = locationCollapsed(locationView(a, depth));
    }

    $effect(() => {
        return revisions(
            (rev) => {
                if (rev !== revision) {
                    revision = rev;
                    if (!session) void reload(); // a session follows its own updates (it is rebased when main moves)
                }
            },
            (open) => {
                live = open ? 'open' : 'offline';
                if (!open) void loadInfo();
            },
        );
    });
    $effect(() => {
        void loadInfo().then(() => {
            if (info && !info.configured) live = 'open';
        });
    });

    /** Shows a session (or main again): the views are read anew from it. */
    function showSession(d: Draft | null): void {
        session = d;
        sessionEvent = null;
        showCode = false;
        showSubmit = false;
        if (bottom === 'impact') bottom = null;
        views = new Map();
        void reload();
    }

    async function refreshSession(): Promise<void> {
        const id = session?.id;
        if (!id) return;
        const r = await getDraft(id);
        if (r.ok && session?.id === id) session = r.value;
    }

    // a deep link to a session
    const linkedDraft = param('draft');
    if (linkedDraft) {
        void getDraft(linkedDraft).then((r) => {
            if (r.ok) showSession(r.value);
        });
    }

    // live updates of the session (Tarol's application events); following them is being present in it
    $effect(() => {
        const id = sessionId;
        if (!id) return;
        const changedLately = (): void => {
            void refreshSession();
            views = new Map();
            void reload();
        };
        return draftEvents(
            id,
            (e) => {
                sessionEvent = e;
                if (e.type === 'status' && e.status === 'discarded')
                    showSession(null); // discarded by someone: main again
                else if (e.type === 'changed') changedLately();
                else void refreshSession();
            },
            changedLately, // the connection was lost: what happened meanwhile is not replayed
        );
    });
    let present = $state.raw<PresentUser[]>([]);
    $effect(() => {
        const id = sessionId;
        present = [];
        if (!id) return;
        return draftPresence(id, (users) => {
            present = users;
        });
    });

    async function discard(): Promise<void> {
        if (!session || !confirm(`Discard “${session.title}”? Its branch is deleted; this cannot be undone.`)) return;
        const r = await discardDraft(session.id);
        if (r.ok) showSession(null);
        else alert(r.problem.detail ?? 'The session could not be discarded.');
    }

    /** What the edit form edits for the selection: an element or zone by path, a single connection by its line. */
    function editTarget(sel: Selection): { path: string } | { file: string; line: number } | null {
        if (!sel || !ix) return null;
        if (sel.kind === 'node') {
            if (ix.el.has(sel.id)) return { path: `element:${sel.id}` };
            if (ix.zone.has(sel.id)) return { path: `zone:${sel.id}` };
            return null;
        }
        const c = edgeMap.get(sel.id)?.connections;
        const one = c?.length === 1 ? c[0] : undefined;
        return one?.source.line && !one.aspect ? { file: one.source.file, line: one.source.line } : null;
    }

    // the systems view of the open system: load it, then close every box but the open one (C4: zoom into a system)
    let systemsCollapseFor = $state<string | null | undefined>(
        initialView === 'systems' ? (param('focus') ?? null) : undefined,
    );
    $effect(() => {
        if (!base || viewMode === 'network' || viewMode === 'locations' || views.has(viewKey)) return;
        const kind = viewMode;
        const open = openSystem;
        void load(kind, open);
    });
    $effect(() => {
        const a = analysis;
        if (viewMode !== 'systems' || !a || systemsCollapseFor === undefined) return;
        collapsed = systemGroups(a, openSystem);
        systemsCollapseFor = undefined;
        requestRefit();
    });

    // ------------------------------------------------------------------ derived diagram
    const ix = $derived(analysis ? new LandscapeIndex(analysis.landscape) : null);
    const focusKey = $derived(display.isolate ? (systemFocus ?? (aspectFocus ? `aspect:${aspectFocus}` : null)) : null);
    const focus = $derived(analysis ? computeFocusSet(analysis, focusKey) : null);
    const visible = $derived(analysis ? visibleElements(analysis, { ...filter, focus }) : null);
    const tree = $derived(analysis ? buildTree(analysis, visible) : null);
    const viewState = $derived<ViewState>({
        collapsed,
        types,
        direction,
        aspects: aspectsOn,
        ...(base?.landscape.diagram.spacing ? { spacing: base.landscape.diagram.spacing } : {}),
        interfaces: display.interfaces,
        edgeLabels: display.edgeLabels,
        aspectBadges: display.aspectBadges,
    });
    const edges = $derived(analysis && tree ? buildEdges(analysis, tree, viewState) : []);
    const edgeMap = $derived(new Map(edges.map((e) => [e.id, e])));
    const badges = $derived(analysis ? aspectBadges(analysis) : new Map());
    const findings = $derived(indexFindings(analysis?.findings ?? []));

    $effect(() => {
        const a = analysis;
        const t = tree;
        const v = viewState;
        const es = edges;
        if (!a || !t) return;
        let cancelled = false;
        layoutBusy = true;
        const started = performance.now();
        layout(engine, a, t, v, es)
            .then((r) => {
                if (cancelled) return;
                elk = r.graph;
                layoutNote = [
                    isLargeGraph(es) ? 'Large diagram: quick layout, labels only on selected edges' : '',
                    r.freePorts ? 'edges end anywhere on a box (ELK could not place them at the interfaces)' : '',
                ]
                    .filter(Boolean)
                    .join(' · ');
                layoutError = null;
                lastLayoutMs = Math.round(performance.now() - started);
            })
            .catch((e: unknown) => {
                if (!cancelled) layoutError = e instanceof Error ? e.message : String(e);
            })
            .finally(() => {
                if (!cancelled) layoutBusy = false;
            });
        return () => {
            if (!cancelled && layoutBusy) engine.abort();
            cancelled = true;
        };
    });
    /** How long the last layout took (shown in the status, read by the performance test). */
    let lastLayoutMs = $state<number | null>(null);

    // re-fit once the *next* layout is there (the current one is still the old picture)
    let refitAfter: ElkNode | null | undefined = undefined;
    function requestRefit(): void {
        refitAfter = elk;
    }
    $effect(() => {
        const e = elk;
        if (e && refitAfter !== undefined && e !== refitAfter) {
            refitAfter = undefined;
            canvas?.fit();
        }
    });
    $effect(() => {
        const e = elk;
        const id = pendingFocus;
        if (e && id) {
            canvas?.focus(id);
            pendingFocus = null;
        }
    });

    const emph = $derived(
        analysis && ix && tree
            ? computeEmphasis({
                  analysis,
                  ix,
                  tree,
                  collapsed,
                  edges,
                  edgeMap,
                  query,
                  selection,
                  systemFocus,
                  aspectFocus,
                  exposure,
                  types,
                  aspectsOn,
              })
            : {},
    );
    const tint = $derived.by(() => {
        const dim = ciaColor;
        if (!dim || !analysis) return new Map<string, string>();
        return tintBy(analysis, dim);
    });

    // ------------------------------------------------------------------ deep links
    $effect(() => {
        const u = new URL(location.href);
        const set = (k: string, v: string | null) => {
            if (v) u.searchParams.set(k, v);
            else u.searchParams.delete(k);
        };
        set('view', viewMode === 'network' ? null : viewMode);
        set('depth', viewMode === 'locations' && depth !== 'room' ? depth : null);
        set('page', page === 'apps' ? 'apps' : null);
        set('app', page === 'apps' ? appId : null);
        set('focus', systemFocus);
        set('aspect', aspectFocus);
        set('select', selection?.kind === 'node' ? selection.id : null);
        set('q', query.trim() || null);
        set('exposure', exposure ? '1' : null);
        set('draft', sessionId);
        if (u.href !== location.href) history.replaceState(null, '', u);
    });

    // ------------------------------------------------------------------ actions
    function updateDisplay(d: Display | null): void {
        saveDisplay(d);
        const next = d ?? loadDisplay(base?.landscape.diagram.detail);
        // ports and labels change the box sizes → the layout is rebuilt; fit it once it is there
        if (next.interfaces !== display.interfaces || next.edgeLabels !== display.edgeLabels) requestRefit();
        display = next;
    }
    const isSystemId = (id: string | null): id is string => !!id && !!base?.landscape.systems.some((s) => s.id === id);

    function switchView(v: Mode): void {
        page = 'diagram';
        if (v === viewMode || !base) return;
        viewMode = v;
        if (v === 'systems') systemsCollapseFor = isSystemId(systemFocus) ? systemFocus : null;
        else
            collapsed =
                v === 'network'
                    ? defaultCollapsed(base)
                    : v === 'locations'
                      ? locationCollapsed(locationView(base, depth))
                      : new Set();
        requestRefit();
        selection = null;
        aspectFocus = null;
        // each view opens the panels that matter for it
        showSystems = v !== 'servers';
        if (v === 'servers') bottom = 'flows';
        else if (bottom === 'flows') bottom = 'checks';
    }

    function focusSystem(id: string | null): void {
        const t0 = tree;
        if (!analysis || !t0) return;
        systemFocus = id;
        aspectFocus = null;
        selection = null;
        const t = focusTargets(analysis, id);
        if (viewMode === 'systems') {
            // drill in: open this system (and what it shares), close the others
            systemsCollapseFor = isSystemId(id) ? id : null;
            requestRefit();
        } else if (display.isolate) {
            requestRefit(); // the diagram is rebuilt with only these parts – fit once it is there
        } else if (t.members.length) {
            const groups = analysis.landscape.zones
                .filter((z) => z.display?.systems.some((s) => t.systems.includes(s)))
                .map((z) => z.id);
            const ids = t.members.filter((m) => t0.has(m)).map((m) => representative(t0, collapsed, m));
            canvas?.focusMany([...groups, ...ids]);
        }
    }

    function focusAspect(id: string | null): void {
        systemFocus = null;
        aspectFocus = id;
        selection = null;
        if (id) aspectsOn = new Set([...aspectsOn, id]);
        if (display.isolate) requestRefit();
    }

    /** Locations view: how deep the boxes go (site … rack); the hardware moves up into the deepest one shown. */
    function setDepth(d: LocationLevel): void {
        depth = d;
        if (base) collapsed = locationCollapsed(locationView(base, d));
        requestRefit();
    }

    function toggle(id: string): void {
        collapsed = toggled(collapsed, id);
    }

    function setLevel(level: 'zones' | 'systems' | 'all'): void {
        if (!tree) return;
        if (viewMode === 'systems' && level === 'zones' && systemFocus) {
            focusSystem(null); // back to the overview
            return;
        }
        collapsed = levelCollapsed(tree, level);
        requestRefit();
    }

    /** In the systems view a click on a closed system opens it (C4: zoom into the system). */
    function selectNode(sel: Selection): void {
        const z =
            sel?.kind === 'node' && viewMode === 'systems' && collapsed.has(sel.id)
                ? analysis?.landscape.zones.find((x) => x.id === sel.id)
                : undefined;
        if (z?.display?.systems.length === 1) {
            focusSystem(z.display.systems[0] ?? null); // drill in; a second click shows the details
            return;
        } else if (z) {
            toggle(z.id);
            requestRefit();
        }
        selection = sel;
    }

    /** From the app page: an element in the network diagram. */
    function showInNetwork(id: string): void {
        systemFocus = null;
        aspectFocus = null;
        switchView('network');
        focusOn(id);
    }

    /** From the app page: the system opened in the systems diagram. */
    function showSystem(id: string): void {
        if (viewMode === 'systems') {
            page = 'diagram';
            focusSystem(id);
            return;
        }
        systemFocus = id;
        switchView('systems');
    }

    function focusOn(id: string): void {
        if (!tree?.has(id)) return;
        const anc = ancestors(tree, id);
        if (anc.some((a) => collapsed.has(a))) collapsed = new Set([...collapsed].filter((c) => !anc.includes(c)));
        selection = { kind: 'node', id };
        pendingFocus = id;
    }

    function onFinding(f: Finding): void {
        const t0 = tree;
        if (!analysis || !t0) return;
        const asp = f.refs.find((r) => r.startsWith('aspect:'));
        if (asp) {
            focusAspect(asp.slice(7));
            const el = f.refs.find((r) => t0.has(r));
            if (el) pendingFocus = el;
            return;
        }
        const conns = new Map(analysis.landscape.connections.map((c) => [c.id, c]));
        const conn = f.refs.map((r) => conns.get(r)).find((c) => c !== undefined);
        if (conn) {
            const e = edges.find((x) => x.connections.includes(conn));
            if (e) {
                selection = { kind: 'edge', id: e.id };
                pendingFocus = e.target;
                return;
            }
        }
        const node = f.refs.find((r) => t0.has(r));
        if (node) focusOn(node);
    }

    function toggleSystem(kind: 'hidden' | 'only', id: string): void {
        const set = toggled(filter[kind], id);
        const other = without(filter[kind === 'hidden' ? 'only' : 'hidden'], id);
        filter = kind === 'hidden' ? { ...filter, hidden: set, only: other } : { ...filter, only: set, hidden: other };
        requestRefit();
    }
    function resetFilter(): void {
        filter = { ...filter, hidden: new Set(), only: new Set(), showHidden: false };
        requestRefit();
    }
    function setFilter(f: SystemFilter): void {
        filter = f;
        requestRefit();
    }

    function clearFocus(): void {
        focusSystem(null);
        focusAspect(null);
    }

    async function startExample(): Promise<void> {
        loadingExample = true;
        const r = await loadExample();
        loadingExample = false;
        if (!r.ok && r.violation.kind === 'error')
            failure = { code: r.violation.code, detail: r.violation.detail, requestId: r.requestId };
        await loadInfo();
    }

    function onKey(e: KeyboardEvent): void {
        const target = e.target as HTMLElement | null;
        // the code editor is contenteditable: its keys are text, Escape closes its own popups
        const typing =
            target?.tagName === 'INPUT' ||
            target?.tagName === 'SELECT' ||
            target?.tagName === 'TEXTAREA' ||
            target?.isContentEditable === true;
        if (e.key === 'Escape' && target?.isContentEditable) return;
        if (e.key === 'Escape') {
            if (help?.open) return; // the dialog closes itself
            selection = null;
            query = '';
            aspectFocus = null;
            systemFocus = null;
            showDisplay = false;
            target?.blur();
            return;
        }
        if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
        const keys: Record<string, () => void> = {
            f: () => canvas?.fit(),
            '/': () => search?.focus(),
            '+': () => canvas?.zoom(1.25),
            '=': () => canvas?.zoom(1.25),
            '-': () => canvas?.zoom(1 / 1.25),
            '1': () => {
                switchView('network');
            },
            '2': () => {
                switchView('systems');
            },
            '3': () => {
                switchView('servers');
            },
            '4': () => {
                switchView('locations');
            },
            '5': () => {
                page = 'apps';
            },
            a: () => {
                exposure = !exposure;
            },
            c: () => {
                bottom = bottom === 'checks' ? null : 'checks';
            },
            r: () => {
                if (base?.landscape.risks.length) bottom = bottom === 'risks' ? null : 'risks';
            },
            v: () => {
                if (base?.landscape.vendors?.length) bottom = bottom === 'vendors' ? null : 'vendors';
            },
            '?': () => help?.showModal(),
            ArrowLeft: () => canvas?.pan(80, 0),
            ArrowRight: () => canvas?.pan(-80, 0),
            ArrowUp: () => canvas?.pan(0, 80),
            ArrowDown: () => canvas?.pan(0, -80),
        };
        const act = keys[e.key];
        // arrows move the view only when no node has the focus (a focused node keeps the browser's behaviour)
        if (!act || (e.key.startsWith('Arrow') && target?.closest('.node'))) return;
        e.preventDefault();
        act();
    }

    // ------------------------------------------------------------------ counts for the toolbar
    const visibleFindings = $derived(
        (analysis?.findings ?? []).filter((f) => sevFilter.has(f.severity) && (showAccepted || !f.accepted)),
    );
    const acceptedCount = $derived((analysis?.findings ?? []).filter((f) => f.accepted).length);
    const vendorIssues = $derived(base ? [...vendorFindings(base).values()].reduce((n, fs) => n + fs.length, 0) : 0);
    const openRisks = $derived(base?.landscape.risks.filter((r) => !r.accepted && r.status !== 'closed').length ?? 0);
    const riskMap = $derived(new Map<string, Risk>(base?.landscape.risks.map((r) => [r.id, r]) ?? []));
    const markedHidden = $derived(base?.landscape.elements.filter((e) => e.layout?.hidden).length ?? 0);
    const filterActive = $derived(filter.only.size > 0 || filter.hidden.size > 0 || filter.showHidden);
    const preset = $derived(presetOf(display));
    const sysName = (id: string) => base?.landscape.systems.find((x) => x.id === id)?.name ?? id;
    function focusLabel(key: string): string {
        const [kind = '', ...rest] = key.split(':');
        const id = rest.join(':');
        const L = base?.landscape;
        if (!rest.length || !L) return sysName(key);
        if (kind === 'process') return L.processes.find((x) => x.id === id)?.name ?? id;
        if (kind === 'role') return `role ${L.roles.find((x) => x.id === id)?.name ?? id}`;
        if (kind === 'profile') return L.profiles.find((x) => x.id === id)?.name ?? id;
        if (kind === 'risk') return `risk ${id}`;
        if (kind === 'vendor') return `vendor ${L.vendors?.find((x) => x.id === id)?.name ?? id}`;
        if (kind === 'aspect') return L.aspects.find((x) => x.id === id)?.name ?? id;
        if (kind === 'els') return 'the affected elements';
        return id;
    }
    const leftOpen = $derived(showSystems || showAccess || showAspects || showLegend || showSessions);
    const statusText = $derived(
        live === 'offline'
            ? 'Server not reachable – showing the last state'
            : info?.loadError
              ? 'The last change could not be loaded – showing the last good state'
              : info?.revision
                ? `Revision ${info.revision}${info.loadedAt ? ` · loaded ${new Date(info.loadedAt).toLocaleTimeString()}` : ''}`
                : '',
    );
</script>

<svelte:window onkeydown={onKey} />

{#snippet itemEditor()}
    {@const target = editTarget(selection)}
    {#if session && base && target}
        <ItemEditor
            draft={session}
            {target}
            {base}
            readOnly={sessionReadOnly}
            onedited={(d: Draft) => {
                session = d;
            }}
            ondeleted={() => {
                selection = null;
            }}
            onsource={(file: string, line: number) => {
                codeAt = { file, line, column: 1 };
                showCode = true;
            }}
        />
    {/if}
{/snippet}

<ThemeRoot theme="light">
    <div class="app">
        {#if !info && !failure}
            <div class="center-card" aria-busy="true"><p class="muted">Loading…</p></div>
        {:else if info && !info.configured}
            <!-- onboarding: nothing to show yet -->
            <div class="center-card">
                <div class="card">
                    <h1>Welcome to Tarol Atlas</h1>
                    <p>
                        Tarol Atlas shows an IT landscape described as code: zones, hosts, services, connections,
                        firewall rules, systems and risks, in <code>.atlas</code> files in a folder or a git repository. It
                        checks them and draws them as diagrams.
                    </p>
                    <p>No landscape source is configured yet. Point the server at one, then restart it:</p>
                    <pre>Atlas__Source__Path=/srv/landscape            # a folder (watched)
Atlas__Source__Repository=https://git…/landscape.git   # or a git repository</pre>
                    <p class="small muted">
                        See the operating guide (<code>docs/operating.md</code>) for all settings.
                    </p>
                    {#if info.exampleAvailable}
                        <p>Or look around in the bundled example first:</p>
                        <button class="primary" onclick={startExample} disabled={loadingExample}>
                            {loadingExample ? 'Loading the example…' : 'Open the example landscape'}
                        </button>
                    {/if}
                </div>
            </div>
        {:else if !analysis || !base || !ix || !tree}
            <div class="center-card">
                {#if failure && !base}
                    <div class="card" role="alert">
                        <h1>The landscape cannot be shown</h1>
                        <p>{failure.detail ?? failure.code}</p>
                        <p class="small muted">
                            {failure.code}{failure.requestId ? ` · request ${failure.requestId}` : ''} · it is loaded again
                            as soon as the source changes.
                        </p>
                        <button class="primary" onclick={reload}>Try again</button>
                    </div>
                {:else}
                    <p class="muted" aria-busy="true">Loading the landscape…</p>
                {/if}
            </div>
        {:else}
            {@const l = analysis.landscape}
            <header class="toolbar">
                <div class="title">
                    <b title={l.title}>{l.title}</b>
                    <span class="muted small status">
                        <span
                            class="status-dot"
                            class:stale={!!info?.loadError}
                            class:offline={live === 'offline'}
                            title={statusText}
                        ></span>
                        {l.elements.length} elements · {l.connections.length} connections · {l.firewall.length} rules
                    </span>
                </div>
                <label class="sr-only" for="search">Search</label>
                <input
                    bind:this={search}
                    class="search"
                    placeholder="Search name, tag, tech, IP…  (/)"
                    bind:value={query}
                    id="search"
                    type="search"
                    autocomplete="off"
                />
                <div class="group views" role="group" aria-label="View">
                    <button
                        class:active={page === 'diagram' && viewMode === 'network'}
                        aria-pressed={page === 'diagram' && viewMode === 'network'}
                        onclick={() => {
                            switchView('network');
                        }}
                        title="Where everything runs: zones / VLANs, hosts, components (1)"
                    >
                        <Icon name="network" size={14} /> <span class="short-label">Network</span>
                    </button>
                    <button
                        class:active={page === 'diagram' && viewMode === 'systems'}
                        aria-pressed={page === 'diagram' && viewMode === 'systems'}
                        onclick={() => {
                            switchView('systems');
                        }}
                        title="Logical: systems and their components, shared parts in their own box (2)"
                    >
                        <Icon name="layout-grid" size={14} /> <span class="short-label">Systems</span>
                    </button>
                    <button
                        class:active={page === 'diagram' && viewMode === 'servers'}
                        aria-pressed={page === 'diagram' && viewMode === 'servers'}
                        onclick={() => {
                            switchView('servers');
                        }}
                        title="Server-to-server traffic and the firewall rules it needs (3)"
                    >
                        <Icon name="server" size={14} /> <span class="short-label">Servers</span>
                    </button>
                    <button
                        class:active={page === 'diagram' && viewMode === 'locations'}
                        aria-pressed={page === 'diagram' && viewMode === 'locations'}
                        onclick={() => {
                            switchView('locations');
                        }}
                        title="Physical: hardware by site, building, floor, room and rack (4)"
                    >
                        <Icon name="map-pin" size={14} /> <span class="short-label">Locations</span>
                    </button>
                    <button
                        class:active={page === 'apps'}
                        aria-pressed={page === 'apps'}
                        onclick={() => {
                            page = 'apps';
                        }}
                        title="Each app as a page: its parts, where they run, every connection and its firewall rule (5)"
                    >
                        <Icon name="app-window" size={14} /> <span class="short-label">Apps</span>
                    </button>
                </div>
                <div class="group" role="group" aria-label="Level of detail">
                    <button
                        onclick={() => {
                            setLevel('zones');
                        }}
                        title={viewMode === 'systems'
                            ? 'All systems closed – one box each, with the traffic between them. Click a system to open it.'
                            : 'Only zones – shows zone-to-zone traffic'}
                    >
                        {viewMode === 'systems' ? 'Overview' : 'Zones'}
                    </button>
                    {#if viewMode === 'network' || viewMode === 'locations'}
                        <button
                            onclick={() => {
                                setLevel('systems');
                            }}
                            title="Collapse hosts, clusters and namespaces"
                        >
                            Hosts
                        </button>
                    {/if}
                    <button
                        onclick={() => {
                            setLevel('all');
                        }}
                        title="Expand everything"
                    >
                        All
                    </button>
                </div>
                {#if viewMode === 'locations' && page === 'diagram'}
                    <select
                        class="depth"
                        aria-label="Location boxes down to"
                        title="How deep the location boxes go; the hardware sits in the deepest one"
                        value={depth}
                        onchange={(e) => {
                            setDepth(e.currentTarget.value as LocationLevel);
                        }}
                    >
                        {#each LEVELS as l (l)}<option value={l}>down to {LEVEL_LABEL[l].toLowerCase()}</option>{/each}
                    </select>
                {/if}
                <div class="group">
                    <button
                        class:active={exposure}
                        class:danger={exposure}
                        aria-pressed={exposure}
                        onclick={() => {
                            exposure = !exposure;
                        }}
                        title="Highlight what is reachable from the internet and what those elements talk to (a)"
                    >
                        🌐 <span class="narrow-label">Attack surface</span>
                    </button>
                </div>
                <div class="group display-menu">
                    <button
                        class:active={showDisplay}
                        aria-expanded={showDisplay}
                        aria-controls="display-menu"
                        onclick={() => {
                            showDisplay = !showDisplay;
                        }}
                        title="What the diagram shows"
                    >
                        <Icon name="sliders-horizontal" size={14} /> Display{preset ? `: ${preset}` : ''} ▾
                    </button>
                    {#if showDisplay}
                        <div class="dropdown" id="display-menu" role="group" aria-label="Display">
                            <div class="seg" role="group" aria-label="Preset">
                                {#each ['simple', 'detailed'] as DetailLevel[] as k (k)}
                                    <button
                                        class:active={preset === k}
                                        aria-pressed={preset === k}
                                        onclick={() => {
                                            updateDisplay({ ...PRESETS[k] });
                                        }}
                                    >
                                        {k}
                                    </button>
                                {/each}
                            </div>
                            {#each Object.keys(DISPLAY_LABEL) as (keyof Display)[] as k (k)}
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={display[k]}
                                        onchange={() => {
                                            updateDisplay({ ...display, [k]: !display[k] });
                                        }}
                                    />
                                    {DISPLAY_LABEL[k]}
                                </label>
                            {/each}
                            {#if l.processes.length > 0}
                                <div
                                    class="row"
                                    title="Colour elements by their protection needs (from the business processes)"
                                >
                                    Colour by
                                    <div class="seg" role="group" aria-label="Colour by">
                                        {#each [null, 'c', 'i', 'a'] as (CiaDim | null)[] as d (d ?? 'none')}
                                            <button
                                                class:active={ciaColor === d}
                                                aria-pressed={ciaColor === d}
                                                onclick={() => {
                                                    ciaColor = d;
                                                }}
                                                title={d
                                                    ? { c: 'Confidentiality', i: 'Integrity', a: 'Availability' }[d]
                                                    : 'Kind'}
                                            >
                                                {d ? d.toUpperCase() : 'kind'}
                                            </button>
                                        {/each}
                                    </div>
                                </div>
                            {/if}
                            <div class="row">
                                Direction
                                <div class="seg" role="group" aria-label="Direction">
                                    <button
                                        class:active={direction === 'RIGHT'}
                                        aria-pressed={direction === 'RIGHT'}
                                        onclick={() => {
                                            direction = 'RIGHT';
                                            requestRefit();
                                        }}
                                    >
                                        ⇢ right
                                    </button>
                                    <button
                                        class:active={direction === 'DOWN'}
                                        aria-pressed={direction === 'DOWN'}
                                        onclick={() => {
                                            direction = 'DOWN';
                                            requestRefit();
                                        }}
                                    >
                                        ⇣ down
                                    </button>
                                </div>
                            </div>
                            <div class="row">
                                <button
                                    class="link"
                                    onclick={() => {
                                        const svg = canvas?.svg();
                                        if (svg && elk) exportSvg(svg, elk, `${viewMode}.svg`);
                                    }}
                                >
                                    ⤓ Export SVG
                                </button>
                                <button
                                    class="link"
                                    onclick={() => {
                                        updateDisplay(null);
                                    }}
                                    title="Forget the choice of this browser and use the model's default (diagram.detail)"
                                >
                                    reset
                                </button>
                            </div>
                        </div>
                    {/if}
                </div>
                {#if viewMode === 'servers'}
                    <button
                        class="flows-btn"
                        class:active={bottom === 'flows'}
                        aria-pressed={bottom === 'flows'}
                        onclick={() => {
                            bottom = bottom === 'flows' ? null : 'flows';
                        }}
                    >
                        <Icon name="brick-wall" size={14} /> Needed rules
                    </button>
                {/if}
                {#if l.risks.length > 0}
                    <button
                        class="flows-btn"
                        class:active={bottom === 'risks'}
                        aria-pressed={bottom === 'risks'}
                        onclick={() => {
                            bottom = bottom === 'risks' ? null : 'risks';
                        }}
                        title="Risk register (r)"
                    >
                        <Icon name="shield-exclamation-point" size={14} /> <span class="narrow-label">Risks</span>
                        {#if openRisks > 0}<span class="gap-count" aria-label="{openRisks} not accepted">
                                {openRisks}
                            </span>{/if}
                    </button>
                {/if}
                {#if l.vendors?.length}
                    <button
                        class="flows-btn"
                        class:active={bottom === 'vendors'}
                        aria-pressed={bottom === 'vendors'}
                        onclick={() => {
                            bottom = bottom === 'vendors' ? null : 'vendors';
                        }}
                        title="Vendors, contracts and data processing agreements (v)"
                    >
                        <Icon name="handshake" size={14} /> <span class="narrow-label">Vendors</span>
                        {#if vendorIssues > 0}<span class="gap-count" aria-label="{vendorIssues} findings">
                                {vendorIssues}
                            </span>{/if}
                    </button>
                {/if}
                <button
                    class="counts"
                    class:has-errors={findings.counts.error > 0}
                    aria-pressed={bottom === 'checks'}
                    title="Checks (c)"
                    onclick={() => {
                        bottom = bottom === 'checks' ? null : 'checks';
                    }}
                >
                    <!-- the name is the content: the icons are hidden from screen readers, the words only for them -->
                    <span class="sr-only">Checks:</span>
                    <span style:color={readable(SEVERITY_COLOR.error)}>
                        <span aria-hidden="true">{SEVERITY_ICON.error}</span>
                        {findings.counts.error}<span class="sr-only"> errors,</span>
                    </span>
                    <span style:color={readable(SEVERITY_COLOR.warning)}>
                        <span aria-hidden="true">{SEVERITY_ICON.warning}</span>
                        {findings.counts.warning}<span class="sr-only"> warnings,</span>
                    </span>
                    <span style:color={readable(SEVERITY_COLOR.info)}>
                        <span aria-hidden="true">{SEVERITY_ICON.info}</span>
                        {findings.counts.info}<span class="sr-only"> infos</span>
                    </span>
                    {#if acceptedCount > 0}<span class="muted" title="covered by accepted risks">
                            <span class="sr-only">,</span> <span aria-hidden="true">✓</span>
                            {acceptedCount}<span class="sr-only"> accepted</span>
                        </span>{/if}
                </button>
                {#if user}
                    <!-- initials keep the toolbar on one line; the name is in the tooltip and for screen readers -->
                    <span class="user small" title="{user.name}{user.email ? ` <${user.email}>` : ''}">
                        <span class="avatar" aria-hidden="true">{initials(user.name)}</span>
                        <span class="sr-only">{user.name}</span>
                        {#if auth.logout}<button class="icon-btn" onclick={auth.logout} title="Log out">
                                <Icon name="log-out" size={14} /><span class="sr-only">Log out</span>
                            </button>{/if}
                    </span>
                {/if}
            </header>

            <main>
                <!-- the diagram stays laid out under the app page, out of reach while the page is open -->
                <div class="stage" inert={page === 'apps'}>
                    <Canvas
                        bind:this={canvas}
                        {analysis}
                        {tree}
                        layout={elk}
                        {edges}
                        {collapsed}
                        {selection}
                        emphasis={emph}
                        severityByRef={findings.severityByRef}
                        {badges}
                        {tint}
                        {display}
                        insetRight={selection ? 400 : 0}
                        insetLeft={54 + (leftOpen ? 342 : 0)}
                        fitKey={viewMode}
                        onSelect={selectNode}
                        onToggle={toggle}
                    />

                    {#if failure !== null || !!info?.loadError || live === 'offline'}
                        <div class="banner error" role="alert">
                            <div>
                                <b>{statusText || 'The landscape could not be read again.'}</b>
                                {#if info?.loadError}<pre>{info.loadError}</pre>{/if}
                                {#if failure}<div class="small">
                                        {failure.detail ?? failure.code}{failure.requestId
                                            ? ` · request ${failure.requestId}`
                                            : ''}
                                    </div>{/if}
                            </div>
                        </div>
                    {/if}

                    {#if session}
                        <SessionBar
                            draft={session}
                            {present}
                            left={54 + (leftOpen ? 342 : 0)}
                            right={selection ? 412 : 0}
                            readOnly={sessionReadOnly}
                            host={auth.info.pullRequests}
                            codeOpen={showCode}
                            impactOpen={bottom === 'impact'}
                            oncode={() => {
                                showCode = !showCode;
                            }}
                            onimpact={() => {
                                bottom = bottom === 'impact' ? null : 'impact';
                            }}
                            onsubmit={() => {
                                showSubmit = true;
                            }}
                            ondiscard={() => void discard()}
                            onleave={() => {
                                showSession(null);
                            }}
                        />
                    {/if}
                    {#if session && bottom === 'impact'}
                        <ImpactPanel
                            draft={session}
                            left={64 + (leftOpen ? 342 : 0)}
                            onclose={() => {
                                bottom = null;
                            }}
                        />
                    {/if}
                    {#if session && showSubmit}
                        <SubmitDialog
                            draft={session}
                            onsubmitted={(d: Draft) => {
                                session = d;
                            }}
                            onclose={() => {
                                showSubmit = false;
                            }}
                        />
                    {/if}
                    {#if session && showCode}
                        <!-- CodeMirror is in its own chunk: it loads only when the code editor opens -->
                        {#await import('./lib/code/CodePanel.svelte') then { default: CodePanel }}
                            <CodePanel
                                draft={session}
                                remote={sessionEvent}
                                readOnly={sessionReadOnly}
                                open={codeAt}
                                onsaved={(d: Draft) => {
                                    session = d;
                                }}
                                onclose={() => {
                                    showCode = false;
                                }}
                            />
                        {/await}
                    {/if}

                    {#if focus !== null || (viewMode === 'systems' && isSystemId(systemFocus))}
                        <div class="filter-banner focus" role="status">
                            {#if viewMode === 'systems' && isSystemId(systemFocus)}
                                <button
                                    class="link"
                                    onclick={() => {
                                        focusSystem(null);
                                    }}
                                >
                                    All systems
                                </button>
                                › <b>{focusLabel(systemFocus)}</b>
                            {:else if focusKey}
                                Showing only <b>{focusLabel(focusKey)}</b>
                            {/if}
                            {#if focus}
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={filter.neighbours}
                                        onchange={() => {
                                            setFilter({ ...filter, neighbours: !filter.neighbours });
                                        }}
                                    />
                                    with neighbours
                                </label>
                            {/if}
                            <button class="link" onclick={clearFocus}>show everything</button>
                        </div>
                    {/if}
                    {#if !focus && (filterActive || markedHidden > 0)}
                        <div class="filter-banner" role="status">
                            {#if filter.only.size > 0}
                                Only <b>{[...filter.only].map(sysName).join(', ')}</b>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={filter.neighbours}
                                        onchange={() => {
                                            setFilter({ ...filter, neighbours: !filter.neighbours });
                                        }}
                                    />
                                    with neighbours
                                </label>
                            {:else if filter.hidden.size > 0}
                                Hidden: <b>{[...filter.hidden].map(sysName).join(', ')}</b>
                            {/if}
                            {#if markedHidden > 0}
                                <label title="Elements marked “layout &#123; hidden &#125;” in the model">
                                    <input
                                        type="checkbox"
                                        checked={filter.showHidden}
                                        onchange={() => {
                                            setFilter({ ...filter, showHidden: !filter.showHidden });
                                        }}
                                    />
                                    show {markedHidden} hidden
                                </label>
                            {/if}
                            {#if filter.only.size > 0 || filter.hidden.size > 0}
                                <button class="link" onclick={resetFilter}>show all</button>
                            {/if}
                        </div>
                    {/if}

                    <nav class="rail" aria-label="Panels">
                        {#if l.systems.length > 0}
                            <button
                                onclick={() => {
                                    showSystems = !showSystems;
                                }}
                                class:active={showSystems}
                                aria-pressed={showSystems}
                                title="Systems and business processes"
                            >
                                <Icon name="layout-grid" size={16} /><span>Systems</span>
                            </button>
                        {/if}
                        {#if base.landscape.roles.length > 0}
                            <button
                                onclick={() => {
                                    showAccess = !showAccess;
                                }}
                                class:active={showAccess}
                                aria-pressed={showAccess}
                                title="Roles and device profiles"
                            >
                                <Icon name="users" size={16} /><span>Access</span>
                            </button>
                        {/if}
                        {#if l.aspects.length > 0}
                            <button
                                onclick={() => {
                                    showAspects = !showAspects;
                                }}
                                class:active={showAspects}
                                aria-pressed={showAspects}
                                title="SOC, AD, monitoring, backup … – concerns that touch many systems"
                            >
                                <Icon name="layers" size={16} /><span>Cross</span>
                            </button>
                        {/if}
                        <button
                            onclick={() => {
                                showLegend = !showLegend;
                            }}
                            class:active={showLegend}
                            aria-pressed={showLegend}
                            title="Legend and connection-type filter"
                        >
                            <Icon name="info" size={16} /><span>Legend</span>
                        </button>
                        {#if auth.info.editing && user}
                            <button
                                onclick={() => {
                                    showSessions = !showSessions;
                                }}
                                class:active={showSessions}
                                aria-pressed={showSessions}
                                title="Edit sessions: change the landscape on a branch, then open a pull request"
                            >
                                <Icon name="pencil" size={16} /><span>Edit</span>
                            </button>
                        {/if}
                        <button class="rail-bottom" onclick={() => help?.showModal()} title="Keyboard shortcuts (?)">
                            <Icon name="keyboard" size={16} /><span>Keys</span>
                        </button>
                    </nav>
                    <div class="zoom-ctl" style:right={selection ? '414px' : undefined} role="group" aria-label="Zoom">
                        <button onclick={() => canvas?.zoom(1 / 1.25)} title="Zoom out (-)" aria-label="Zoom out">
                            −
                        </button>
                        <button onclick={() => canvas?.zoom(1.25)} title="Zoom in (+)" aria-label="Zoom in">+</button>
                        <button onclick={() => canvas?.fit()} title="Fit to screen (F)" aria-label="Fit to screen">
                            ⤢
                        </button>
                    </div>
                    {#if layoutBusy || layoutError}
                        <div class="layout-busy" role="status" style:right={selection ? '460px' : undefined}>
                            {layoutError ? `Layout failed: ${layoutError}` : 'Laying out…'}
                        </div>
                    {:else if layoutNote}
                        <div class="layout-note" role="note" style:right={selection ? '460px' : undefined}>
                            {layoutNote}
                        </div>
                    {/if}
                    <div class="left-panels">
                        {#if showSessions}
                            <SessionsPanel
                                {canEdit}
                                current={session}
                                onjoin={showSession}
                                onclose={() => {
                                    showSessions = false;
                                }}
                            />
                        {/if}
                        {#if showSystems && l.systems.length > 0}
                            <SystemsPanel
                                {base}
                                focus={systemFocus}
                                {filter}
                                onfocus={focusSystem}
                                ontoggle={toggleSystem}
                                onclose={() => {
                                    showSystems = false;
                                }}
                            />
                        {/if}
                        {#if showAccess && base.landscape.roles.length > 0}
                            <AccessPanel
                                {base}
                                focus={systemFocus}
                                onfocus={focusSystem}
                                onclose={() => {
                                    showAccess = false;
                                }}
                            />
                        {/if}
                        {#if showAspects && l.aspects.length > 0}
                            <AspectsPanel
                                aspects={l.aspects}
                                {ix}
                                focus={aspectFocus}
                                drawn={aspectsOn}
                                onfocus={focusAspect}
                                ondraw={(id: string) => {
                                    aspectsOn = toggled(aspectsOn, id);
                                }}
                                onclose={() => {
                                    showAspects = false;
                                }}
                            />
                        {/if}
                        {#if showLegend}
                            <LegendPanel
                                kinds={[...new Set(l.elements.map((e) => e.kind))].sort()}
                                {types}
                                ontype={(t: ConnectionType) => {
                                    types = toggled(types, t);
                                }}
                                onclose={() => {
                                    showLegend = false;
                                }}
                            />
                        {/if}
                    </div>

                    {#if bottom === 'flows' && analysis.view?.flows}
                        <FlowsPanel
                            {analysis}
                            {base}
                            filter={flowFilter}
                            onfilter={(f: FlowFilter) => {
                                flowFilter = f;
                            }}
                            onclose={() => {
                                bottom = null;
                            }}
                            onpick={(flowId: string) => {
                                const e = edges.find((x) => x.connections.some((c) => c.id === flowId));
                                if (e) {
                                    selection = { kind: 'edge', id: e.id };
                                    pendingFocus = e.target;
                                }
                            }}
                        />
                    {/if}
                    {#if bottom === 'risks'}
                        <RisksPanel
                            analysis={base}
                            onclose={() => {
                                bottom = null;
                            }}
                            onpick={(r: Risk) => {
                                focusSystem(systemFocus === 'risk:' + r.id ? null : 'risk:' + r.id);
                            }}
                        />
                    {/if}
                    {#if bottom === 'vendors'}
                        <VendorsPanel
                            analysis={base}
                            focus={systemFocus}
                            onclose={() => {
                                bottom = null;
                            }}
                            onpick={(v: Vendor) => {
                                focusSystem(systemFocus === 'vendor:' + v.id ? null : 'vendor:' + v.id);
                            }}
                        />
                    {/if}
                    {#if bottom === 'checks'}
                        <section class="panel findings-panel" aria-label="Checks">
                            <div class="panel-head">
                                <h4>Checks</h4>
                                {#each ['error', 'warning', 'info'] as Severity[] as s (s)}
                                    <label class="small">
                                        <input
                                            type="checkbox"
                                            checked={sevFilter.has(s)}
                                            onchange={() => {
                                                sevFilter = toggled(sevFilter, s);
                                            }}
                                        />
                                        <span style:color={readable(SEVERITY_COLOR[s])}>
                                            {s} ({findings.counts[s]})
                                        </span>
                                    </label>
                                {/each}
                                {#if acceptedCount > 0}
                                    <label class="small" title="Findings covered by an accepted risk">
                                        <input type="checkbox" bind:checked={showAccepted} />
                                        <span class="ok-text">accepted ({acceptedCount})</span>
                                    </label>
                                {/if}
                                <button
                                    class="close"
                                    aria-label="Close the checks"
                                    onclick={() => {
                                        bottom = null;
                                    }}
                                >
                                    ✕
                                </button>
                            </div>
                            {#if visibleFindings.length === 0}
                                <p class="muted small">Nothing to show 🎉</p>
                            {:else}
                                <FindingList findings={visibleFindings} risks={riskMap} onpick={onFinding} />
                            {/if}
                        </section>
                    {/if}

                    {#if selection}
                        <Sidebar
                            {analysis}
                            {ix}
                            {selection}
                            edges={edgeMap}
                            findingsByRef={findings.byRef}
                            onfocus={focusOn}
                            onfocusaspect={focusAspect}
                            onfocussystem={focusSystem}
                            risks={riskMap}
                            {base}
                            onclose={() => {
                                selection = null;
                            }}
                            editor={session && editTarget(selection) ? itemEditor : undefined}
                        />
                    {/if}
                </div>
                {#if page === 'apps' && base}
                    <AppPage
                        analysis={base}
                        app={appId}
                        risks={riskMap}
                        onapp={(id: string) => {
                            appId = id;
                        }}
                        onshow={showInNetwork}
                        onshowsystem={showSystem}
                    />
                {/if}
                <span class="sr-only" role="status" data-layout-ms={lastLayoutMs}>{statusText}</span>
            </main>
        {/if}
        <dialog bind:this={help} class="help-dialog" aria-label="Keyboard shortcuts">
            <h3>Keyboard shortcuts</h3>
            <table>
                <tbody>
                    <tr><td><kbd>/</kbd></td><td>Search</td></tr>
                    <tr><td><kbd>Esc</kbd></td><td>Clear the selection, search and focus</td></tr>
                    <tr><td><kbd>f</kbd></td><td>Fit the diagram to the window</td></tr>
                    <tr><td><kbd>+</kbd> <kbd>-</kbd></td><td>Zoom in / out</td></tr>
                    <tr><td><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd></td><td>Move the view</td></tr>
                    <tr>
                        <td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd> <kbd>5</kbd></td><td>
                            Network, systems, servers, locations view, apps
                        </td>
                    </tr>
                    <tr><td><kbd>a</kbd></td><td>Attack surface on / off</td></tr>
                    <tr><td><kbd>c</kbd> <kbd>r</kbd> <kbd>v</kbd></td><td>Checks, risk register, vendors</td></tr>
                    <tr><td><kbd>Tab</kbd>, <kbd>Enter</kbd></td><td>Move between boxes, select one</td></tr>
                    <tr><td><kbd>?</kbd></td><td>This help</td></tr>
                </tbody>
            </table>
            <form method="dialog"><button class="primary">Close</button></form>
        </dialog>
    </div>
</ThemeRoot>
