"use client";

// Typed client for the DB / Retailer single scan screen (design doc sections 7 and 9).
// Proposed contract (backend to build): POST /api/scan, POST /api/scan/undo, GET /api/shipments?open=1,
// POST /api/shipments/:id/short. "Sending to" partners come from the existing GET /api/dispatch
// (same list the Dispatch page uses) until GET /api/partners/mine exists.
// With NEXT_PUBLIC_SCAN_MOCK=1 every call goes to the in-memory mock in ./scanMock instead.

import { api } from "@/lib/client";
import type { Partner, PartnerType } from "@/lib/core/types";
import * as mock from "./scanMock";

export const SCAN_MOCK = process.env.NEXT_PUBLIC_SCAN_MOCK === "1";

export type ScanOutcome = "RECEIVED" | "DISPATCHED" | "ALREADY_IN_STOCK" | "ERROR";

export interface ScanRequest {
  code: string;
  destinationId?: string;
  /** Unique per scan (uuid): a retry of the same scan never counts twice. */
  clientScanId: string;
  /** When the scan happened on the device (ISO), kept even when it syncs later. */
  scannedAt: string;
}

export interface ScanItem {
  code: string;
  kind: "LOT" | "PACK";
  lotType?: "CASE" | "TRAY";
  /** Short human status, e.g. "In your stock" / "In transit to DB-1". */
  statusLine: string;
}

export interface ShipmentProgress {
  id: string;
  received: number;
  expected: number;
}

export interface ScanResponse {
  outcome: ScanOutcome;
  item: ScanItem;
  message: string;
  shipment?: ShipmentProgress;
  /** ISO time until which /api/scan/undo is accepted. */
  undoUntil?: string;
  autoOpened?: boolean;
  /** Assumption: the sender's name for an incoming item ("Receiving from …"). */
  fromName?: string;
  /** Assumption: the receiver's name for a dispatch. */
  toName?: string;
  /** Assumption: ERROR because a second scan needs a destination; nothing was recorded. */
  needsDestination?: boolean;
}

export interface MyPartner {
  id: string;
  name: string;
  partnerCode: string;
  type: PartnerType;
}

export interface OpenShipment {
  id: string;
  fromName: string;
  received: number;
  expected: number;
  missingCodes: string[];
}

export type ShortReason = "NOT_DELIVERED" | "DAMAGED_IN_TRANSIT" | "OTHER";

export interface ShortRequest {
  codes: string[];
  reason: ShortReason;
  note?: string;
}

export function postScan(req: ScanRequest): Promise<ScanResponse> {
  return SCAN_MOCK ? mock.scan(req) : api<ScanResponse>("/api/scan", { body: req });
}

export function undoScan(clientScanId: string): Promise<{ ok: boolean; message: string }> {
  return SCAN_MOCK ? mock.undo(clientScanId) : api("/api/scan/undo", { body: { clientScanId } });
}

export async function getMyPartners(): Promise<MyPartner[]> {
  if (SCAN_MOCK) return mock.partners();
  // Existing route: the partners this user may dispatch to.
  const r = await api<{ destinations: Partner[] }>("/api/dispatch");
  return r.destinations.map((p) => ({ id: p.id, name: p.name, partnerCode: p.id, type: p.type }));
}

export async function getOpenShipments(): Promise<OpenShipment[]> {
  if (SCAN_MOCK) return mock.openShipments();
  const r = await api<OpenShipment[] | { shipments: OpenShipment[] }>("/api/shipments?open=1");
  return Array.isArray(r) ? r : r.shipments;
}

export function markShort(shipmentId: string, req: ShortRequest): Promise<{ ok: boolean; message?: string }> {
  return SCAN_MOCK ? mock.short(shipmentId, req) : api(`/api/shipments/${encodeURIComponent(shipmentId)}/short`, { body: req });
}

/** Tells the mock which role is scanning (the real server knows it from the session). No-op without the mock. */
export function setScanRole(role: string | null) {
  if (SCAN_MOCK) mock.setRole(role);
}

export function newClientScanId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Older browsers / non-secure origins: RFC 4122 v4 from Math.random (only needs to be unique per device).
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
