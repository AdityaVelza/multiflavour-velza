"use client";

import { useState, type FormEvent } from "react";
import { ActionResult, LoadError, t, useLoad } from "@/components/hq/hqShared";
import { Button, Card, Field, Input, Loading, PageTitle, Select, type Tone } from "@/components/ui";
import { getTerritories, saveDbAreas, saveSsStates, type Territories } from "@/lib/api/hq";
import { errorText } from "@/lib/client";

type Result = { tone: Tone; text: string } | null;

export default function TerritoriesPage() {
  const { data, error, reload } = useLoad(getTerritories);
  const [result, setResult] = useState<Result>(null);

  return (
    <div className="space-y-4">
      <PageTitle eyebrow={t("eyebrow")} title={t("tTitle")} subtitle={t("tSubtitle")} />
      <ActionResult result={result} />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading>{t("loading")}</Loading>}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <SsForm data={data} onResult={setResult} onSaved={reload} />
          <DbForm data={data} onResult={setResult} onSaved={reload} />
        </div>
      )}
    </div>
  );
}

function SsForm({ data, onResult, onSaved }: { data: Territories; onResult: (r: Result) => void; onSaved: () => void }) {
  const [id, setId] = useState(data.ss[0]?.id ?? "");
  const ss = data.ss.find((s) => s.id === id);
  const [picked, setPicked] = useState<{ id: string; states: string[] } | null>(null);
  const states = picked?.id === id ? picked.states : (ss?.states ?? []);
  const [busy, setBusy] = useState(false);

  function toggle(s: string) {
    setPicked({ id, states: states.includes(s) ? states.filter((x) => x !== s) : [...states, s] });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ss) return;
    onResult(null);
    setBusy(true);
    try {
      await saveSsStates(ss.id, states);
      onResult({ tone: "ok", text: t("tSavedSs", { name: ss.name }) });
      setPicked(null);
      onSaved();
    } catch (err) {
      onResult({ tone: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("tSs")}>
      <form onSubmit={submit} className="space-y-4" aria-label={t("tSs")}>
        <Field label={t("tChooseSs")}>
          <Select className="min-h-12" value={id} onChange={(e) => setId(e.target.value)}>
            {data.ss.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.partnerCode})
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[0.8125rem] font-semibold text-foreground-2">{t("tStates")}</legend>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {data.states.map((s) => (
              <label key={s} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-muted">
                <input type="checkbox" className="size-5" checked={states.includes(s)} onChange={() => toggle(s)} />
                <span className="text-sm">{s}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" className="min-h-12 sm:w-auto" loading={busy} disabled={!ss}>
          {t("tSave")}
        </Button>
      </form>
    </Card>
  );
}

function DbForm({ data, onResult, onSaved }: { data: Territories; onResult: (r: Result) => void; onSaved: () => void }) {
  const [id, setId] = useState(data.db[0]?.id ?? "");
  const db = data.db.find((d) => d.id === id);
  const [typed, setTyped] = useState<{ id: string; text: string } | null>(null);
  const text = typed?.id === id ? typed.text : (db?.areas ?? []).join(", ");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!db) return;
    const areas = [...new Set(text.split(",").map((a) => a.trim()).filter(Boolean))];
    onResult(null);
    setBusy(true);
    try {
      await saveDbAreas(db.id, areas);
      onResult({ tone: "ok", text: t("tSavedDb", { name: db.name }) });
      setTyped(null);
      onSaved();
    } catch (err) {
      onResult({ tone: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("tDb")}>
      <form onSubmit={submit} className="space-y-4" aria-label={t("tDb")}>
        <Field label={t("tChooseDb")}>
          <Select className="min-h-12" value={id} onChange={(e) => setId(e.target.value)}>
            {data.db.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.partnerCode})
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("tAreas")} hint={t("tAreasHint")}>
          <Input className="min-h-12" value={text} placeholder={t("tNone")} onChange={(e) => setTyped({ id, text: e.target.value })} />
        </Field>
        <Button type="submit" className="min-h-12 sm:w-auto" loading={busy} disabled={!db}>
          {t("tSave")}
        </Button>
      </form>
    </Card>
  );
}
