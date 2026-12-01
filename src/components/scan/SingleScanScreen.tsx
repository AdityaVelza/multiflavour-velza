"use client";

// Single scan screen for Distributors and Retailers (design doc 7 and 9). One scanner for everything: the first scan
// of a code at this partner receives it, the second sends it to the partner chosen in "Sending to" (a Retailer's
// second scan only says "Already in your stock"). The server decides the outcome; this screen shows it, keeps the
// last 20 scans, warns about double scans (Undo for 1 minute), shows arriving shipments and queues scans offline.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScanInput } from "@/components/ScanInput";
import { flashLogged } from "@/components/ScanLoggedFlash";
import { useSession } from "@/components/session";
import { Button, Card, Notice, PageTitle } from "@/components/ui";
import { getMyPartners, getOpenShipments, newClientScanId, postScan, SCAN_MOCK, setScanRole, undoScan, type MyPartner, type OpenShipment, type ScanRequest, type ScanResponse } from "@/lib/api/scan";
import { errorText } from "@/lib/client";
import { notifyDataChanged } from "@/lib/events";
import { translator } from "@/lib/i18n";
import { scanMessages } from "@/lib/i18n/scan";
import type { QueuedScan } from "@/lib/scan/offlineQueue";
import { RECENT_LIMIT, RecentScans, type RecentScan } from "./RecentScans";
import { ScanFlash, type Flash } from "./ScanFlash";
import { SENDING_TO_ID, SendingToPicker } from "./SendingToPicker";
import { ShipmentPanel, shipmentLine } from "./ShipmentPanel";
import { isNetworkError, useScanQueue } from "./useScanQueue";

/** Same code again within this time = "Scanned twice – check first". */
export const DOUBLE_SCAN_MS = 5_000;
const UNDO_MS = 60_000;
const DESTINATION_KEY = "velza-scan-destination";

interface DoubleScan {
  code: string;
  clientScanId: string;
  until: number;
}

export function SingleScanScreen() {
  const { role, user } = useSession();
  const retailer = role === "RETAILER";
  const t = useMemo(() => translator(scanMessages), []);
  const destKey = `${DESTINATION_KEY}:${user?.id ?? ""}`;

  useEffect(() => setScanRole(role), [role]);

  // ── Sending to ────────────────────────────────────────────────────────────────────────────────────────
  const [partners, setPartners] = useState<MyPartner[] | null>(null);
  const [partnersError, setPartnersError] = useState<string | null>(null);
  const [destination, setDestinationState] = useState("");
  useEffect(() => {
    if (retailer) return;
    let live = true;
    getMyPartners()
      .then((list) => {
        if (!live) return;
        setPartners(list);
        const saved = window.localStorage.getItem(destKey) ?? "";
        if (saved && list.some((p) => p.id === saved)) setDestinationState(saved);
      })
      .catch((e) => live && (setPartners([]), setPartnersError(errorText(e))));
    return () => {
      live = false;
    };
  }, [retailer, destKey]);
  const setDestination = (id: string) => {
    setDestinationState(id);
    try {
      if (id) window.localStorage.setItem(destKey, id);
      else window.localStorage.removeItem(destKey);
    } catch {
      // private mode: the choice lasts for this visit only
    }
  };

  // ── Shipments ─────────────────────────────────────────────────────────────────────────────────────────
  const [shipments, setShipments] = useState<OpenShipment[]>([]);
  const reloadShipments = useCallback(() => {
    getOpenShipments()
      .then(setShipments)
      .catch(() => undefined); // the list is extra information; scanning works without it
  }, []);
  useEffect(() => reloadShipments(), [reloadShipments]);

  // ── Result, announcement, recent scans ────────────────────────────────────────────────────────────────
  const [flash, setFlash] = useState<Flash | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [recent, setRecent] = useState<RecentScan[]>([]);
  const [needsDestination, setNeedsDestination] = useState<string | null>(null);
  const [doubleScan, setDoubleScan] = useState<DoubleScan | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [undoing, setUndoing] = useState(false);
  const flashKey = useRef(0);
  const lastSeen = useRef(new Map<string, number>());
  const received = useRef(new Set<string>()); // codes this screen saw received (no destination → ask before sending)

  const announce = useCallback((text: string) => {
    // Clear first so the same words twice in a row are still read out.
    setAnnouncement("");
    setTimeout(() => setAnnouncement(text), 50);
  }, []);

  const outcomeTitle = useCallback(
    (kind: Flash["kind"]): string =>
      ({
        RECEIVED: t("outcomeReceived"),
        DISPATCHED: t("outcomeDispatched"),
        ALREADY_IN_STOCK: t("outcomeAlreadyInStock"),
        ERROR: t("outcomeError"),
        QUEUED: t("outcomeQueued"),
        NEEDS_DESTINATION: t("sendingToNone"),
      })[kind],
    [t],
  );

  const upsertRecent = useCallback((entry: RecentScan) => {
    setRecent((list) => {
      const i = list.findIndex((r) => r.id === entry.id);
      if (i >= 0) return list.map((r, j) => (j === i ? entry : r));
      return [entry, ...list].slice(0, RECENT_LIMIT);
    });
  }, []);

  /** Shows a server answer: flash, announcement, recent list, shipments, double-scan warning. */
  const showResult = useCallback(
    (req: Pick<ScanRequest, "code" | "clientScanId" | "scannedAt">, res: ScanResponse, double: boolean, live: boolean) => {
      const kind = res.outcome;
      const title = outcomeTitle(kind);
      const message = kind === "RECEIVED" ? t("receivedMessage") : kind === "DISPATCHED" ? (res.toName ? t("dispatchedTo", { name: res.toName }) : res.message || t("dispatchedMessage")) : kind === "ALREADY_IN_STOCK" ? "" : res.message;
      const notes: string[] = [];
      if (kind === "RECEIVED" && res.fromName) notes.push(t("receivingFrom", { name: res.fromName }));
      if (res.shipment) notes.push(shipmentLine(t, res.shipment));
      if (kind === "RECEIVED") received.current.add(res.item.code);
      if (kind === "DISPATCHED") received.current.delete(res.item.code);
      upsertRecent({ id: req.clientScanId, code: res.item.code || req.code, kind, label: title, message: kind === "ALREADY_IN_STOCK" ? "" : message, at: req.scannedAt });
      if (live) {
        setFlash({ key: ++flashKey.current, kind, code: res.item.code || req.code, title, message, notes, autoOpenedText: res.autoOpened ? t("caseOpened") : undefined });
        announce([title, res.item.code || req.code, message, ...notes, res.autoOpened ? t("caseOpened") : ""].filter(Boolean).join(". "));
        if (kind === "RECEIVED" || kind === "DISPATCHED") flashLogged();
        if (double && (kind === "RECEIVED" || kind === "DISPATCHED")) {
          const until = res.undoUntil ? Date.parse(res.undoUntil) : Date.now() + UNDO_MS;
          setNotice(null);
          setDoubleScan({ code: res.item.code || req.code, clientScanId: req.clientScanId, until });
          setNow(Date.now());
        }
      }
      if (kind === "RECEIVED" || kind === "DISPATCHED") {
        notifyDataChanged();
        reloadShipments();
      }
    },
    [announce, outcomeTitle, reloadShipments, t, upsertRecent],
  );

  // ── Offline queue ─────────────────────────────────────────────────────────────────────────────────────
  const onSynced = useCallback((scan: QueuedScan, res: ScanResponse) => showResult(scan, res, false, false), [showResult]);
  const onDropped = useCallback(
    (scan: QueuedScan, error: unknown) => upsertRecent({ id: scan.clientScanId, code: scan.code, kind: "ERROR", label: t("outcomeError"), message: errorText(error), at: scan.scannedAt }),
    [t, upsertRecent],
  );
  const queue = useScanQueue(onSynced, onDropped);

  const queueScan = useCallback(
    async (req: ScanRequest) => {
      await queue.enqueue({ clientScanId: req.clientScanId, scannedAt: req.scannedAt, code: req.code, destinationId: req.destinationId });
      upsertRecent({ id: req.clientScanId, code: req.code, kind: "QUEUED", label: t("outcomeQueued"), message: t("recentWaiting"), at: req.scannedAt });
      setFlash({ key: ++flashKey.current, kind: "QUEUED", code: req.code, title: t("outcomeQueued"), message: t("announceQueued", { code: req.code }), notes: [] });
      announce(t("announceQueued", { code: req.code }));
    },
    [announce, queue, t, upsertRecent],
  );

  const askForDestination = useCallback(
    (code: string) => {
      setNeedsDestination(code);
      setFlash({ key: ++flashKey.current, kind: "NEEDS_DESTINATION", code, title: t("sendingToNone"), message: t("chooseDestinationThen"), notes: [] });
      announce(`${t("chooseDestination", { code })} ${t("chooseDestinationThen")}`);
      document.getElementById(SENDING_TO_ID)?.focus();
    },
    [announce, t],
  );

  // ── A scan ────────────────────────────────────────────────────────────────────────────────────────────
  const onScan = useCallback(
    async (code: string) => {
      const at = Date.now();
      const prev = lastSeen.current.get(code);
      const double = prev !== undefined && at - prev <= DOUBLE_SCAN_MS;
      lastSeen.current.set(code, at);

      // A code this screen received is going out next: without a destination, ask first and send nothing.
      if (!retailer && !destination && received.current.has(code)) {
        askForDestination(code);
        return;
      }
      setNeedsDestination(null);
      const req: ScanRequest = { code, clientScanId: newClientScanId(), scannedAt: new Date(at).toISOString(), ...(!retailer && destination ? { destinationId: destination } : {}) };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueScan(req);
        return;
      }
      try {
        const res = await postScan(req);
        if (res.needsDestination) {
          askForDestination(code);
          return;
        }
        showResult(req, res, double, true);
      } catch (e) {
        if (isNetworkError(e)) {
          await queueScan(req);
          return;
        }
        const message = errorText(e);
        upsertRecent({ id: req.clientScanId, code, kind: "ERROR", label: t("outcomeError"), message, at: req.scannedAt });
        setFlash({ key: ++flashKey.current, kind: "ERROR", code, title: t("outcomeError"), message, notes: [] });
        announce(`${t("outcomeError")}. ${code}. ${message}`);
      }
    },
    [announce, askForDestination, destination, queueScan, retailer, showResult, t, upsertRecent],
  );

  // ── Undo (double scan) ────────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!doubleScan) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= doubleScan.until) setDoubleScan(null);
    }, 1000);
    return () => clearInterval(id);
  }, [doubleScan]);
  const secondsLeft = doubleScan ? Math.max(0, Math.ceil((doubleScan.until - now) / 1000)) : 0;

  const undo = async () => {
    if (!doubleScan) return;
    setUndoing(true);
    try {
      const r = await undoScan(doubleScan.clientScanId);
      if (!r.ok) throw new Error(r.message);
      const text = t("undone", { code: doubleScan.code });
      setRecent((list) => list.map((s) => (s.id === doubleScan.clientScanId ? { ...s, undone: true } : s)));
      // The code goes back to where it was: a received code is again waiting to go out, a dispatch comes back.
      lastSeen.current.delete(doubleScan.code);
      setNotice({ tone: "ok", text });
      announce(text);
      setDoubleScan(null);
      setFlash(null); // the big card showed the scan that was just undone
      notifyDataChanged();
      reloadShipments();
    } catch (e) {
      const text = t("undoFailed", { message: errorText(e) });
      setNotice({ tone: "error", text });
      announce(text);
    } finally {
      setUndoing(false);
    }
  };

  const queueText = queue.count === 1 ? t("pendingBannerOne") : t("pendingBanner", { count: queue.count });
  const offlineText = queue.count === 0 ? t("offlineNoQueue") : queue.count === 1 ? t("offlineBannerOne") : t("offlineBanner", { count: queue.count });

  return (
    <>
      <PageTitle eyebrow={t("pageEyebrow")} title={t("pageTitle")} subtitle={retailer ? undefined : t("pageSubtitle")} />

      {/* One live region for every result (the flash below is visual). */}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="scan-announcement">
        {announcement}
      </p>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-6">
        <div className="space-y-4">
          {(!queue.online || queue.count > 0) && (
            <div data-testid="offline-banner">
              <Notice tone="warn">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{queue.online ? queueText : offlineText}</span>
                  {queue.online && queue.count > 0 && (
                    <Button variant="secondary" className="min-h-12" onClick={() => void queue.flush()} loading={queue.syncing}>
                      {queue.syncing ? t("syncing") : t("syncNow")}
                    </Button>
                  )}
                </div>
              </Notice>
            </div>
          )}

          <Card>
            <div className="space-y-4">
              {!retailer && (
                <SendingToPicker
                  partners={partners}
                  value={destination}
                  onChange={setDestination}
                  label={t("sendingTo")}
                  placeholder={t("sendingToNone")}
                  hint={partnersError ?? t("sendingToHint")}
                  loadingText={t("sendingToLoading")}
                  emptyText={t("sendingToEmpty")}
                  error={needsDestination && !destination ? t("chooseDestination", { code: needsDestination }) : null}
                />
              )}
              {needsDestination && destination && (
                <Button className="min-h-12 w-full" onClick={() => void onScan(needsDestination)} data-testid="send-pending">
                  {t("sendNow", { code: needsDestination })}
                </Button>
              )}
              <ScanInput onScan={onScan} label={t("scanLabel")} placeholder={t("scanPlaceholder")} validate={!SCAN_MOCK} autoStartCamera large />
            </div>
          </Card>

          {doubleScan && (
            <div data-testid="double-scan" className="animate-rise-in rounded-card border-2 border-warning-line bg-warning-soft px-4 py-4">
              <p className="text-lg font-bold text-foreground">{t("scannedTwice")}</p>
              <p className="mt-1 text-sm text-foreground-2">{t("scannedTwiceHint", { code: doubleScan.code })}</p>
              <Button variant="secondary" className="mt-3 min-h-12 w-full sm:w-auto" onClick={undo} loading={undoing}>
                {t("undoSeconds", { seconds: secondsLeft })}
              </Button>
            </div>
          )}
          {notice && (
            <Notice tone={notice.tone === "ok" ? "ok" : "error"}>
              <span data-testid="scan-notice">{notice.text}</span>
            </Notice>
          )}

          {flash && <ScanFlash flash={flash} />}
        </div>

        <div className="space-y-4">
          <ShipmentPanel
            shipments={shipments}
            t={t}
            onShort={(text) => {
              announce(text);
              setNotice({ tone: "ok", text });
              reloadShipments();
            }}
          />
          <RecentScans items={recent} title={t("recentTitle")} empty={t("recentEmpty")} />
        </div>
      </div>
    </>
  );
}
