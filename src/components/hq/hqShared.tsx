"use client";

// Small helpers shared by the HQ screens (quarantine, scan alerts, shipments, unaccounted, territories).

import { useCallback, useEffect, useState } from "react";
import { Button, Notice, type Tone } from "@/components/ui";
import { errorText } from "@/lib/client";
import { translator } from "@/lib/i18n";
import { hqMessages } from "@/lib/i18n/hq";
import { buildStatusLine, formatIstDateTime } from "@/lib/statusLine";

export const t = translator(hqMessages);

/** "1 Dec 2026, 3:10 PM" (IST, 12-hour). */
export const when = (iso: string | null | undefined) => (iso ? formatIstDateTime(iso) : t("never"));

/** The server's status line (buildStatusLine always prefers it). */
export const statusText = (statusLine: string | null | undefined) => buildStatusLine({ statusLine, current: { stage: "" } }) ?? "";

/** Loads data from a client function; `reload` fetches again. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    let cancelled = false;
    load().then(
      (d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      },
      (e) => !cancelled && setError(errorText(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [load, tick]);
  return { data, error, reload };
}

/** Polite live region for action results (always rendered so screen readers pick up changes). */
export function ActionResult({ result }: { result: { tone: Tone; text: string } | null }) {
  return (
    <div aria-live="polite" role="status" data-testid="hq-result">
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </div>
  );
}

export function LoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Notice tone="error">
      {error}{" "}
      <Button variant="secondary" className="ml-2 min-h-12 w-auto" onClick={onRetry}>
        {t("retry")}
      </Button>
    </Notice>
  );
}

export const kindLabel = (kind: "LOT" | "PACK", lotType?: "CASE" | "TRAY") =>
  kind === "PACK" ? t("kindPack") : lotType === "TRAY" ? t("kindTray") : lotType === "CASE" ? t("kindCase") : t("kindLot");
