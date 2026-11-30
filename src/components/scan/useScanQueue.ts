"use client";

// The offline scan queue (src/lib/scan/offlineQueue.ts) wired to the browser: IndexedDB storage (memory fallback),
// the online/offline state, the number of queued scans, and an automatic sync when the connection comes back.

import { useCallback, useEffect, useRef, useState } from "react";
import { postScan, type ScanResponse } from "@/lib/api/scan";
import { ApiClientError } from "@/lib/client";
import { indexedDbStorage, memoryStorage, OfflineQueue, type QueuedScan } from "@/lib/scan/offlineQueue";

/** No answer from the server at all (offline, DNS, server down): keep the scan and try again later. */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof ApiClientError) return e.status === 0 || e.status >= 500;
  return e instanceof TypeError;
}

export function useScanQueue(onSynced: (scan: QueuedScan, result: ScanResponse) => void, onDropped: (scan: QueuedScan, error: unknown) => void) {
  const synced = useRef(onSynced);
  const dropped = useRef(onDropped);
  useEffect(() => {
    synced.current = onSynced;
    dropped.current = onDropped;
  }, [onSynced, onDropped]);

  const [queue] = useState(
    () =>
      new OfflineQueue<ScanResponse>({
        storage: indexedDbStorage() ?? memoryStorage(),
        send: (s) => postScan(s),
        isRetryable: isNetworkError,
      }),
  );
  const [count, setCount] = useState(0);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const flush = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    setSyncing(true);
    try {
      const r = await queue.flush();
      for (const x of r.sent) synced.current(x.scan, x.result);
      for (const x of r.dropped) dropped.current(x.scan, x.error);
    } catch {
      // storage failure: the count stays as it is and the next reconnect tries again
    } finally {
      setSyncing(false);
    }
  }, [queue]);

  useEffect(() => {
    const unsubscribe = queue.subscribe(setCount);
    const update = () => setOnline(navigator.onLine);
    update();
    const onOnline = () => {
      update();
      void flush();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", update);
    const first = setTimeout(() => navigator.onLine && void flush(), 0); // scans left from an earlier visit
    return () => {
      clearTimeout(first);
      unsubscribe();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", update);
    };
  }, [queue, flush]);

  const enqueue = useCallback((scan: QueuedScan) => queue.enqueue(scan), [queue]);

  return { count, online, syncing, enqueue, flush };
}
