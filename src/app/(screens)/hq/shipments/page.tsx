"use client";

import { LoadError, t, useLoad, when } from "@/components/hq/hqShared";
import { Card, Code, Empty, Loading, PageTitle, Pill } from "@/components/ui";
import { getOpenShipments, getShortReports } from "@/lib/api/hq";
import type { HqKey } from "@/lib/i18n/hq";

const shortLabel = (r: string) => (["NOT_DELIVERED", "DAMAGED_IN_TRANSIT", "OTHER"].includes(r) ? t(`short_${r}` as HqKey) : r);

export default function ShipmentsPage() {
  const open = useLoad(getOpenShipments);
  const shorts = useLoad(getShortReports);

  return (
    <div className="space-y-4">
      <PageTitle eyebrow={t("eyebrow")} title={t("shTitle")} subtitle={t("shSubtitle")} />
      <Card title={t("shOpen")}>
        {open.error && <LoadError error={open.error} onRetry={open.reload} />}
        {!open.data && !open.error && <Loading>{t("loading")}</Loading>}
        {open.data && open.data.length === 0 && <Empty>{t("shOpenEmpty")}</Empty>}
        {open.data && open.data.length > 0 && (
          <ul className="divide-y divide-line" data-testid="open-shipments">
            {open.data.map((s) => {
              const pct = s.expected ? Math.round((s.received / s.expected) * 100) : 0;
              return (
                <li key={s.id} className="space-y-1.5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Code>{s.id}</Code>
                    <span className="text-sm font-medium">{t("shRoute", { from: s.fromName, to: s.toName })}</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={t("shProgress", { received: s.received, expected: s.expected })}
                    aria-valuemin={0}
                    aria-valuemax={s.expected}
                    aria-valuenow={s.received}
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-sm text-foreground-2">
                    {t("shProgress", { received: s.received, expected: s.expected })} · {t("shOpenedAt", { when: when(s.openedAt) })}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card title={t("shShorts")}>
        {shorts.error && <LoadError error={shorts.error} onRetry={shorts.reload} />}
        {!shorts.data && !shorts.error && <Loading>{t("loading")}</Loading>}
        {shorts.data && shorts.data.length === 0 && <Empty>{t("shShortsEmpty")}</Empty>}
        {shorts.data && shorts.data.length > 0 && (
          <ul className="divide-y divide-line" data-testid="short-reports">
            {shorts.data.map((r) => (
              <li key={`${r.shipmentId}|${r.at}`} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{t("shShipment", { id: r.shipmentId })}</span>
                  <Pill tone="warn">{shortLabel(r.reason)}</Pill>
                  <Pill tone="muted">{t("shCodes", { n: r.codes.length })}</Pill>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {r.codes.map((c) => (
                    <Code key={c}>{c}</Code>
                  ))}
                </div>
                {r.note && <p className="text-sm text-foreground-2">{r.note}</p>}
                <p className="text-xs text-muted-foreground">{t("shBy", { by: r.by, when: when(r.at) })}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
