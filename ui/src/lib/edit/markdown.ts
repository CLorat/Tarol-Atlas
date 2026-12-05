// The server's small Markdown (impact report, pull request description) as blocks Svelte renders as text: headings,
// list items, tables, paragraphs, with bold, code and links inline. No HTML is ever parsed or injected.

export type Inline =
    { kind: 'text' | 'bold' | 'code' | 'italic'; text: string } | { kind: 'link'; text: string; href: string };

export type Block =
    | { kind: 'heading'; level: number; inline: Inline[] }
    | { kind: 'item'; depth: number; inline: Inline[] }
    | { kind: 'table'; head: Inline[][]; rows: Inline[][][] }
    | { kind: 'paragraph'; inline: Inline[] }
    | { kind: 'rule' };

const SAFE_URL = /^(https?:|mailto:)/i;

export function inline(text: string): Inline[] {
    const out: Inline[] = [];
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|(?<![*\w])\*[^*\s][^*]*\*(?!\*))/g;
    let last = 0;
    for (const m of text.matchAll(re)) {
        if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
        const t = m[0];
        if (t.startsWith('**')) out.push({ kind: 'bold', text: t.slice(2, -2) });
        else if (t.startsWith('`')) out.push({ kind: 'code', text: t.slice(1, -1) });
        else if (t.startsWith('[')) {
            const close = t.indexOf('](');
            const href = t.slice(close + 2, -1);
            const label = t.slice(1, close);
            out.push(SAFE_URL.test(href) ? { kind: 'link', text: label, href } : { kind: 'text', text: label });
        } else out.push({ kind: 'italic', text: t.slice(1, -1) });
        last = m.index + t.length;
    }
    if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
    return out;
}

const cells = (line: string): string[] =>
    line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim());

export function blocks(markdown: string): Block[] {
    const out: Block[] = [];
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    let paragraph: string[] = [];
    const flush = (): void => {
        if (paragraph.length) out.push({ kind: 'paragraph', inline: inline(paragraph.join(' ')) });
        paragraph = [];
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? '';
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        const item = /^(\s*)[-*]\s+(.*)$/.exec(line);
        if (line.trim() === '') flush();
        else if (heading) {
            flush();
            out.push({ kind: 'heading', level: heading[1]?.length ?? 1, inline: inline(heading[2] ?? '') });
        } else if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
            flush();
            out.push({ kind: 'rule' });
        } else if (item) {
            flush();
            out.push({ kind: 'item', depth: Math.floor((item[1]?.length ?? 0) / 2), inline: inline(item[2] ?? '') });
        } else if (
            line.trim().startsWith('|') &&
            /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? '') &&
            (lines[i + 1] ?? '').includes('-')
        ) {
            flush();
            const head = cells(line).map(inline);
            const rows: Inline[][][] = [];
            i += 2;
            while (i < lines.length && (lines[i] ?? '').trim().startsWith('|'))
                rows.push(cells(lines[i++] ?? '').map(inline));
            i--;
            out.push({ kind: 'table', head, rows });
        } else paragraph.push(line.trim());
    }
    flush();
    return out;
}
