<!--
@component The code editor of an edit session (ADR-003 §5): the session's files, the editor with the server's completion,
checks, hover and go-to-definition, auto-save (2 s after typing stops, or Ctrl/Cmd+S) against the revision the file was
loaded at. Someone else's change of the same file is merged by the server; a real conflict shows both versions.
CodeMirror is imported here, so it only loads when an editor opens the panel.
-->
<script lang="ts">
    import { onDestroy } from 'svelte';
    import { listFiles, readFile, saveFile, type Draft, type DraftEvent, type FileConflict } from '../drafts';
    import type { AtlasEditor, SourceLocation } from './atlas-editor';

    interface Props {
        draft: Draft;
        /** The last live update of the session (another editor's change reloads an open file). */
        remote?: DraftEvent | null;
        readOnly?: boolean;
        /** The file (and position) to open first, e.g. a finding's location. */
        open?: SourceLocation | null;
        onsaved?: (draft: Draft) => void;
        onclose: () => void;
    }
    let { draft, remote = null, readOnly = false, open = null, onsaved, onclose }: Props = $props();

    const AUTOSAVE_MS = 2000;

    let files = $state<string[]>([]);
    let path = $state<string | null>(null);
    /** The revision the open file was loaded or saved at: the base of the next save. */
    let base = $state<string | null>(null);
    /** The text as the server has it; the editor's text differs while there are unsaved changes. */
    let saved = $state('');
    let dirty = $state(false);
    let saving = $state(false);
    let message = $state<{ kind: 'error' | 'info'; text: string } | null>(null);
    let conflict = $state<FileConflict | null>(null);
    let changedBy = $state<string | null>(null);
    let host = $state<HTMLDivElement>();
    let editor: AtlasEditor | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loading: Promise<void> = Promise.resolve();

    const conflicts = $derived(new Set(draft.conflicts));
    const tree = $derived(
        files.map((f) => {
            const i = f.lastIndexOf('/');
            return { path: f, folder: i < 0 ? '' : f.slice(0, i + 1), name: f.slice(i + 1) };
        }),
    );

    async function refreshFiles(): Promise<void> {
        const answer = await listFiles(draft.id);
        if (answer.ok) files = answer.value;
        else message = { kind: 'error', text: answer.problem.detail ?? 'The files cannot be listed.' };
    }

    /** Opens a file (after saving the one that is open), optionally at a position. */
    async function openFile(file: string, at?: { line: number; column: number }): Promise<void> {
        if (file !== path && dirty) await save();
        if (file !== path || !editor) {
            const answer = await readFile(draft.id, file);
            if (!answer.ok) {
                message = { kind: 'error', text: answer.problem.detail ?? `${file} cannot be read.` };
                return;
            }
            path = file;
            base = answer.etag ?? null;
            saved = answer.value;
            dirty = false;
            conflict = null;
            changedBy = null;
            message = null;
            await mount(file, answer.value);
        }
        if (at) editor?.goTo(at.line, at.column);
    }

    async function mount(file: string, text: string): Promise<void> {
        editor?.destroy();
        editor = null;
        const { createAtlasEditor } = await import('./atlas-editor');
        if (!host || path !== file) return;
        editor = createAtlasEditor(host, {
            draft: draft.id,
            path: file,
            text,
            readOnly,
            onChange: (t) => {
                dirty = t !== saved;
                clearTimeout(timer);
                if (dirty && !readOnly) timer = setTimeout(() => void save(), AUTOSAVE_MS);
            },
            onSave: () => void save(),
            onDefinition: (at) => void openFile(at.file, at),
        });
    }

    /** Saves the open file; another save waits for the running one. */
    function save(): Promise<void> {
        loading = loading.then(saveNow, saveNow);
        return loading;
    }

    async function saveNow(): Promise<void> {
        clearTimeout(timer);
        if (!editor || !path || !base || readOnly || conflict) return;
        const text = editor.text();
        if (text === saved) {
            dirty = false;
            return;
        }
        const file = path;
        saving = true;
        const answer = await saveFile(draft.id, file, text, base);
        saving = false;
        if (path !== file) return;
        if (answer.ok) {
            onsaved?.(answer.value.draft);
            changedBy = null;
            await reread(file, text);
            return;
        }
        if (answer.status === 409 && isConflict(answer.body)) {
            conflict = answer.body;
            message = null;
            return;
        }
        message = {
            kind: 'error',
            text: answer.problem.detail ?? answer.problem.title ?? `Saving failed (${answer.status}).`,
        };
    }

    /** After a save or someone else's change: the server's text and revision; the editor keeps what was typed since. */
    async function reread(file: string, sent?: string): Promise<void> {
        const answer = await readFile(draft.id, file);
        if (!answer.ok || path !== file) return;
        base = answer.etag ?? base;
        saved = answer.value;
        const now = editor?.text() ?? '';
        // the merged text replaces the editor's only when nothing was typed since it was sent
        if (editor && (sent === undefined ? now === saved || !dirty : now === sent)) editor.setText(answer.value);
        dirty = (editor?.text() ?? saved) !== saved;
    }

    function isConflict(body: unknown): body is FileConflict {
        return typeof body === 'object' && body !== null && 'merged' in body && 'current' in body;
    }

    /** Resolves a conflict: the merged text with markers to edit, or the current text (my change is dropped). */
    async function resolve(take: 'merged' | 'current'): Promise<void> {
        if (!conflict || !path) return;
        const text = take === 'merged' ? conflict.merged : conflict.current;
        const answer = await readFile(draft.id, path);
        if (!answer.ok) return;
        conflict = null;
        base = answer.etag ?? base;
        saved = answer.value;
        editor?.setText(text);
        dirty = text !== saved;
        message =
            take === 'merged'
                ? {
                      kind: 'info',
                      text: 'Both versions are in the text between <<<<<<< and >>>>>>>: keep the right one, then save.',
                  }
                : null;
        clearTimeout(timer);
    }

    // the first file: the requested one, or the first of the list
    let started = false;
    $effect(() => {
        if (started || !host) return;
        started = true;
        void refreshFiles().then(() => {
            const first = open?.file ?? files[0];
            if (first) void openFile(first, open ?? undefined);
        });
    });

    // a later request to show a position (a finding picked while the panel is open)
    $effect(() => {
        const at = open;
        if (at && started && editor) void openFile(at.file, at);
    });

    // someone else's change: new files are listed; the open file reloads, or (unsaved changes here) the save merges
    let lastRemote: DraftEvent | null = null;
    $effect(() => {
        const e = remote;
        if (!e || e === lastRemote || e.type !== 'changed') return;
        lastRemote = e;
        if (e.files?.some((f) => !files.includes(f))) void refreshFiles();
        if (!path || !e.files?.includes(path) || e.revision === base) return;
        const file = path;
        if (!dirty && !saving) void reread(file);
        else changedBy = e.author?.name ?? 'Someone';
    });

    onDestroy(() => {
        clearTimeout(timer);
        if (dirty) void save();
        editor?.destroy();
    });
</script>

<section class="panel code-panel" aria-label="Code editor">
    <div class="panel-head">
        <h4>Code</h4>
        <span class="small muted" role="status">
            {#if readOnly}read-only{:else if conflict}conflict{:else if saving}saving…{:else if dirty}unsaved{:else if path}saved{/if}
        </span>
        {#if !readOnly && path}
            <button
                class="small"
                disabled={!dirty || saving || conflict !== null}
                onclick={() => void save()}
                title="Save now (Ctrl/Cmd+S)"
            >
                Save
            </button>
        {/if}
        <button class="close" onclick={onclose} aria-label="Close the code editor">✕</button>
    </div>
    <div class="code-body">
        <nav class="code-files" aria-label="Files of the session">
            <ul>
                {#each tree as f (f.path)}
                    <li>
                        <button
                            class:active={f.path === path}
                            aria-current={f.path === path ? 'true' : undefined}
                            title={f.path}
                            onclick={() => void openFile(f.path)}
                        >
                            {#if f.folder}<span class="muted">{f.folder}</span>{/if}{f.name}
                            {#if conflicts.has(f.path)}<span class="danger-text" title="Conflicts with main">
                                    ⚠
                                </span>{/if}
                        </button>
                    </li>
                {/each}
            </ul>
        </nav>
        <div class="code-main">
            {#if conflict}
                <div class="code-note danger" role="alert">
                    <p>
                        Someone changed the same lines of <b>{conflict.path}</b> since you loaded it. Your text is not saved.
                    </p>
                    <button onclick={() => void resolve('merged')}>Show both versions</button>
                    <button onclick={() => void resolve('current')}>Take theirs (drop mine)</button>
                </div>
            {:else if changedBy}
                <div class="code-note" role="status">
                    {changedBy} changed this file too; saving merges both changes.
                </div>
            {/if}
            {#if message}
                <div
                    class="code-note"
                    class:danger={message.kind === 'error'}
                    role={message.kind === 'error' ? 'alert' : 'status'}
                >
                    {message.text}
                </div>
            {/if}
            <div class="code-editor" bind:this={host}></div>
        </div>
    </div>
</section>

<style>
    .code-panel {
        top: 60px;
        right: 12px;
        bottom: 12px;
        width: min(820px, calc(100% - 100px));
        display: flex;
        flex-direction: column;
        z-index: 7; /* above the zoom buttons */
    }
    .code-body {
        flex: 1;
        min-height: 0;
        display: flex;
        gap: 10px;
    }
    .code-files {
        flex: 0 0 180px;
        overflow: auto;
        border-right: 1px solid var(--line);
    }
    .code-files ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }
    .code-files button {
        display: block;
        width: 100%;
        text-align: left;
        border: 0;
        background: transparent;
        padding: 3px 6px;
        border-radius: 4px;
        font-size: 12px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .code-files button:hover {
        background: var(--bg);
    }
    .code-files button.active {
        background: #dbeafe;
        font-weight: 600;
    }
    .code-main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .code-editor {
        flex: 1;
        min-height: 0;
        border: 1px solid var(--line);
        border-radius: 6px;
        overflow: hidden;
    }
    .code-editor :global(.cm-editor) {
        height: 100%;
        font-size: 12.5px;
    }
    .code-editor :global(.cm-scroller) {
        font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    }
    .code-editor :global(.cm-atlas-hover) {
        max-width: 420px;
        padding: 2px 8px;
        font-size: 12px;
    }
    .code-editor :global(.cm-atlas-hover p) {
        margin: 4px 0;
    }
    .code-note {
        border: 1px solid var(--line);
        background: var(--bg);
        border-radius: 6px;
        padding: 6px 10px;
        font-size: 12px;
    }
    .code-note.danger {
        border-color: #fecaca;
        background: #fef2f2;
    }
    .code-note p {
        margin: 0 0 6px;
    }
</style>
