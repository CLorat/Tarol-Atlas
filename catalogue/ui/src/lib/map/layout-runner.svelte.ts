// Runs the layouts of one picture: the ELK worker is made on the first one (a dynamic import, its own chunk), a newer
// layout replaces an older one (the worker can't cancel, so it is replaced), and the time of the last one is kept.
import { layOut, type LayoutEngine, type Placed } from './elk-layout';
import type { LandscapeGraph } from './landscape-graph';

export class LayoutRunner {
    placed = $state.raw<Placed | undefined>(undefined);
    laying = $state(false);
    failed = $state(false);
    /** The last layout's time in milliseconds. */
    ms = $state<number | undefined>(undefined);
    #engine: (LayoutEngine & { abort(): void }) | undefined;
    #run = 0;

    async run(graph: LandscapeGraph): Promise<void> {
        const mine = ++this.#run;
        this.laying = true;
        try {
            if (!this.#engine) {
                const { WorkerLayout } = await import('./elk-worker');
                this.#engine ??= new WorkerLayout();
            }
            this.#engine.abort();
            const start = performance.now();
            const placed = await layOut(graph, this.#engine);
            if (mine !== this.#run) return;
            this.ms = performance.now() - start;
            this.placed = placed;
            this.failed = false;
        } catch {
            if (mine === this.#run) this.failed = true;
        } finally {
            if (mine === this.#run) this.laying = false;
        }
    }

    /** Stops a running layout (the page goes). */
    stop(): void {
        this.#run++;
        this.#engine?.abort();
    }
}
