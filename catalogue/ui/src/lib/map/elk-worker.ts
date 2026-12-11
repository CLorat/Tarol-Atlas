// ELK in a web worker (ported from Atlas, ui/src/lib/view/elk-engine.ts): a large layout takes a while and the page stays
// usable meanwhile. Loaded only by the map (a dynamic import), so the lists don't pay for ELK. ELK can't cancel a layout,
// so `abort` replaces the worker when a newer layout makes the running one useless.
import ELK from 'elkjs/lib/elk-api';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';
import type { ElkNode } from 'elkjs/lib/elk-api';
import type { LayoutEngine } from './elk-layout';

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
