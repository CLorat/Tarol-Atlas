// "Export SVG": the diagram as a standalone file, at scale 1, with the canvas's styles embedded (the prototype's exportSvg).
import type { ElkNode } from 'elkjs/lib/elk-api';
import { download } from './flows';

/** The style rules that draw the diagram (app.css is global, so its selectors are the plain class names). */
const DIAGRAM_RULE = /^(\.node|\.edge|\.zone|\.iface|\.badge|\.toggle|\.leaf|\.container|\.system-box|\.lod-low|text)/;

export function svgText(svg: SVGSVGElement, laidOut: ElkNode): string {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.querySelector('g[transform]')?.setAttribute('transform', 'translate(0,0) scale(1)');
    clone.querySelector('rect.bg')?.remove();
    const w = String(laidOut.width ?? 1000);
    const h = String(laidOut.height ?? 1000);
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
    clone.removeAttribute('role');
    for (const el of clone.querySelectorAll('[tabindex]')) el.removeAttribute('tabindex');
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = [...document.styleSheets]
        .flatMap((s) => {
            try {
                return [...s.cssRules].map((r) => r.cssText);
            } catch {
                return []; // a cross-origin sheet cannot be read
            }
        })
        .filter((t) => DIAGRAM_RULE.test(t))
        .join('\n');
    clone.prepend(style);
    return new XMLSerializer().serializeToString(clone);
}

export function exportSvg(svg: SVGSVGElement, laidOut: ElkNode, file: string): void {
    download(svgText(svg, laidOut), 'image/svg+xml', file);
}
