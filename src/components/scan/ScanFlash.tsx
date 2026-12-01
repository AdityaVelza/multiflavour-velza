"use client";

// The big result panel after each scan: green Received, blue Sent, red error (server message), neutral
// "Already in your stock", amber when the scan waits for a destination or for the internet.
// Colour is never the only signal: each state has its own icon and word.

import type { ComponentType } from "react";
import { IconCircleCheck, IconCircleX, IconInfo, IconPackageOpen, IconTriangleAlert, IconTruck, IconWifiOff, type IconProps } from "@/components/icons";
import { Code, cx } from "@/components/ui";

export type FlashKind = "RECEIVED" | "DISPATCHED" | "ALREADY_IN_STOCK" | "ERROR" | "QUEUED" | "NEEDS_DESTINATION";

export interface Flash {
  key: number;
  kind: FlashKind;
  code: string;
  title: string;
  message: string;
  /** Extra lines: "Receiving from …", "Case opened automatically". */
  notes: string[];
  /** "Case opened automatically" when the server opened a sealed case for this pack. */
  autoOpenedText?: string;
}

const STYLE: Record<FlashKind, { box: string; icon: string; Icon: ComponentType<IconProps> }> = {
  RECEIVED: { box: "border-success-line bg-success-soft", icon: "text-success", Icon: IconCircleCheck },
  DISPATCHED: { box: "border-info-line bg-info-soft", icon: "text-info", Icon: IconTruck },
  ALREADY_IN_STOCK: { box: "border-line-strong bg-surface-2", icon: "text-foreground-2", Icon: IconInfo },
  ERROR: { box: "border-danger-line bg-danger-soft", icon: "text-danger", Icon: IconCircleX },
  QUEUED: { box: "border-warning-line bg-warning-soft", icon: "text-warning", Icon: IconWifiOff },
  NEEDS_DESTINATION: { box: "border-warning-line bg-warning-soft", icon: "text-warning", Icon: IconTriangleAlert },
};

export function ScanFlash({ flash }: { flash: Flash }) {
  const s = STYLE[flash.kind];
  return (
    <div
      key={flash.key}
      data-testid="scan-flash"
      data-outcome={flash.kind}
      className={cx("animate-rise-in rounded-card border-2 px-4 py-4 sm:px-5 sm:py-5", s.box)}
    >
      <div className="flex items-start gap-3">
        <s.Icon size={36} className={cx("shrink-0", s.icon)} />
        <div className="min-w-0 flex-1">
          <p className={cx("text-2xl font-bold leading-tight tracking-[-0.01em] sm:text-3xl", flash.kind === "ERROR" ? "text-danger" : "text-foreground")}>{flash.title}</p>
          <p className="mt-1 break-all text-sm text-foreground-2">
            <Code>{flash.code}</Code>
          </p>
          {flash.message && flash.message !== flash.title && <p className="mt-2 text-base font-medium text-foreground">{flash.message}</p>}
          {flash.notes.map((n) => (
            <p key={n} className="mt-1.5 text-sm text-foreground-2">
              {n}
            </p>
          ))}
          {flash.autoOpenedText && (
            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-foreground" data-testid="auto-opened">
              <IconPackageOpen size={16} />
              {flash.autoOpenedText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
