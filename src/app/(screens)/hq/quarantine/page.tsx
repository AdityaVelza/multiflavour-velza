"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ActionResult, kindLabel, LoadError, statusText, t, useLoad, when } from "@/components/hq/hqShared";
import { Button, Card, Code, Empty, Loading, PageTitle, Pill, type Tone } from "@/components/ui";
import { getQuarantine, releaseQuarantine, writeOffQuarantine, type QuarantineItem } from "@/lib/api/hq";
import { errorText } from "@/lib/client";

export default function QuarantinePage() {
  const { data, error, reload } = useLoad(getQuarantine);
  const [result, setResult] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [writeOff, setWriteOff] = useState<QuarantineItem | null>(null);

  async function release(code: string) {
    setResult(null);
    setBusy(code);
    try {
      await releaseQuarantine(code);
      setResult({ tone: "ok", text: t("qReleased", { code }) });
      reload();
    } catch (e) {
      setResult({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageTitle eyebrow={t("eyebrow")} title={t("qTitle")} subtitle={t("qSubtitle")} />
      <ActionResult result={result} />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading>{t("loading")}</Loading>}
      {data && data.length === 0 && <Empty>{t("qEmpty")}</Empty>}
      {data && data.length > 0 && (
        <ul className="space-y-3" data-testid="quarantine-list">
          {data.map((q) => (
            <li key={q.code} data-code={q.code}>
              <Card>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Code>{q.code}</Code>
                      <Pill tone="muted">{kindLabel(q.kind, q.lotType)}</Pill>
                    </div>
                    <p className="text-sm font-medium">{statusText(q.statusLine)}</p>
                    <p className="text-sm text-foreground-2">
                      <span className="font-semibold">{t("qReason")}:</span> {q.reason}
                    </p>
                    <p className="text-xs text-muted-foreground">{t("qSince", { when: when(q.since) })}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button className="min-h-12 flex-1 sm:w-auto sm:flex-none" loading={busy === q.code} disabled={!!busy} onClick={() => release(q.code)} aria-label={`${t("qRelease")} ${q.code}`}>
                      {t("qRelease")}
                    </Button>
                    <Button variant="danger" className="min-h-12 flex-1 sm:w-auto sm:flex-none" disabled={!!busy} onClick={() => setWriteOff(q)} aria-label={`${t("qWriteOff")} ${q.code}`}>
                      {t("qWriteOff")}
                    </Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!writeOff}
        title={writeOff ? t("qConfirmTitle", { code: writeOff.code }) : ""}
        confirmLabel={t("qConfirmButton")}
        onClose={() => setWriteOff(null)}
        onConfirm={async () => {
          if (!writeOff) return;
          setResult(null);
          await writeOffQuarantine(writeOff.code);
          setResult({ tone: "ok", text: t("qWrittenOff", { code: writeOff.code }) });
          reload();
        }}
      >
        {t("qConfirmBody")}
      </ConfirmDialog>
    </div>
  );
}
