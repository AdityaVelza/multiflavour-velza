// In-memory stand-in for the proposed single scan API (NEXT_PUBLIC_SCAN_MOCK=1 only), so the screen can be built and
// tested before the backend exists. State lives for one page load. Rules simulated (design doc 7 and 9):
// - per-code scan count at this partner: 1st = RECEIVED, 2nd = DISPATCHED (needs destinationId); a Retailer's 2nd
//   scan = ALREADY_IN_STOCK; a 3rd = ERROR (already sent on);
// - "UNKNOWN…" → ERROR "Unknown code"; "RECALL…" → ERROR "Recalled – do not sell";
// - a pack from a sealed case (code containing "SEALED") → autoOpened when it is dispatched;
// - shipment S-123 from the Super Stockist: 50 expected (S123-01 … S123-50), 48 already received;
// - dedupe by clientScanId; undo within 60 s.

import type { MyPartner, OpenShipment, ScanItem, ScanRequest, ScanResponse, ShortRequest } from "./scan";

const UNDO_MS = 60_000;
const LATENCY_MS = 120;
const SENDER = "Sharma Super Stockist (SS-1)";

interface Record_ {
  code: string;
  prevCount: number;
  shipmentId?: string;
  response: ScanResponse;
  undone: boolean;
}

interface MockShipment {
  id: string;
  fromName: string;
  expected: string[];
  received: Set<string>;
  closed: boolean;
}

const PARTNERS: MyPartner[] = [
  { id: "RT-1", name: "Camp Kirana", partnerCode: "RT0001", type: "RETAILER" },
  { id: "RT-2", name: "Shivaji Nagar Stores", partnerCode: "RT0002", type: "RETAILER" },
  { id: "DB-2", name: "Kothrud Distributors", partnerCode: "DB0002", type: "DB" },
];

function initialShipments(): MockShipment[] {
  const expected = Array.from({ length: 50 }, (_, i) => `S123-${String(i + 1).padStart(2, "0")}`);
  return [{ id: "S-123", fromName: SENDER, expected, received: new Set(expected.slice(0, 48)), closed: false }];
}

let role: string | null = null;
let counts = new Map<string, number>();
let records = new Map<string, Record_>();
let shipments = initialShipments();

/** Test helper: start again from the seeded state. */
export function reset() {
  counts = new Map();
  records = new Map();
  shipments = initialShipments();
}

export function setRole(r: string | null) {
  role = r;
}

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, LATENCY_MS));

function itemOf(code: string, statusLine: string): ScanItem {
  const pack = code.length === 17 || code.startsWith("PACK") || code.includes("SEALED");
  return pack ? { code, kind: "PACK", statusLine } : { code, kind: "LOT", lotType: code.startsWith("TRAY") ? "TRAY" : "CASE", statusLine };
}

const progress = (s: MockShipment) => ({ id: s.id, received: s.received.size, expected: s.expected.length });

export async function scan(req: ScanRequest): Promise<ScanResponse> {
  await wait();
  const seen = records.get(req.clientScanId);
  if (seen) return seen.response; // a retry of the same scan never counts twice
  const code = req.code.trim().toUpperCase();
  const prevCount = counts.get(code) ?? 0;
  const keep = (response: ScanResponse, shipmentId?: string) => {
    records.set(req.clientScanId, { code, prevCount, shipmentId, response, undone: false });
    return response;
  };

  if (code.startsWith("UNKNOWN")) return keep({ outcome: "ERROR", item: itemOf(code, "Unknown"), message: "Unknown code" });
  if (code.startsWith("RECALL")) return keep({ outcome: "ERROR", item: itemOf(code, "Recalled"), message: "Recalled – do not sell" });

  const undoUntil = new Date(Date.now() + UNDO_MS).toISOString();
  if (prevCount === 0) {
    const ship = shipments.find((s) => !s.closed && s.expected.includes(code));
    if (ship) ship.received.add(code);
    counts.set(code, 1);
    return keep(
      {
        outcome: "RECEIVED",
        item: itemOf(code, "In your stock"),
        message: "Received into your stock",
        fromName: ship?.fromName ?? SENDER,
        shipment: ship ? progress(ship) : undefined,
        undoUntil,
      },
      ship?.id,
    );
  }
  if (prevCount === 1) {
    if (role === "RETAILER") {
      // Not recorded: a retailer's second scan is ignored (returns go through Damaged/Returns).
      return { outcome: "ALREADY_IN_STOCK", item: itemOf(code, "In your stock"), message: "Already in your stock" };
    }
    const to = PARTNERS.find((p) => p.id === req.destinationId);
    if (!to) {
      // Nothing recorded, not kept: the same scan may be sent again once a destination is chosen.
      return { outcome: "ERROR", item: itemOf(code, "In your stock"), message: "Choose who you are sending this to", needsDestination: true };
    }
    counts.set(code, 2);
    const item = itemOf(code, `In transit to ${to.name}`);
    return keep({ outcome: "DISPATCHED", item, message: `Sent to ${to.name}`, toName: to.name, undoUntil, autoOpened: item.kind === "PACK" && code.includes("SEALED") });
  }
  return keep({ outcome: "ERROR", item: itemOf(code, "Sent on"), message: "Already sent on – it is no longer in your stock" });
}

export async function undo(clientScanId: string): Promise<{ ok: boolean; message: string }> {
  await wait();
  const r = records.get(clientScanId);
  if (!r || r.undone || r.response.outcome === "ERROR") return { ok: false, message: "Nothing to undo" };
  if (!r.response.undoUntil || Date.now() > Date.parse(r.response.undoUntil)) return { ok: false, message: "Undo is only possible for 1 minute" };
  r.undone = true;
  counts.set(r.code, r.prevCount);
  if (r.shipmentId) shipments.find((s) => s.id === r.shipmentId)?.received.delete(r.code);
  return { ok: true, message: `Last scan of ${r.code} undone` };
}

export async function partners(): Promise<MyPartner[]> {
  await wait();
  return PARTNERS.map((p) => ({ ...p }));
}

export async function openShipments(): Promise<OpenShipment[]> {
  await wait();
  return shipments
    .filter((s) => !s.closed)
    .map((s) => ({ ...progress(s), fromName: s.fromName, missingCodes: s.expected.filter((c) => !s.received.has(c)) }));
}

export async function short(shipmentId: string, req: ShortRequest): Promise<{ ok: boolean; message?: string }> {
  await wait();
  const s = shipments.find((x) => x.id === shipmentId && !x.closed);
  if (!s) throw new Error("Shipment not found or already closed");
  if (!req.codes.length) throw new Error("Pick at least one missing code");
  const bad = req.codes.filter((c) => !s.expected.includes(c) || s.received.has(c));
  if (bad.length) throw new Error(`Not missing from this shipment: ${bad.join(", ")}`);
  s.closed = true;
  return { ok: true, message: `Shipment ${s.id} closed as short` };
}
