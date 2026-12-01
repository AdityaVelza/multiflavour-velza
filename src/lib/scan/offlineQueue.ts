// Offline scan queue for the single scan screen (design doc 7.6). Scans made without internet are kept on the device
// (IndexedDB) and sent in the order they were made when the browser comes back online. Each scan keeps its own
// scannedAt and clientScanId, so the server records the real scan time and a retry never counts twice.
// Storage is injectable: tests (and browsers without IndexedDB) use the in-memory storage.

export interface QueuedScan {
  clientScanId: string;
  /** ISO time of the scan on the device. */
  scannedAt: string;
  code: string;
  destinationId?: string;
}

interface Stored extends QueuedScan {
  seq: number;
}

export interface QueueStorage {
  /** Adds a scan; a clientScanId already stored is ignored. */
  add(scan: Stored): Promise<void>;
  /** Every stored scan, oldest first. */
  all(): Promise<Stored[]>;
  remove(clientScanId: string): Promise<void>;
  count(): Promise<number>;
}

const byOrder = (a: Stored, b: Stored) => (a.scannedAt < b.scannedAt ? -1 : a.scannedAt > b.scannedAt ? 1 : a.seq - b.seq);
const strip = (s: Stored): QueuedScan => {
  const scan: QueuedScan = { clientScanId: s.clientScanId, scannedAt: s.scannedAt, code: s.code };
  if (s.destinationId !== undefined) scan.destinationId = s.destinationId;
  return scan;
};

export function memoryStorage(): QueueStorage {
  const items = new Map<string, Stored>();
  return {
    async add(scan) {
      if (!items.has(scan.clientScanId)) items.set(scan.clientScanId, { ...scan });
    },
    async all() {
      return [...items.values()].sort(byOrder);
    },
    async remove(id) {
      items.delete(id);
    },
    async count() {
      return items.size;
    },
  };
}

const STORE = "scans";

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** IndexedDB storage, or null where IndexedDB is not available (then use memoryStorage). */
export function indexedDbStorage(dbName = "velza-scan-queue", factory: IDBFactory | undefined = typeof indexedDB !== "undefined" ? indexedDB : undefined): QueueStorage | null {
  if (!factory) return null;
  let db: Promise<IDBDatabase> | null = null;
  const open = () =>
    (db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = factory.open(dbName, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "clientScanId" });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => {
        db = null;
        reject(r.error);
      };
    }));
  const store = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    async add(scan) {
      const s = await store("readwrite");
      if ((await req(s.getKey(scan.clientScanId))) === undefined) await req(s.add(scan));
    },
    async all() {
      return ((await req((await store("readonly")).getAll())) as Stored[]).sort(byOrder);
    },
    async remove(id) {
      await req((await store("readwrite")).delete(id));
    },
    async count() {
      return req((await store("readonly")).count());
    },
  };
}

export interface FlushResult<R> {
  sent: { scan: QueuedScan; result: R }[];
  /** Dropped because the server refused them for good (not retried). */
  dropped: { scan: QueuedScan; error: unknown }[];
  /** Still queued (stopped at a retryable failure, e.g. the connection dropped again). */
  remaining: number;
}

export interface OfflineQueueOptions<R> {
  storage: QueueStorage;
  send: (scan: QueuedScan) => Promise<R>;
  /** Retryable failures stop the flush and keep the scan; others drop it. Default: everything is retryable. */
  isRetryable?: (error: unknown) => boolean;
  /** Called after each scan is synced (or dropped), in order. */
  onSent?: (scan: QueuedScan, result: R) => void;
  onDropped?: (scan: QueuedScan, error: unknown) => void;
}

export class OfflineQueue<R = unknown> {
  private seq = 0;
  private flushing: Promise<FlushResult<R>> | null = null;
  private listeners = new Set<(count: number) => void>();

  constructor(private readonly opts: OfflineQueueOptions<R>) {}

  async enqueue(scan: QueuedScan): Promise<void> {
    await this.opts.storage.add({ ...scan, seq: Date.now() * 1000 + (this.seq++ % 1000) });
    await this.emit();
  }

  count(): Promise<number> {
    return this.opts.storage.count();
  }

  async list(): Promise<QueuedScan[]> {
    return (await this.opts.storage.all()).map(strip);
  }

  /** Listen to the number of queued scans; returns an unsubscribe function. */
  subscribe(fn: (count: number) => void): () => void {
    this.listeners.add(fn);
    void this.emit();
    return () => this.listeners.delete(fn);
  }

  /** Sends every queued scan, oldest first, one at a time. Concurrent calls share the same run. */
  flush(): Promise<FlushResult<R>> {
    this.flushing ??= this.run().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  /** Flush whenever the browser comes back online (and once now when already online). Returns a detach function. */
  attach(target: Pick<Window, "addEventListener" | "removeEventListener"> & { navigator?: { onLine: boolean } }): () => void {
    const onOnline = () => void this.flush();
    target.addEventListener("online", onOnline);
    if (target.navigator?.onLine !== false) void this.flush();
    return () => target.removeEventListener("online", onOnline);
  }

  private async run(): Promise<FlushResult<R>> {
    const result: FlushResult<R> = { sent: [], dropped: [], remaining: 0 };
    const items = await this.opts.storage.all();
    for (let i = 0; i < items.length; i++) {
      const scan = strip(items[i]);
      try {
        const r = await this.opts.send(scan);
        await this.opts.storage.remove(scan.clientScanId);
        result.sent.push({ scan, result: r });
        this.opts.onSent?.(scan, r);
      } catch (error) {
        if (this.opts.isRetryable?.(error) ?? true) {
          result.remaining = items.length - i;
          break;
        }
        await this.opts.storage.remove(scan.clientScanId);
        result.dropped.push({ scan, error });
        this.opts.onDropped?.(scan, error);
      }
      await this.emit();
    }
    await this.emit();
    return result;
  }

  private async emit() {
    if (!this.listeners.size) return;
    const n = await this.opts.storage.count();
    for (const fn of this.listeners) fn(n);
  }
}
