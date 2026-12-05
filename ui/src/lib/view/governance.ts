// Protection needs (CIA) and risks: the prototype's governance.tsx, its pure part.
import type { Analysis, CiaDim, CiaLevel, Risk, RiskLevel } from '../model/types';

export const CIA_DIMS: CiaDim[] = ['c', 'i', 'a'];
export const CIA_DIM_LABEL: Record<CiaDim, string> = { c: 'Confidentiality', i: 'Integrity', a: 'Availability' };
export const ciaLabel = (l: CiaLevel): string => l.replace('-', ' ');

export const CIA_COLOR: Record<CiaLevel, string> = { normal: '#16a34a', high: '#d97706', 'very-high': '#dc2626' };
export const RISK_COLOR: Record<RiskLevel, string> = {
    low: '#64748b',
    medium: '#d97706',
    high: '#dc2626',
    critical: '#7f1d1d',
};
export const RISK_LEVELS: RiskLevel[] = ['critical', 'high', 'medium', 'low'];

/** "process:outbound-shipping" → "Outbound shipping" etc. */
export function originText(why: string[], a: Analysis): string {
    if (!why.length) return 'default';
    const name = (w: string) => {
        const [kind, ...rest] = w.split(':');
        const id = rest.join(':').replace(/ \(lowered.*$/, '');
        const lowered = /\(lowered from (.*)\)$/.exec(w)?.[1];
        const n =
            kind === 'process'
                ? a.landscape.processes.find((p) => p.id === id)?.name
                : kind === 'system'
                  ? a.landscape.systems.find((s) => s.id === id)?.name
                  : a.landscape.elements.find((e) => e.id === id)?.name;
        const label =
            kind === 'runs'
                ? `runs ${n ?? id}`
                : kind === 'element' || (kind === 'system' && lowered)
                  ? `set on ${n ?? id}`
                  : (n ?? id);
        return lowered ? `${label} – lowered from ${lowered}` : label;
    };
    return why.map(name).join(' → ');
}

export function riskState(r: Risk): { text: string; cls: string } {
    const days = r.daysLeft ?? Number.POSITIVE_INFINITY;
    if (r.accepted)
        return {
            text: `accepted until ${r.until ?? '?'}${days <= 30 ? ` · ${days} days left` : ''}`,
            cls: days <= 30 ? 'warn-text' : 'ok-text',
        };
    if (r.expired) return { text: `acceptance expired ${r.until ?? ''}`, cls: 'danger-text' };
    if (r.status === 'closed') return { text: 'closed', cls: 'muted' };
    if (r.status === 'accepted') return { text: 'acceptance incomplete', cls: 'danger-text' };
    return { text: r.status, cls: 'danger-text' };
}

/** Open risks first, then by level. */
export function sortRisks(risks: Risk[]): Risk[] {
    return [...risks].sort(
        (x, y) =>
            Number(x.accepted || x.status === 'closed') - Number(y.accepted || y.status === 'closed') ||
            RISK_LEVELS.indexOf(x.level) - RISK_LEVELS.indexOf(y.level),
    );
}
