// How a system is operated (D-49): its monitoring, central logging and SIEM, whom alerts go to, its support hours and who
// patches what, with the teams by name, and two gaps as columns (never findings, D-22): a live system nobody monitors, and
// an RTO under 4 h supported only in business hours. Pure, unit-tested in operations.test.ts.
import type { SupportHours } from './api';
import { underFourHours } from './impact';
import type { Snapshot } from './landscape';

export interface SystemOperations {
    readonly monitoringTool: string;
    readonly monitoringUrl: string | null;
    /** `null`: not recorded. */
    readonly centralLogging: boolean | null;
    readonly siem: boolean | null;
    /** Teams by name; empty when none is recorded. */
    readonly alertTeam: string;
    readonly supportHours: SupportHours | null;
    readonly osPatchedBy: string;
    readonly middlewarePatchedBy: string;
    readonly applicationPatchedBy: string;
    /** Live and no monitoring tool recorded. */
    readonly unmonitored: boolean;
    /** An RTO of 15 min or 1 h, and support in business hours only. */
    readonly supportShorterThanRto: boolean;
}

/** Every system's operations, by its id. */
export function systemOperations(s: Snapshot): Map<string, SystemOperations> {
    const teams = new Map(s.teams.map((t) => [t.id, t.name]));
    const team = (id: string | null): string => (id ? (teams.get(id) ?? '') : '');
    return new Map(
        s.systems.map((x): [string, SystemOperations] => [
            x.id,
            {
                monitoringTool: x.monitoringTool ?? '',
                monitoringUrl: x.monitoringUrl,
                centralLogging: x.centralLogging,
                siem: x.siem,
                alertTeam: team(x.alertTeam),
                supportHours: x.supportHours,
                osPatchedBy: team(x.osPatchedBy),
                middlewarePatchedBy: team(x.middlewarePatchedBy),
                applicationPatchedBy: team(x.applicationPatchedBy),
                unmonitored: x.state === 'Live' && !x.monitoringTool,
                supportShorterThanRto: underFourHours(x.recoveryTime) && x.supportHours === 'BusinessHours',
            },
        ]),
    );
}
