// Copies with one change: the App keeps sets and maps immutable (`$state.raw`), so a change is a new object and the
// derived diagram recomputes once, instead of deep proxies over large landscapes.

/** The set with `item` added, or removed when it is there. */
export function toggled<T>(set: ReadonlySet<T>, item: T): Set<T> {
    const s = new Set(set);
    if (s.has(item)) s.delete(item);
    else s.add(item);
    return s;
}

/** The set without `item`. */
export function without<T>(set: ReadonlySet<T>, item: T): Set<T> {
    const s = new Set(set);
    s.delete(item);
    return s;
}

/** The map with `key` set to `value`. */
export function withEntry<K, V>(map: ReadonlyMap<K, V>, key: K, value: V): Map<K, V> {
    return new Map(map).set(key, value);
}
