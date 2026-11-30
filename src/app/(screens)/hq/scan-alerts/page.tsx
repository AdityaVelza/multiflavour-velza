"use client";

import { useCallback, useState } from "react";
import { LoadError, statusText, t, useLoad, when } from "@/components/hq/hqShared";
import { Card, Code, Empty, Field, Loading, PageTitle, Pill, Select, type PillTone } from "@/components/ui";
import { getScanAlerts, SCAN_ALERT_REASONS, type ScanAlertReason } from "@/lib/api/hq";
import type { HqKey } from "@/lib/i18n/hq";

const reasonLabel = (r: ScanAlertReason) => t(`reason_${r}` as HqKey);
const TONE: Partial<Record<ScanAlertReason, PillTone>> = { SEEN_AFTER_NOT_RECEIVED: "danger", RECALLED: "danger", WRONG_RECEIVER: "warn", NOT_RECEIVED: "warn" };

export default function ScanAlertsPage() {
  const [reason, setReason] = useState<ScanAlertReason | "">("");
  const load = useCallback(() => getScanAlerts(reason || null), [reason]);
  const { data, error, reload } = useLoad(load);

  return (
    <div className="space-y-4">
      <PageTitle eyebrow={t("eyebrow")} title={t("saTitle")} subtitle={t("saSubtitle")} />
      <div className="max-w-sm">
        <Field label={t("saFilterLabel")}>
          <Select className="min-h-12" value={reason} onChange={(e) => setReason(e.target.value as ScanAlertReason | "")}>
            <option value="">{t("saAll")}</option>
            {SCAN_ALERT_REASONS.map((r) => (
              <option key={r} value={r}>
                {reasonLabel(r)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground" data-testid="scan-alert-count">
        {data ? t("saCount", { n: data.length }) : ""}
      </p>
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading>{t("loading")}</Loading>}
      {data && data.length === 0 && <Empty>{t("saEmpty")}</Empty>}
      {data && data.length > 0 && (
        <ul className="space-y-3" data-testid="scan-alert-list">
          {data.map((a) => (
            <li key={a.id} data-reason={a.reason}>
              <Card>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={TONE[a.reason] ?? "neutral"} dot>
                      {reasonLabel(a.reason)}
                    </Pill>
                    <Code>{a.code}</Code>
                  </div>
                  <p className="text-sm font-medium">{statusText(a.statusLine)}</p>
                  <p className="text-sm text-foreground-2">
                    {a.partnerName} · {when(a.at)}
                  </p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
