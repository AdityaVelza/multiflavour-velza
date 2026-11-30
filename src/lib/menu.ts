// Navigation per role. Each role sees only its own portal.

import type { Role } from "@/lib/core/types";
import { hqMessages } from "@/lib/i18n/hq";
import { scanMessages } from "@/lib/i18n/scan";

export interface MenuItem {
  href: string;
  label: string;
  description: string;
}

const receive: MenuItem = { href: "/receive", label: "Receive", description: "Scan IN lots and packs arriving at your location" };
const dispatch: MenuItem = { href: "/dispatch", label: "Dispatch", description: "Scan OUT down the chain with an invoice/challan" };
const openLot: MenuItem = { href: "/open-lot", label: "Open lot", description: "Open a case or tray so its packs can move one by one" };
const stock: MenuItem = { href: "/stock", label: "My stock", description: "Lots and packs at, leaving and arriving at your location" };
const containers: MenuItem = { href: "/containers", label: "Containers", description: "Shipping containers from the plant to Customs" };
const details: MenuItem = { href: "/details", label: "Product details", description: "Scan a code: batch, manufacture and expiry date, and where it came from" };
// Distributors and Retailers: one screen replaces Receive, Dispatch and Open lot (design doc section 7).
const scan: MenuItem = { href: "/scan", label: scanMessages.en.menuLabel, description: scanMessages.en.menuDescription };
const damaged: MenuItem = { href: "/damaged", label: "Damaged", description: "Report a damaged case, tray or pack; see everything reported damaged here" };

const hq = hqMessages.en;

export const MENU: Record<Role, MenuItem[]> = {
  ADMIN: [
    { href: "/admin/partners", label: "Partners", description: "Register partners (each gets its ID and sign-in) and assign them" },
    { href: "/admin/users", label: "Sign-ins & passwords", description: "Sign-in IDs, new passwords, Velza staff sign-ins" },
    { href: "/admin/devices", label: "Devices", description: "Manufacturer PCs that generate codes" },
    { href: "/admin/reference", label: "Countries & flavours", description: "Code lists used inside every code" },
    { href: "/admin/pools", label: "Batch code pools", description: "Issue random batch codes to devices" },
    { href: "/admin/settings", label: "Settings", description: "Alert threshold, sticker sizes, public URL" },
    { ...details, description: "Scan a code: the full chain with dates and invoices, holder, status, dates" },
  ],
  OPERATOR: [
    { href: "/operator/new", label: "New print order", description: "Guided questions → batch codes → stickers" },
    { href: "/operator/orders", label: "Print orders", description: "History; open the print view again" },
    // Cases and trays leave the plant only in a container to Customs (no loose Dispatch since 16 Nov 2026).
    { ...containers, description: "Load cases and trays into a shipping container and dispatch it to Customs" },
    { href: "/operator/reprint", label: "Reprint", description: "Reprint a damaged sticker (same code, reason logged)" },
    { href: "/operator/void", label: "Void lot", description: "Void an unpasted or misprinted lot" },
    stock,
    damaged,
  ],
  // Product details is not on the Manufacturer, Distributor or Retailer menus (UI change, 30 Nov 2026).
  QC: [{ href: "/qc/verify", label: "Verify", description: "Scan a lot and each of its packs, then confirm" }, stock],
  // Customs (partner type WAREHOUSE) receives the plant's containers, clears them and supplies Super Stockists; it never opens lots.
  WAREHOUSE: [receive, { ...containers, description: "Containers from the plant: receive by scanning the number on Receive, then Mark cleared" }, dispatch, stock, details, damaged],
  // Super Stockist: no Open lot screen (the server opens a lot automatically when its packs move, schema v12).
  SS: [receive, dispatch, stock, details, damaged, { href: "/my-partners", label: "My partners", description: "The distributors and retailers assigned to you and their stock" }],
  DB: [scan, stock, damaged, { href: "/my-partners", label: "My retailers", description: "The retailers assigned to you and their stock" }],
  RETAILER: [scan, stock, damaged],
  TRACE_OWNER: [
    { href: "/hq", label: "Dashboard", description: "Status counts, stock by location, in transit, alerts" },
    { href: "/hq/search", label: "Search code", description: "Status, location, parent/children and full timeline" },
    { href: "/hq/alerts", label: "Alerts", description: "Not received, wrong receiver, unknown, duplicate, blocked" },
    { href: "/hq/batches", label: "Batches & recall", description: "Batch report and recall" },
    { href: "/hq/quarantine", label: hq.menuQuarantine, description: hq.menuQuarantineDesc },
    { href: "/hq/scan-alerts", label: hq.menuScanAlerts, description: hq.menuScanAlertsDesc },
    { href: "/hq/shipments", label: hq.menuShipments, description: hq.menuShipmentsDesc },
    { href: "/hq/unaccounted", label: hq.menuUnaccounted, description: hq.menuUnaccountedDesc },
    { href: "/hq/territories", label: hq.menuTerritories, description: hq.menuTerritoriesDesc },
    containers,
    { href: "/hq/scans", label: "Scan audit", description: "Every scan, success or failure" },
    { ...details, description: "Scan a code: the full chain with dates and invoices, holder, status, dates" },
  ],
  // Velza field staff have no portal and no sign-in: they use the public product check (/check → /t/<code>).
  VELZA_FIELD: [],
};

/** Roles whose start screen is the big Receive / Dispatch choice. */
export const RECEIVE_DISPATCH_HOME_ROLES: readonly Role[] = ["SS", "WAREHOUSE"];

/** The public product check used by Velza field staff. */
export const PUBLIC_CHECK_PATH = "/check";

/** Pages every signed-in user may open, whatever the role. */
export const COMMON_PATHS = ["/", "/account"];

/**
 * Pages a role may still open by address although they are no longer in its menu. Distributors and Retailers moved
 * to the single scan screen; the old Receive / Dispatch / Open lot pages stay reachable until /api/scan is live
 * (and for the existing end-to-end script).
 */
export const EXTRA_PATHS: Partial<Record<Role, string[]>> = {
  DB: [receive.href, dispatch.href, openLot.href],
  RETAILER: [receive.href, openLot.href],
};

/** Roles whose home page is the single scan screen. */
export const SCAN_HOME_ROLES: readonly Role[] = ["DB", "RETAILER"];

/** Which roles may open a path (anything else shows "not part of your portal"). */
export function rolesForPath(pathname: string): Role[] {
  const matches = (href: string) => pathname === href || (href !== "/hq" && pathname.startsWith(href + "/")) || (href === "/hq" && pathname === "/hq");
  const roles = (Object.keys(MENU) as Role[]).filter((r) => MENU[r].some((m) => matches(m.href)) || (EXTRA_PATHS[r] ?? []).some(matches));
  return roles;
}
