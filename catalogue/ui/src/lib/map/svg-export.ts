// "Download SVG": the picture as a standalone file at scale 1. The canvas draws with the theme's custom properties, which a
// file can't resolve, so every drawn element gets its computed paint and text style inline.
import type { Placed } from './elk-layout';

const PROPERTIES = ['fill', 'stroke', 'stroke-width', 'opacity', 'font-size', 'font-weight', 'font-family'] as const;

/** The SVG file's text. */
export function svgText(svg: SVGSVGElement, placed: Placed): string {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const from = [...svg.querySelectorAll('*')];
    const to = [...clone.querySelectorAll('*')];
    from.forEach((el, i) => {
        const target = to[i];
        if (!target) return;
        const style = getComputedStyle(el);
        target.setAttribute('style', PROPERTIES.map((p) => `${p}:${style.getPropertyValue(p)}`).join(';'));
        target.removeAttribute('class');
        target.removeAttribute('tabindex');
        target.removeAttribute('role');
        target.removeAttribute('aria-pressed');
    });
    clone.querySelector('g[transform]')?.setAttribute('transform', 'translate(0,0) scale(1)');
    const w = String(Math.ceil(placed.width));
    const h = String(Math.ceil(placed.height));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
    clone.removeAttribute('role');
    return new XMLSerializer().serializeToString(clone);
}

/** Saves the picture as `<file>.svg`. */
export function downloadSvg(svg: SVGSVGElement, placed: Placed, file: string): void {
    const url = URL.createObjectURL(new Blob([svgText(svg, placed)], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file}.svg`;
    a.click();
    URL.revokeObjectURL(url);
}
