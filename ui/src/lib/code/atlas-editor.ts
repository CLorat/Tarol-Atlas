// The code editor (ADR-003 §5): CodeMirror 6 with the .atlas language. Highlighting is local (a stream tokenizer, the same
// word rules as the server's lexer); completion, hover, go to definition and the checks come from the server's language
// service on the unsaved text, so they know the whole landscape. Loaded on demand: the viewer does not pay for it.
import {
    autocompletion,
    closeBrackets,
    closeBracketsKeymap,
    completionKeymap,
    type CompletionContext,
    type CompletionResult,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
    bracketMatching,
    HighlightStyle,
    indentUnit,
    StreamLanguage,
    syntaxHighlighting,
    type StringStream,
} from '@codemirror/language';
import { linter, lintKeymap, type Diagnostic } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import {
    drawSelection,
    EditorView,
    highlightActiveLine,
    highlightActiveLineGutter,
    hoverTooltip,
    keymap,
    lineNumbers,
    type Tooltip,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { check, complete, definition, hover, type SourceLocation } from '../drafts';

interface AtlasState {
    /** At the start of a statement: the next word is its name. */
    start: boolean;
}

/** Highlighting: statement names as keywords, strings, comments, `->`, braces, numbers and addresses. */
const atlas = StreamLanguage.define<AtlasState>({
    name: 'atlas',
    startState: () => ({ start: true }),
    token(stream: StringStream, state: AtlasState): string | null {
        if (stream.sol()) state.start = true;
        if (stream.eatSpace()) return null;
        if (stream.match('//')) {
            stream.skipToEnd();
            return 'comment';
        }
        if (stream.peek() === '"') {
            stream.next();
            let escaped = false;
            for (let ch = stream.next(); ch !== undefined; ch = stream.next()) {
                if (ch === '"' && !escaped) break;
                escaped = !escaped && ch === '\\';
            }
            state.start = false;
            return 'string';
        }
        if (stream.match('->')) {
            state.start = false;
            return 'operator';
        }
        const ch = stream.next() ?? '';
        if (ch === '{' || ch === '}' || ch === ';') {
            state.start = true;
            return 'brace';
        }
        if (ch === ',') return 'punctuation';
        stream.eatWhile(/[^\s{};,"]/);
        const word = stream.current();
        const first = state.start;
        state.start = false;
        if (first) return 'keyword';
        if (/^[0-9][0-9./:-]*$/.test(word)) return 'number';
        if (/^(yes|no|true|false|any)$/.test(word)) return 'atom';
        return 'variableName';
    },
    languageData: { commentTokens: { line: '//' }, closeBrackets: { brackets: ['{', '"'] } },
});

const highlight = HighlightStyle.define([
    { tag: tags.keyword, color: 'var(--atlas-code-keyword, #7c3aed)', fontWeight: '600' },
    { tag: tags.string, color: 'var(--atlas-code-string, #0f766e)' },
    { tag: tags.comment, color: 'var(--atlas-code-comment, #6b7280)', fontStyle: 'italic' },
    { tag: tags.number, color: 'var(--atlas-code-number, #b45309)' },
    { tag: tags.atom, color: 'var(--atlas-code-number, #b45309)' },
    { tag: tags.operator, color: 'var(--atlas-code-keyword, #7c3aed)', fontWeight: '600' },
    { tag: tags.brace, color: 'var(--atlas-code-brace, #475569)' },
]);

export interface AtlasEditorOptions {
    /** The session the language service reads the other files from. */
    draft: string;
    path: string;
    text: string;
    /** After every change of the text (unsaved). */
    onChange?: (text: string) => void;
    /** Ctrl/Cmd+S. */
    onSave?: () => void;
    /** F12 or Ctrl/Cmd+click on a reference: the declaration, maybe in another file. */
    onDefinition?: (at: SourceLocation) => void;
    readOnly?: boolean;
}

export interface AtlasEditor {
    text(): string;
    /** Replaces the whole text (another file, or the merged text after a save); keeps the cursor where possible. */
    setText(text: string): void;
    /** Moves the cursor to a line and column (1-based) and scrolls there. */
    goTo(line: number, column: number): void;
    focus(): void;
    destroy(): void;
}

/** A tooltip body from the service's small Markdown (bold, code, italics, paragraphs), built as DOM: no HTML is parsed. */
function markdown(text: string): HTMLElement {
    const root = document.createElement('div');
    root.className = 'cm-atlas-hover';
    for (const paragraph of text.split(/\n\n+/)) {
        const p = document.createElement('p');
        const parts = paragraph.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
        for (const part of parts) {
            if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                const strong = document.createElement('strong');
                strong.append(...inline(part.slice(2, -2)));
                p.append(strong);
            } else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
                const code = document.createElement('code');
                code.textContent = part.slice(1, -1);
                p.append(code);
            } else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
                const em = document.createElement('em');
                em.textContent = part.slice(1, -1);
                p.append(em);
            } else if (part) {
                p.append(document.createTextNode(part));
            }
        }
        root.append(p);
    }
    return root;

    function inline(text: string): Node[] {
        return text
            .split(/(`[^`]+`)/g)
            .filter(Boolean)
            .map((t) => {
                if (t.startsWith('`') && t.endsWith('`')) {
                    const code = document.createElement('code');
                    code.textContent = t.slice(1, -1);
                    return code;
                }
                return document.createTextNode(t);
            });
    }
}

export function createAtlasEditor(parent: HTMLElement, options: AtlasEditorOptions): AtlasEditor {
    const { draft } = options;
    const path = options.path;

    async function completions(context: CompletionContext): Promise<CompletionResult | null> {
        const word = context.matchBefore(/[^\s{};,"]*/);
        if (
            !context.explicit &&
            (!word || word.from === word.to) &&
            !/\s$/.test(context.state.sliceDoc(Math.max(0, context.pos - 1), context.pos))
        ) {
            return null;
        }
        const answer = await complete(draft, path, context.state.doc.toString(), context.pos);
        if (!answer.ok || answer.value.items.length === 0) return null;
        return {
            from: answer.value.from,
            options: answer.value.items.map((i) => ({
                label: i.label,
                type: i.type === 'keyword' ? 'keyword' : i.type === 'value' ? 'enum' : 'variable',
                ...(i.detail ? { detail: i.detail } : {}),
                ...(i.type !== 'keyword' && i.type !== 'value' ? { info: i.type } : {}),
            })),
            validFor: /^[^\s{};,"]*$/,
        };
    }

    const lint = linter(
        async (view): Promise<Diagnostic[]> => {
            const doc = view.state.doc;
            const answer = await check(draft, path, doc.toString());
            if (!answer.ok) return [];
            return answer.value.map((p) => {
                const line = doc.line(Math.min(Math.max(p.line, 1), doc.lines));
                const from = Math.min(line.from + Math.max(p.column - 1, 0), line.to);
                const rest = view.state.sliceDoc(from, line.to);
                const length = /^[^\s{};,"]+/.exec(rest)?.[0].length ?? 0;
                return {
                    from,
                    to: from + Math.max(length, from === line.to ? 0 : 1),
                    severity: p.severity,
                    message: p.message,
                    source: p.code,
                };
            });
        },
        { delay: 600 },
    );

    const tooltips = hoverTooltip(async (view, pos): Promise<Tooltip | null> => {
        const answer = await hover(draft, path, view.state.doc.toString(), pos);
        if (!answer.ok || !answer.value) return null;
        const info = answer.value;
        return { pos: info.from, end: info.to, above: true, create: () => ({ dom: markdown(info.markdown) }) };
    });

    async function goToDefinition(view: EditorView, pos: number): Promise<boolean> {
        const answer = await definition(draft, path, view.state.doc.toString(), pos);
        if (!answer.ok || !answer.value) return false;
        const at = answer.value;
        if (at.file === path) editor.goTo(at.line, at.column);
        else options.onDefinition?.(at);
        return true;
    }

    const view = new EditorView({
        parent,
        state: EditorState.create({
            doc: options.text,
            extensions: [
                lineNumbers(),
                highlightActiveLineGutter(),
                history(),
                drawSelection(),
                highlightActiveLine(),
                bracketMatching(),
                closeBrackets(),
                indentUnit.of('  '),
                atlas,
                syntaxHighlighting(highlight),
                autocompletion({ override: [completions], activateOnTyping: true }),
                lint,
                tooltips,
                EditorState.readOnly.of(options.readOnly === true),
                keymap.of([
                    {
                        key: 'Mod-s',
                        preventDefault: true,
                        run: () => {
                            options.onSave?.();
                            return true;
                        },
                    },
                    {
                        key: 'F12',
                        run: (v) => {
                            void goToDefinition(v, v.state.selection.main.head);
                            return true;
                        },
                    },
                    ...closeBracketsKeymap,
                    ...defaultKeymap,
                    ...historyKeymap,
                    ...completionKeymap,
                    ...lintKeymap,
                    indentWithTab,
                ]),
                EditorView.domEventHandlers({
                    mousedown: (event, v) => {
                        if (!(event.ctrlKey || event.metaKey)) return false;
                        const pos = v.posAtCoords({ x: event.clientX, y: event.clientY });
                        if (pos === null) return false;
                        void goToDefinition(v, pos);
                        return true;
                    },
                }),
                EditorView.updateListener.of((u) => {
                    if (u.docChanged) options.onChange?.(u.state.doc.toString());
                }),
                EditorView.contentAttributes.of({ 'aria-label': `Code of ${options.path}` }),
            ],
        }),
    });

    const editor: AtlasEditor = {
        text: () => view.state.doc.toString(),
        setText(text: string): void {
            if (text === view.state.doc.toString()) return;
            const head = Math.min(view.state.selection.main.head, text.length);
            view.dispatch({
                changes: { from: 0, to: view.state.doc.length, insert: text },
                selection: { anchor: head },
            });
        },
        goTo(line: number, column: number): void {
            const doc = view.state.doc;
            const l = doc.line(Math.min(Math.max(line, 1), doc.lines));
            const pos = Math.min(l.from + Math.max(column - 1, 0), l.to);
            view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
            view.focus();
        },
        focus: () => {
            view.focus();
        },
        destroy: () => {
            view.destroy();
        },
    };
    return editor;
}

export type { SourceLocation };
