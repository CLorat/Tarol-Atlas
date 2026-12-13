// Reads the whole landscape for the lists (see landscape.ts for why): every page of the lists. A
// component's own protection needs and a framework's majors are columns of their rows. Reads go through the client's ETag
// cache, so a reload after a change costs mostly 304s.
import type { Result, TarolClient } from '@clorat/tarol-client';
import { tarol } from './api';
import type { Snapshot } from './landscape';

/** A read that failed: its code (`Auth.Forbidden`, `Projection.Building`, …) for the message catalogue. */
export class LoadError extends Error {
    constructor(readonly code: string) {
        super(code);
        this.name = 'LoadError';
    }
}

function value<T>(r: Result<T>): T {
    if (r.ok) return r.value;
    throw new LoadError(r.violation.kind === 'invalid' ? 'error.generic' : r.violation.code);
}

interface Paged<T> {
    readonly items: readonly T[];
    readonly next: string | null;
}

/** Every row of a keyset-paged list (the server's maximum page size is 200). */
export async function all<T>(read: (after: string | undefined) => Promise<Result<Paged<T>>>): Promise<T[]> {
    const rows: T[] = [];
    let after: string | undefined;
    for (;;) {
        const page = value(await read(after));
        rows.push(...page.items);
        if (page.next === null) return rows;
        after = page.next;
    }
}

/** The snapshot the lists are computed from. Throws {@link LoadError} when a read is refused. */
export async function loadSnapshot(client: TarolClient): Promise<Snapshot> {
    const q = tarol(client).queries;
    const limit = 200;
    const [
        systems,
        components,
        frameworks,
        interfaces,
        links,
        accounts,
        certificates,
        vendors,
        hosts,
        sites,
        siteConnections,
        segments,
        clientNetworks,
        identityProviders,
        signIns,
        maintenanceWindows,
        notes,
        backups,
        regimes,
        retentions,
        teams,
        people,
        reviewCampaigns,
        networkDevices,
        haGroups,
        devices,
        subsystems,
        deviceConnections,
        wirelessNetworks,
    ] = await Promise.all([
        all((after) => q.systems({ limit, after })),
        all((after) => q.components({ limit, after })),
        all((after) => q.frameworks({ limit, after })),
        all((after) => q.interfaces({ limit, after })),
        all((after) => q.links({ limit, after })),
        all((after) => q.accounts({ limit, after })),
        all((after) => q.certificates({ limit, after })),
        all((after) => q.vendors({ limit, after })),
        all((after) => q.hosts({ limit, after })),
        all((after) => q.sites({ limit, after })),
        all((after) => q.siteConnections({ limit, after })),
        all((after) => q.segments({ limit, after })),
        all((after) => q.clientNetworks({ limit, after })),
        all((after) => q.identityProviders({ limit, after })),
        all((after) => q.signIns({ limit, after })),
        all((after) => q.maintenanceWindows({ limit, after })),
        all((after) => q.notes({ limit, after })),
        all((after) => q.backups({ limit, after })),
        all((after) => q.regimes({ limit, after })),
        all((after) => q.retentions({ limit, after })),
        all((after) => q.teams({ limit, after })),
        all((after) => q.people({ limit, after })),
        all((after) => q.reviewCampaigns({ limit, after })),
        all((after) => q.networkDevices({ limit, after })),
        all((after) => q.haGroups({ limit, after })),
        all((after) => q.devices({ limit, after })),
        all((after) => q.subsystems({ limit, after })),
        all((after) => q.deviceConnections({ limit, after })),
        all((after) => q.wirelessNetworks({ limit, after })),
    ]);
    return {
        systems,
        components,
        frameworks,
        interfaces,
        links,
        accounts,
        certificates,
        vendors,
        hosts,
        sites,
        siteConnections,
        segments,
        clientNetworks,
        identityProviders,
        signIns,
        maintenanceWindows,
        notes,
        backups,
        regimes,
        retentions,
        teams,
        people,
        networkDevices,
        reviewCampaigns,
        haGroups,
        devices,
        subsystems,
        deviceConnections,
        wirelessNetworks,
    };
}
