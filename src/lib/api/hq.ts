"use client";

// Typed client for the HQ (TRACE_OWNER) screens: quarantine, scan alerts, shipments and short reports, unaccounted
// stock per DB, territories (design doc sections 5.3, 9 and 10.1). Proposed contract (backend to build):
//   GET  /api/hq/quarantine                      → { items: QuarantineItem[] }
//   POST /api/hq/quarantine/:code/release        → { ok: true }
//   POST /api/hq/quarantine/:code/write-off      → { ok: true }   (final: the code becomes DESTROYED)
//   GET  /api/hq/scan-alerts?reason=             → { items: ScanAlert[] }
//   GET  /api/hq/shipments?open=1                → { items: HqShipment[] }
//   GET  /api/hq/short-reports                   → { items: ShortReport[] }
//   GET  /api/hq/unaccounted                     → { items: UnaccountedRow[] }
//   GET  /api/hq/territories                     → Territories
//   PUT  /api/hq/territories/ss/:id  { states }  → { ok: true }
//   PUT  /api/hq/territories/db/:id  { areas }   → { ok: true }   (409 when an area already belongs to another DB)
// With NEXT_PUBLIC_SCAN_MOCK=1 every call goes to the in-memory mock in ./hqMock instead.

import { api } from "@/lib/client";
import * as mock from "./hqMock";

export const HQ_MOCK = process.env.NEXT_PUBLIC_SCAN_MOCK === "1";

export interface QuarantineItem {
  code: string;
  kind: "LOT" | "PACK";
  lotType?: "CASE" | "TRAY";
  statusLine: string;
  reason: string;
  /** ISO time it was quarantined. */
  since: string;
}

export const SCAN_ALERT_REASONS = [
  "WRONG_RECEIVER",
  "UNKNOWN_CODE",
  "DUPLICATE",
  "RECALLED",
  "QUARANTINED",
  "SEEN_AFTER_NOT_RECEIVED",
  "NOT_RECEIVED",
] as const;
export type ScanAlertReason = (typeof SCAN_ALERT_REASONS)[number];

export interface ScanAlert {
  id: string;
  code: string;
  reason: ScanAlertReason;
  partnerName: string;
  at: string;
  statusLine: string;
}

export interface HqShipment {
  id: string;
  fromName: string;
  toName: string;
  received: number;
  expected: number;
  openedAt: string;
}

export interface ShortReport {
  shipmentId: string;
  codes: string[];
  reason: string;
  note?: string;
  by: string;
  at: string;
}

export type ComplianceMode = "FULL" | "ASSISTED";

export interface UnaccountedRow {
  dbId: string;
  partnerCode: string;
  name: string;
  complianceMode: ComplianceMode;
  unaccounted: number;
  lastScanAt: string | null;
}

export interface SsTerritory {
  id: string;
  partnerCode: string;
  name: string;
  states: string[];
}

export interface DbTerritory {
  id: string;
  partnerCode: string;
  name: string;
  areas: string[];
}

export interface Territories {
  ss: SsTerritory[];
  db: DbTerritory[];
  /** States HQ can pick from. */
  states: string[];
}

const enc = encodeURIComponent;
const items = <T>(p: Promise<{ items: T[] }>) => p.then((r) => r.items);

export function getQuarantine(): Promise<QuarantineItem[]> {
  return HQ_MOCK ? mock.getQuarantine() : items(api<{ items: QuarantineItem[] }>("/api/hq/quarantine"));
}

export function releaseQuarantine(code: string): Promise<void> {
  return HQ_MOCK ? mock.releaseQuarantine(code) : api(`/api/hq/quarantine/${enc(code)}/release`, { method: "POST", body: {} }).then(() => undefined);
}

export function writeOffQuarantine(code: string): Promise<void> {
  return HQ_MOCK ? mock.writeOffQuarantine(code) : api(`/api/hq/quarantine/${enc(code)}/write-off`, { method: "POST", body: {} }).then(() => undefined);
}

export function getScanAlerts(reason?: ScanAlertReason | null): Promise<ScanAlert[]> {
  if (HQ_MOCK) return mock.getScanAlerts(reason ?? null);
  return items(api<{ items: ScanAlert[] }>(`/api/hq/scan-alerts${reason ? `?reason=${reason}` : ""}`));
}

export function getOpenShipments(): Promise<HqShipment[]> {
  return HQ_MOCK ? mock.getOpenShipments() : items(api<{ items: HqShipment[] }>("/api/hq/shipments?open=1"));
}

export function getShortReports(): Promise<ShortReport[]> {
  return HQ_MOCK ? mock.getShortReports() : items(api<{ items: ShortReport[] }>("/api/hq/short-reports"));
}

export function getUnaccounted(): Promise<UnaccountedRow[]> {
  return HQ_MOCK ? mock.getUnaccounted() : items(api<{ items: UnaccountedRow[] }>("/api/hq/unaccounted"));
}

export function getTerritories(): Promise<Territories> {
  return HQ_MOCK ? mock.getTerritories() : api<Territories>("/api/hq/territories");
}

export function saveSsStates(id: string, states: string[]): Promise<void> {
  return HQ_MOCK ? mock.saveSsStates(id, states) : api(`/api/hq/territories/ss/${enc(id)}`, { method: "PUT", body: { states } }).then(() => undefined);
}

export function saveDbAreas(id: string, areas: string[]): Promise<void> {
  return HQ_MOCK ? mock.saveDbAreas(id, areas) : api(`/api/hq/territories/db/${enc(id)}`, { method: "PUT", body: { areas } }).then(() => undefined);
}
