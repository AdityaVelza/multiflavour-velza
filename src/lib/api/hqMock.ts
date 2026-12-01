// In-memory stand-in for the proposed HQ API (NEXT_PUBLIC_SCAN_MOCK=1 only), so the HQ screens can be built and
// tested before the backend exists. State lives for one page load. Sample partners: SS-MH-001 (Super Stockist),
// DB-MH-014 / DB-MH-015 (Distributors), RT-MH-031 / RT-MH-032 (Retailers).
// Rules simulated: release / write-off remove the code from quarantine (unknown code → error); a DB area already
// held by another DB → error (DB territories are exclusive, design doc section 3).

import type { HqShipment, QuarantineItem, ScanAlert, ScanAlertReason, ShortReport, Territories, UnaccountedRow } from "./hq";

const LATENCY_MS = 120;
const wait = <T>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(structuredClone(v)), LATENCY_MS));
const fail = (message: string): Promise<never> => new Promise((_, rej) => setTimeout(() => rej(new Error(message)), LATENCY_MS));
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const SS1 = "Pune Super Stockist (SS-MH-001)";
const DB14 = "Kothrud Distributors (DB-MH-014)";
const DB15 = "Hadapsar Traders (DB-MH-015)";
const RT31 = "Camp Kirana (RT-MH-031)";
const RT32 = "Shivaji Nagar Stores (RT-MH-032)";

let quarantine: QuarantineItem[] = [
  { code: "ORC2611000041", kind: "LOT", lotType: "CASE", statusLine: `Damaged at SS – ${SS1}`, reason: "Case crushed in transit", since: ago(95) },
  { code: "GAT2611000007", kind: "LOT", lotType: "TRAY", statusLine: `Damaged at Distributor – ${DB14}`, reason: "Tray wet, labels peeling", since: ago(60 * 26) },
  { code: "ORP2611004412", kind: "PACK", statusLine: `Damaged at Retailer – ${RT31}`, reason: "Seal broken", since: ago(30) },
  { code: "NSP2611000980", kind: "PACK", statusLine: `Damaged at Retailer – ${RT32}`, reason: "Pack dented", since: ago(60 * 50) },
];

const ALERTS: ScanAlert[] = [
  { id: "SA-1", code: "ORC2611000052", reason: "WRONG_RECEIVER", partnerName: DB15, at: ago(12), statusLine: `In transit to ${DB14}` },
  { id: "SA-2", code: "XXP9999999999", reason: "UNKNOWN_CODE", partnerName: RT31, at: ago(40), statusLine: "Unknown code" },
  { id: "SA-3", code: "ORP2611004410", reason: "DUPLICATE", partnerName: RT32, at: ago(75), statusLine: `At Retailer – ${RT32}` },
  { id: "SA-4", code: "GAC2610000003", reason: "RECALLED", partnerName: DB14, at: ago(60 * 5), statusLine: "Batch recalled" },
  { id: "SA-5", code: "ORC2611000041", reason: "QUARANTINED", partnerName: SS1, at: ago(90), statusLine: `Damaged at SS – ${SS1}` },
  { id: "SA-6", code: "ORP2611003301", reason: "SEEN_AFTER_NOT_RECEIVED", partnerName: RT31, at: ago(20), statusLine: `Sent to ${DB14}, never received; seen at ${RT31}` },
  { id: "SA-7", code: "GAP2611001120", reason: "SEEN_AFTER_NOT_RECEIVED", partnerName: RT32, at: ago(60 * 30), statusLine: `Sent to ${DB15}, never received; seen at ${RT32}` },
  { id: "SA-8", code: "ORC2611000060", reason: "NOT_RECEIVED", partnerName: DB14, at: ago(60 * 52), statusLine: `In transit to ${DB14}` },
];

const SHIPMENTS: HqShipment[] = [
  { id: "SH-2611-018", fromName: SS1, toName: DB14, received: 48, expected: 50, openedAt: ago(60 * 20) },
  { id: "SH-2611-021", fromName: DB14, toName: RT31, received: 3, expected: 6, openedAt: ago(140) },
  { id: "SH-2611-024", fromName: SS1, toName: DB15, received: 0, expected: 24, openedAt: ago(35) },
];

const SHORTS: ShortReport[] = [
  { shipmentId: "SH-2611-018", codes: ["ORP2611003301", "ORP2611003302"], reason: "NOT_DELIVERED", note: "Driver says 2 packs left at depot", by: DB14, at: ago(60 * 3) },
  { shipmentId: "SH-2611-009", codes: ["GAC2611000011"], reason: "DAMAGED_IN_TRANSIT", by: DB15, at: ago(60 * 28) },
];

const UNACCOUNTED: UnaccountedRow[] = [
  { dbId: "DB-14", partnerCode: "DB-MH-014", name: "Kothrud Distributors", complianceMode: "FULL", unaccounted: 2, lastScanAt: ago(15) },
  { dbId: "DB-15", partnerCode: "DB-MH-015", name: "Hadapsar Traders", complianceMode: "ASSISTED", unaccounted: 37, lastScanAt: ago(60 * 49) },
  { dbId: "DB-16", partnerCode: "DB-MH-016", name: "Nashik Road Agencies", complianceMode: "ASSISTED", unaccounted: 0, lastScanAt: null },
];

const territories: Territories = {
  states: ["Maharashtra", "Goa", "Gujarat", "Karnataka", "Madhya Pradesh", "Telangana"],
  ss: [
    { id: "SS-1", partnerCode: "SS-MH-001", name: "Pune Super Stockist", states: ["Maharashtra", "Goa"] },
    { id: "SS-2", partnerCode: "SS-GJ-002", name: "Surat Super Stockist", states: ["Gujarat"] },
  ],
  db: [
    { id: "DB-14", partnerCode: "DB-MH-014", name: "Kothrud Distributors", areas: ["411038", "411029"] },
    { id: "DB-15", partnerCode: "DB-MH-015", name: "Hadapsar Traders", areas: ["411028"] },
    { id: "DB-16", partnerCode: "DB-MH-016", name: "Nashik Road Agencies", areas: [] },
  ],
};

export function getQuarantine() {
  return wait(quarantine);
}

function decide(code: string): Promise<void> {
  if (!quarantine.some((q) => q.code === code)) return fail(`${code} is not in quarantine`);
  quarantine = quarantine.filter((q) => q.code !== code);
  return wait(undefined);
}
export const releaseQuarantine = decide;
export const writeOffQuarantine = decide;

export function getScanAlerts(reason: ScanAlertReason | null) {
  return wait(reason ? ALERTS.filter((a) => a.reason === reason) : ALERTS);
}

export function getOpenShipments() {
  return wait(SHIPMENTS);
}

export function getShortReports() {
  return wait(SHORTS);
}

export function getUnaccounted() {
  return wait(UNACCOUNTED);
}

export function getTerritories() {
  return wait(territories);
}

export function saveSsStates(id: string, states: string[]): Promise<void> {
  const ss = territories.ss.find((s) => s.id === id);
  if (!ss) return fail("Unknown Super Stockist");
  ss.states = [...states];
  return wait(undefined);
}

export function saveDbAreas(id: string, areas: string[]): Promise<void> {
  const db = territories.db.find((d) => d.id === id);
  if (!db) return fail("Unknown Distributor");
  for (const a of areas) {
    const owner = territories.db.find((d) => d.id !== id && d.areas.includes(a));
    if (owner) return fail(`Area ${a} already belongs to ${owner.name} (${owner.partnerCode})`);
  }
  db.areas = [...areas];
  return wait(undefined);
}
