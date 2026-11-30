"use client";

import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAction } from "@/components/useAction";
import { useApi } from "@/components/useApi";
import { Button, Card, Code, Empty, Field, fmtTime, Input, Loading, Notice, PageTitle, Pill, Select, Table, Td } from "@/components/ui";
import { api, errorText } from "@/lib/client";
import type { BatchPlan } from "@/lib/core/types";

interface PlantView {
  manufacturer: { id: string; name: string; active: boolean };
  available: number;
  used: number;
  plans: BatchPlan[];
}

interface PlansView {
  flavours: { code: string; name: string }[];
  plants: PlantView[];
}

/** Today's date in India (the server refuses a manufacture date after it). */
function todayIst() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export default function PoolsPage() {
  const { data: view, error, loading, reload } = useApi<PlansView>("/api/admin/pools");
  const [plant, setPlant] = useState("");
  const [code, setCode] = useState("");
  const [flavour, setFlavour] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [removing, setRemoving] = useState<BatchPlan | null>(null);

  const plants = view?.plants ?? [];
  const activePlants = plants.filter((p) => p.manufacturer.active);
  // Only one plant to choose from: choose it for the person.
  const plantId = plant || (activePlants.length === 1 ? activePlants[0].manufacturer.id : "");
  const flavourName = (c: string) => view?.flavours.find((f) => f.code === c)?.name ?? c;
  const today = todayIst();

  const [adding, runAdd] = useAction(async () => {
    setMsg(null);
    try {
      const r = await api<BatchPlan>("/api/admin/pools", { body: { manufacturerId: plantId, code, flavour, mfgDate, expiryDate } });
      setMsg({ tone: "ok", text: `Added batch ${r.code} · ${flavourName(r.flavour)} (Mfg ${r.mfgDate}, Exp ${r.expiryDate})` });
      // Keep plant, batch no and dates: the next entry is often the same batch no in another flavour.
      setFlavour("");
      reload();
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    }
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    void runAdd();
  }

  async function remove() {
    if (!removing) return;
    await api(`/api/admin/pools?id=${encodeURIComponent(removing.id)}`, { method: "DELETE" });
    setMsg({ tone: "ok", text: `Removed batch ${removing.code} · ${flavourName(removing.flavour)}` });
    setRemoving(null);
    reload();
  }

  return (
    <>
      <PageTitle
        title="Batch code pools"
        subtitle="Enter each batch by hand: batch no, flavour, manufacture date and expiry date. The plant's operator chooses it on a new print order. A batch no can be entered once per flavour."
      />
      {msg && (
        <Notice tone={msg.tone} className="mb-4">
          {msg.text}
        </Notice>
      )}
      {error && (
        <Notice tone="error" className="mb-4">
          {error}
        </Notice>
      )}

      <Card title="Add a batch" className="mb-4">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <Field label="Plant">
            <Select value={plantId} onChange={(e) => setPlant(e.target.value)} required>
              <option value="">Choose…</option>
              {plants.map(({ manufacturer: m }) => (
                <option key={m.id} value={m.id} disabled={!m.active}>
                  {m.name} ({m.id}){m.active ? "" : " — inactive"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Batch no">
            <Input
              value={code}
              maxLength={6}
              placeholder="DH3493"
              autoComplete="off"
              spellCheck={false}
              className="font-mono uppercase"
              onChange={(e) => setCode(e.target.value.replace(/\s+/g, "").toUpperCase())}
              required
            />
          </Field>
          <Field label="Flavour">
            <Select value={flavour} onChange={(e) => setFlavour(e.target.value)} required>
              <option value="">Choose…</option>
              {(view?.flavours ?? []).map((f) => (
                <option key={f.code} value={f.code}>
                  {f.name} ({f.code})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Manufacturing date">
            <Input type="date" value={mfgDate} max={today} onChange={(e) => setMfgDate(e.target.value)} required />
          </Field>
          <Field label="Expiry date">
            <Input type="date" value={expiryDate} min={mfgDate || undefined} onChange={(e) => setExpiryDate(e.target.value)} required />
          </Field>
          <Button type="submit" loading={adding} disabled={adding}>
            Add batch
          </Button>
        </form>
      </Card>

      {loading && !view && <Loading />}
      <div className="space-y-4">
        {plants.map(({ manufacturer: m, available, used, plans }) => (
          <Card
            key={m.id}
            title={
              <span>
                {m.name} <span className="font-normal text-muted-foreground">· {m.id}</span>
              </span>
            }
          >
            <p className="mb-2 text-sm text-muted-foreground">
              <b>{available}</b> available · {used} used
            </p>
            <Table head={["Batch no", "Flavour", "Mfg date", "Expiry date", "Status", "Added", ""]} empty={plans.length ? null : <Empty>No batches yet. Add one above.</Empty>}>
              {plans.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <Code>{p.code}</Code>
                  </Td>
                  <Td>{flavourName(p.flavour)}</Td>
                  <Td className="whitespace-nowrap">{p.mfgDate}</Td>
                  <Td className="whitespace-nowrap">{p.expiryDate}</Td>
                  <Td>
                    <Pill tone={p.status === "USED" ? "muted" : "ok"} dot className="uppercase">
                      {p.status === "USED" ? "Used" : "Available"}
                    </Pill>
                  </Td>
                  <Td>{fmtTime(p.status === "USED" ? p.usedAt : p.createdAt)}</Td>
                  <Td>
                    {p.status === "AVAILABLE" && (
                      <Button variant="secondary" aria-label={`Remove batch ${p.code} ${flavourName(p.flavour)}`} onClick={() => setRemoving(p)}>
                        Remove
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          </Card>
        ))}
      </div>

      <ConfirmDialog open={!!removing} title="Remove this batch?" confirmLabel="Remove batch" onConfirm={remove} onClose={() => setRemoving(null)}>
        {removing && (
          <p>
            Batch <Code>{removing.code}</Code> · {flavourName(removing.flavour)} will be taken off the plant&apos;s list. The operator can no longer choose it.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
