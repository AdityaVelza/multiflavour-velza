import { describe, expect, it } from "vitest";
import { indexedDbStorage, memoryStorage, OfflineQueue, type QueuedScan } from "./offlineQueue";

const scan = (n: number, at: string): QueuedScan => ({ clientScanId: `id-${n}`, scannedAt: at, code: `CODE${n}`, destinationId: "RT-1" });

describe("offline scan queue", () => {
  it("counts queued scans and ignores a clientScanId already queued", async () => {
    const q = new OfflineQueue({ storage: memoryStorage(), send: async () => "ok" });
    await q.enqueue(scan(1, "2026-11-30T10:00:00.000Z"));
    await q.enqueue(scan(2, "2026-11-30T10:00:01.000Z"));
    await q.enqueue(scan(1, "2026-11-30T10:00:00.000Z"));
    expect(await q.count()).toBe(2);
  });

  it("flushes in scan order, each with its own scannedAt and clientScanId", async () => {
    const seen: QueuedScan[] = [];
    const q = new OfflineQueue({ storage: memoryStorage(), send: async (s) => (seen.push(s), s.code) });
    await q.enqueue(scan(2, "2026-11-30T10:00:05.000Z"));
    await q.enqueue(scan(1, "2026-11-30T10:00:01.000Z"));
    await q.enqueue(scan(3, "2026-11-30T10:00:09.000Z"));
    const r = await q.flush();
    expect(seen.map((s) => s.code)).toEqual(["CODE1", "CODE2", "CODE3"]);
    expect(seen[0]).toEqual(scan(1, "2026-11-30T10:00:01.000Z"));
    expect(r.sent.map((x) => x.result)).toEqual(["CODE1", "CODE2", "CODE3"]);
    expect(await q.count()).toBe(0);
  });

  it("stops at a retryable failure and keeps the rest for the next flush", async () => {
    let fail = true;
    const sent: string[] = [];
    const q = new OfflineQueue({
      storage: memoryStorage(),
      send: async (s) => {
        if (s.code === "CODE2" && fail) throw new Error("offline");
        sent.push(s.code);
      },
    });
    for (let i = 1; i <= 3; i++) await q.enqueue(scan(i, `2026-11-30T10:00:0${i}.000Z`));
    const first = await q.flush();
    expect(first.remaining).toBe(2);
    expect(sent).toEqual(["CODE1"]);
    expect(await q.count()).toBe(2);
    fail = false;
    await q.flush();
    expect(sent).toEqual(["CODE1", "CODE2", "CODE3"]);
    expect(await q.count()).toBe(0);
  });

  it("drops a scan the server refuses for good and carries on", async () => {
    const dropped: string[] = [];
    const q = new OfflineQueue({
      storage: memoryStorage(),
      send: async (s) => {
        if (s.code === "CODE1") throw new Error("bad request");
        return s.code;
      },
      isRetryable: () => false,
      onDropped: (s) => dropped.push(s.code),
    });
    await q.enqueue(scan(1, "2026-11-30T10:00:01.000Z"));
    await q.enqueue(scan(2, "2026-11-30T10:00:02.000Z"));
    const r = await q.flush();
    expect(dropped).toEqual(["CODE1"]);
    expect(r.sent.map((x) => x.scan.code)).toEqual(["CODE2"]);
    expect(await q.count()).toBe(0);
  });

  it("server-side dedupe: a retried scan is sent again with the same clientScanId", async () => {
    const ids: string[] = [];
    let calls = 0;
    const q = new OfflineQueue({
      storage: memoryStorage(),
      send: async (s) => {
        ids.push(s.clientScanId);
        if (calls++ === 0) throw new Error("timeout after the server saved it");
      },
    });
    await q.enqueue(scan(7, "2026-11-30T10:00:00.000Z"));
    await q.flush();
    await q.flush();
    expect(ids).toEqual(["id-7", "id-7"]);
  });

  it("shares one run when flush is called twice at once", async () => {
    let calls = 0;
    const q = new OfflineQueue({ storage: memoryStorage(), send: async () => void calls++ });
    await q.enqueue(scan(1, "2026-11-30T10:00:00.000Z"));
    await Promise.all([q.flush(), q.flush()]);
    expect(calls).toBe(1);
  });

  it("flushes on the online event and reports the count to subscribers", async () => {
    const target = new EventTarget() as EventTarget & { navigator: { onLine: boolean } };
    target.navigator = { onLine: false };
    const sent: string[] = [];
    const q = new OfflineQueue({ storage: memoryStorage(), send: async (s) => void sent.push(s.code) });
    const counts: number[] = [];
    q.subscribe((n) => counts.push(n));
    await q.enqueue(scan(1, "2026-11-30T10:00:00.000Z"));
    await q.enqueue(scan(2, "2026-11-30T10:00:01.000Z"));
    const detach = q.attach(target);
    expect(sent).toEqual([]); // offline: nothing sent yet
    target.navigator.onLine = true;
    target.dispatchEvent(new Event("online"));
    await q.flush(); // the run started by the event
    expect(sent).toEqual(["CODE1", "CODE2"]);
    expect(counts.at(-1)).toBe(0);
    expect(counts).toContain(2);
    detach();
  });

  it("has no IndexedDB storage where IndexedDB is missing (Node)", () => {
    expect(indexedDbStorage("x", undefined)).toBeNull();
  });
});
