// The map's "colour by": a box's stripe from the theme's tokens (atlas-theme.css), and the legend's entries.
import type { ComponentKind, ProtectionNeed, SoftwareSystemState } from '../api';
import type { MapComponent, MapSystem } from './landscape-graph';

export type ColourBy = 'lifecycle' | 'kind' | 'confidentiality' | 'integrity' | 'availability';
export const colourings: readonly ColourBy[] = ['lifecycle', 'kind', 'confidentiality', 'integrity', 'availability'];

const kinds: readonly ComponentKind[] = ['Webapp', 'Service', 'Database', 'Share', 'Queue', 'External'];
const states: readonly SoftwareSystemState[] = ['Planned', 'Live', 'Retiring', 'Retired'];
const needs: readonly ProtectionNeed[] = ['Normal', 'High', 'VeryHigh'];
const kindVar = (k: ComponentKind): string => `var(--atlas-kind-${k.toLowerCase()})`;
const deviceVar = 'var(--atlas-kind-device)';
const stateVar = (s: SoftwareSystemState): string => `var(--atlas-state-${s.toLowerCase()})`;
const needVar = (n: ProtectionNeed): string =>
    `var(--atlas-cia-${n === 'VeryHigh' ? 'very-high' : n === 'High' ? 'high' : 'normal'})`;

/** A legend entry: the message id of its text and its colour. */
export interface LegendEntry {
    readonly text: string;
    readonly colour: string;
}

export function legend(by: ColourBy): readonly LegendEntry[] {
    if (by === 'kind')
        return [
            ...kinds.map((k) => ({ text: `enum.ComponentKind.${k}`, colour: kindVar(k) })),
            // a device (D-62) is no component kind
            { text: 'list.devices', colour: deviceVar },
        ];
    if (by === 'lifecycle') return states.map((s) => ({ text: `state.SoftwareSystem.${s}`, colour: stateVar(s) }));
    return needs.map((n) => ({ text: `enum.ProtectionNeed.${n}`, colour: needVar(n) }));
}

/** A component's colour; its system's lifecycle when coloured by lifecycle (a component has none of its own). */
export function componentColour(by: ColourBy, c: MapComponent, system: MapSystem): string {
    if (by === 'kind') return c.kind ? kindVar(c.kind) : deviceVar;
    if (by === 'lifecycle') return stateVar(system.state);
    return needVar(c[by]);
}

/** A system's colour; none when coloured by kind (a system has no kind). */
export function systemColour(by: ColourBy, x: MapSystem): string | undefined {
    if (by === 'kind') return undefined;
    if (by === 'lifecycle') return stateVar(x.state);
    return needVar(x[by]);
}
