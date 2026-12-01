"use client";

import { LoadError, t, useLoad, when } from "@/components/hq/hqShared";
import { Code, Empty, Loading, PageTitle, Pill, Table, Td } from "@/components/ui";
import { getUnaccounted } from "@/lib/api/hq";

export default function UnaccountedPage() {
  const { data, error, reload } = useLoad(getUnaccounted);

  return (
    <div className="space-y-4">
      <PageTitle eyebrow={t("eyebrow")} title={t("uaTitle")} subtitle={t("uaSubtitle")} />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading>{t("loading")}</Loading>}
      {data && (
        <Table
          head={[t("uaColDb"), t("uaColMode"), t("uaColUnaccounted"), t("uaColLastScan")]}
          align={["left", "left", "right", "left"]}
          empty={data.length === 0 ? <Empty>{t("uaEmpty")}</Empty> : undefined}
        >
          {data.map((r) => (
            <tr key={r.dbId} data-testid="unaccounted-row">
              <Td>
                <div className="font-medium">{r.name}</div>
                <Code>{r.partnerCode}</Code>
              </Td>
              <Td>
                <Pill tone={r.complianceMode === "FULL" ? "ok" : "warn"}>{r.complianceMode === "FULL" ? t("modeFULL") : t("modeASSISTED")}</Pill>
              </Td>
              <Td className={r.unaccounted > 0 ? "text-right font-semibold text-danger" : "text-right"}>{r.unaccounted}</Td>
              <Td className="whitespace-nowrap">{when(r.lastScanAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
