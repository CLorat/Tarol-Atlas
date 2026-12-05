// ELK in a web worker: a layout of a large landscape takes seconds, and the page stays usable meanwhile. ELK cannot
// cancel a layout, so `abort` replaces the worker when a newer layout makes the running one useless.
import ELK, { type ElkNode } from 'elkjs/lib/elk-api';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';
import type { LayoutEngine } from './graph';

export class WorkerLayout implements LayoutEngine {
    #elk: InstanceType<typeof ELK> | undefined;
    #running = 0;

    async layout(graph: ElkNode): Promise<ElkNode> {
        this.#elk ??= new ELK({ workerUrl });
        this.#running++;
        try {
            return await this.#elk.layout(graph);
        } finally {
            this.#running = Math.max(0, this.#running - 1);
        }
    }

    /** Stops the running layouts: their promises never settle, so the caller must already ignore them. */
    abort(): void {
        if (!this.#running || !this.#elk) return;
        this.#elk.terminateWorker();
        this.#elk = undefined;
        this.#running = 0;
    }
}
