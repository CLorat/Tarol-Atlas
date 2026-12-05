/**
 * Reads values inside a Svelte effect so that the effect runs again when they change (reading is what tracks them). For
 * effects that depend on a value without using it, e.g. reloading after the session's revision changed.
 */
export const track = (...values: unknown[]): number => values.length;
