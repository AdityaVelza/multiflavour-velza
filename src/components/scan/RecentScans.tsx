"use client";

// The last 20 scans on this device: code, result and time (India time, 12-hour clock).

import { Card, Code, cx, Pill, type PillTone } from "@/components/ui";
import type { FlashKind } from "./ScanFlash";

export interface RecentScan {
  /** The scan's clientScanId. */
  id: string;
  code: string;
  kind: Exclude<FlashKind, "NEEDS_DESTINATION">;
  label: string;
  message: string;
  /** ISO time of the scan on the device. */
  at: string;
  undone?: boolean;
}

export const RECENT_LIMIT = 20;

const IST = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
export const istTime = (iso: string) => IST.format(new Date(iso));

const TONE: Record<RecentScan["kind"], PillTone> = {
  RECEIVED: "ok",
  DISPATCHED: "strong",
  ALREADY_IN_STOCK: "neutral",
  ERROR: "danger",
  QUEUED: "warn",
};

export function RecentScans({ items, title, empty }: { items: RecentScan[]; title: string; empty: string }) {
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="divide-y divide-line" data-testid="recent-scans">
          {items.map((s) => (
            <li key={s.id} data-code={s.code} data-outcome={s.kind} data-undone={s.undone || undefined} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <Code>{s.code}</Code>
              <Pill tone={s.undone ? "muted" : TONE[s.kind]} className={cx(s.undone && "line-through")}>
                {s.label}
              </Pill>
              <span className="min-w-0 flex-1 text-foreground-2">{s.message}</span>
              <time dateTime={s.at} className="text-xs text-muted-foreground tabular">
                {istTime(s.at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
