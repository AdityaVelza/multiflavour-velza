// Every text of the HQ screens: quarantine, scan alerts, shipments, unaccounted stock, territories (design doc 9, 10).
// English only for now; Hindi and Marathi fill the same keys later (see ./index.ts).

import type { Messages } from "./index";

const en = {
  // Menu
  menuQuarantine: "Quarantine",
  menuQuarantineDesc: "Damaged items waiting for HQ: release or write off",
  menuScanAlerts: "Scan alerts",
  menuScanAlertsDesc: "Wrong scans, including codes seen after they were never received",
  menuShipments: "Shipments",
  menuShipmentsDesc: "Open shipments and short-delivery reports",
  menuUnaccounted: "Unaccounted stock",
  menuUnaccountedDesc: "Per distributor: sent, minus delivered, minus in stock",
  menuTerritories: "Territories",
  menuTerritoriesDesc: "States per Super Stockist, areas per Distributor",

  // Shared
  eyebrow: "HQ",
  loading: "Loading…",
  retry: "Try again",
  colCode: "Code",
  colStatus: "Status",
  colPartner: "Partner",
  colWhen: "When",
  never: "Never",
  kindCase: "Case",
  kindTray: "Tray",
  kindPack: "Pack",
  kindLot: "Lot",

  // Quarantine
  qTitle: "Quarantine",
  qSubtitle: "Items reported damaged at any stage. Only HQ decides: release back to stock, or write off.",
  qEmpty: "Nothing in quarantine.",
  qReason: "Reason",
  qSince: "Since {when}",
  qRelease: "Release",
  qWriteOff: "Write off",
  qReleased: "{code} released back to stock.",
  qWrittenOff: "{code} written off.",
  qConfirmTitle: "Write off {code}?",
  qConfirmBody: "This is final. The code is marked destroyed and can never be scanned into stock again.",
  qConfirmButton: "Write off for good",

  // Scan alerts
  saTitle: "Scan alerts",
  saSubtitle: "Every wrong scan from partner screens. Nothing was recorded on the code.",
  saFilterLabel: "Filter by reason",
  saAll: "All",
  saEmpty: "No scan alerts for this reason.",
  saCount: "{n} alerts",
  reason_WRONG_RECEIVER: "Wrong receiver",
  reason_UNKNOWN_CODE: "Unknown code",
  reason_DUPLICATE: "Duplicate",
  reason_RECALLED: "Recalled",
  reason_QUARANTINED: "Quarantined",
  reason_SEEN_AFTER_NOT_RECEIVED: "Seen after not received",
  reason_NOT_RECEIVED: "Not received",

  // Shipments
  shTitle: "Shipments",
  shSubtitle: "Shipments not fully received yet, and what receivers reported as short.",
  shOpen: "Open shipments",
  shOpenEmpty: "No open shipments.",
  shRoute: "{from} → {to}",
  shProgress: "{received} of {expected} received",
  shOpenedAt: "Opened {when}",
  shShorts: "Short reports",
  shShortsEmpty: "No short reports.",
  shShipment: "Shipment {id}",
  shCodes: "{n} codes",
  shBy: "By {by}, {when}",
  short_NOT_DELIVERED: "Not delivered",
  short_DAMAGED_IN_TRANSIT: "Damaged in transit",
  short_OTHER: "Other",

  // Unaccounted
  uaTitle: "Unaccounted stock",
  uaSubtitle: "Sent to the distributor, minus delivered to its retailers, minus still in its stock. Only as good as retailer scans.",
  uaEmpty: "No distributors yet.",
  uaColDb: "Distributor",
  uaColMode: "Scanning",
  uaColUnaccounted: "Unaccounted",
  uaColLastScan: "Last scan",
  modeFULL: "Full",
  modeASSISTED: "Assisted",

  // Territories
  tTitle: "Territories",
  tSubtitle: "A Super Stockist can cover several states. Distributor areas are exclusive: one area, one distributor.",
  tSs: "Super Stockist states",
  tDb: "Distributor areas",
  tChooseSs: "Super Stockist",
  tChooseDb: "Distributor",
  tStates: "States",
  tAreas: "Areas",
  tAreasHint: "PIN codes or area names, separated by commas.",
  tSave: "Save",
  tSavedSs: "States saved for {name}.",
  tSavedDb: "Areas saved for {name}.",
  tNone: "None yet",
} as const;

export type HqKey = keyof typeof en;

export const hqMessages: Messages<HqKey> = { en };
