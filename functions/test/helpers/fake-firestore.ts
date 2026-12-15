/* eslint-disable @typescript-eslint/no-explicit-any -- a loose in-memory stand-in for the Firestore API */
import type { Firestore } from "firebase-admin/firestore";

/**
 * Tiny in-memory stand-in for the parts of the Admin Firestore API the Ask LinkedLoom helpers use
 * (collection/doc/add/get/set/update with dotted paths, where(==)/limit, transactions). Unit tests only.
 */
type Data = Record<string, unknown>;

/** Deep copy of plain objects and arrays; class instances (Timestamp, Date) are kept as they are. */
function clone(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(clone);
    if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)]));
    return value;
}

export function createFakeFirestore() {
    const store = new Map<string, Data>();
    let counter = 0;

    const snapshot = (path: string) => {
        const data = store.get(path);
        return { id: path.split("/").pop() as string, exists: data !== undefined, data: () => (data ? (clone(data) as Data) : undefined) };
    };

    const setPath = (target: Data, dotted: string, value: unknown) => {
        const parts = dotted.split(".");
        let cursor = target;
        for (const part of parts.slice(0, -1)) {
            if (typeof cursor[part] !== "object" || cursor[part] === null) cursor[part] = {};
            cursor = cursor[part] as Data;
        }
        cursor[parts[parts.length - 1]] = value;
    };

    const docRef = (path: string): any => ({
        path,
        id: path.split("/").pop(),
        get: async () => snapshot(path),
        set: async (data: Data) => void store.set(path, { ...data }),
        update: async (patch: Data) => applyUpdate(path, patch),
        collection: (name: string) => collectionRef(`${path}/${name}`),
    });

    const applyUpdate = (path: string, patch: Data) => {
        const current = store.get(path);
        if (!current) throw new Error(`NOT_FOUND: ${path}`);
        const next = { ...current };
        for (const [key, value] of Object.entries(patch)) setPath(next, key, value);
        store.set(path, next);
    };

    const collectionRef = (path: string): any => {
        const build = (filters: Array<[string, unknown]>, max: number): any => ({
            where: (field: string, op: string, value: unknown) => {
                if (op !== "==") throw new Error("fake supports == only");
                return build([...filters, [field, value]], max);
            },
            limit: (n: number) => build(filters, n),
            get: async () => {
                const prefix = `${path}/`;
                const docs = [...store.keys()]
                    .filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/"))
                    .filter((key) => filters.every(([field, value]) => store.get(key)?.[field] === value))
                    .slice(0, max)
                    .map(snapshot);
                return { docs, size: docs.length };
            },
        });
        return {
            ...build([], Infinity),
            doc: (id: string) => docRef(`${path}/${id}`),
            add: async (data: Data) => {
                const id = `auto${++counter}`;
                store.set(`${path}/${id}`, { ...data });
                return docRef(`${path}/${id}`);
            },
        };
    };

    const db = {
        collection: (name: string) => collectionRef(name),
        runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
            const writes: Array<() => void> = [];
            const tx = {
                get: async (ref: { path: string }) => snapshot(ref.path),
                update: (ref: { path: string }, patch: Data) => void writes.push(() => applyUpdate(ref.path, patch)),
                set: (ref: { path: string }, data: Data) => void writes.push(() => void store.set(ref.path, { ...data })),
            };
            const result = await fn(tx);
            writes.forEach((write) => write());
            return result;
        },
    } as unknown as Firestore;

    return { db, store, seed: (path: string, data: Data) => void store.set(path, data) };
}
