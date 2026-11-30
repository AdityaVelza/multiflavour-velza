"use client";

// Arriving shipments (design doc 9): "Shipment S-123: 48 of 50 received – 2 missing" with a progress bar, and
// "Mark as short" (pick the missing codes, a reason and an optional note) in the app's confirmation dialog.

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button, Card, Code, Field, Input, Select } from "@/components/ui";
import { markShort, type OpenShipment, type ShortReason } from "@/lib/api/scan";
import { errorText } from "@/lib/client";
import type { ScanKey } from "@/lib/i18n/scan";

type T = (key: ScanKey, vars?: Record<string, string | number>) => string;

export function shipmentLine(t: T, s: { id: string; received: number; expected: number }) {
  const missing = Math.max(0, s.expected - s.received);
  return missing ? t("shipmentProgressMissing", { id: s.id, received: s.received, expected: s.expected, missing }) : t("shipmentProgress", { id: s.id, received: s.received, expected: s.expected });
}

export function ShipmentPanel({ shipments, t, onShort }: { shipments: OpenShipment[]; t: T; onShort: (message: string) => void }) {
  const [open, setOpen] = useState<OpenShipment | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [reason, setReason] = useState<ShortReason>("NOT_DELIVERED");
  const [note, setNote] = useState("");

  if (!shipments.length) return null;

  const start = (s: OpenShipment) => {
    setCodes(s.missingCodes);
    setReason("NOT_DELIVERED");
    setNote("");
    setOpen(s);
  };

  return (
    <Card title={t("shipmentsTitle")}>
      <ul className="space-y-4">
        {shipments.map((s) => {
          const pct = s.expected ? Math.round((s.received / s.expected) * 100) : 0;
          const line = shipmentLine(t, s);
          return (
            <li key={s.id} data-testid="shipment" data-shipment={s.id} className="space-y-2">
              <p className="text-sm font-semibold text-foreground" data-testid="shipment-line">
                {line}
              </p>
              <p className="text-xs text-muted-foreground">{t("shipmentFrom", { name: s.fromName })}</p>
              <div role="progressbar" aria-label={line} aria-valuemin={0} aria-valuemax={s.expected} aria-valuenow={s.received} className="h-3 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-success transition-[width] duration-300" style={{ width: `${pct}%` }} />
              </div>
              {s.missingCodes.length > 0 && (
                <Button variant="secondary" className="min-h-12 w-full sm:w-auto" onClick={() => start(s)}>
                  {t("markShort")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!open}
        title={open ? t("markShortTitle", { id: open.id }) : ""}
        confirmLabel={t("markShortConfirm")}
        onClose={() => setOpen(null)}
        onConfirm={async () => {
          if (!open) return;
          if (!codes.length) throw new Error(t("pickAtLeastOne"));
          try {
            await markShort(open.id, { codes, reason, note: note.trim() || undefined });
          } catch (e) {
            throw new Error(errorText(e));
          }
          onShort(t("shortDone", { id: open.id, count: codes.length }));
        }}
      >
        {open && (
          <div className="space-y-4">
            <p>{t("markShortIntro")}</p>
            <fieldset className="space-y-1">
              <legend className="mb-1.5 text-[0.8125rem] font-semibold text-foreground-2">{t("missingCodes")}</legend>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-muted">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={codes.length === open.missingCodes.length}
                  onChange={(e) => setCodes(e.target.checked ? open.missingCodes : [])}
                />
                <span className="font-semibold">{t("selectAll")}</span>
              </label>
              {open.missingCodes.map((c) => (
                <label key={c} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-muted">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-primary"
                    checked={codes.includes(c)}
                    onChange={(e) => setCodes((cur) => (e.target.checked ? [...cur, c] : cur.filter((x) => x !== c)))}
                  />
                  <Code>{c}</Code>
                </label>
              ))}
            </fieldset>
            <Field label={t("reason")}>
              <Select value={reason} onChange={(e) => setReason(e.target.value as ShortReason)} className="min-h-12">
                <option value="NOT_DELIVERED">{t("reasonNotDelivered")}</option>
                <option value="DAMAGED_IN_TRANSIT">{t("reasonDamaged")}</option>
                <option value="OTHER">{t("reasonOther")}</option>
              </Select>
            </Field>
            <Field label={t("note")} hint={t("noteHint")}>
              <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="min-h-12" />
            </Field>
          </div>
        )}
      </ConfirmDialog>
    </Card>
  );
}
