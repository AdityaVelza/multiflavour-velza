// Every text of the DB / Retailer single scan screen (design doc section 7 and 9). English only for now;
// Hindi and Marathi fill the same keys later (see ./index.ts).

import type { Messages } from "./index";

export type ScanKey =
  | "menuLabel"
  | "menuDescription"
  | "pageEyebrow"
  | "pageTitle"
  | "pageSubtitle"
  | "scanLabel"
  | "scanPlaceholder"
  | "sendingTo"
  | "sendingToNone"
  | "sendingToHint"
  | "sendingToLoading"
  | "sendingToEmpty"
  | "chooseDestination"
  | "chooseDestinationThen"
  | "sendNow"
  | "outcomeReceived"
  | "outcomeDispatched"
  | "outcomeAlreadyInStock"
  | "outcomeError"
  | "outcomeQueued"
  | "receivedMessage"
  | "dispatchedMessage"
  | "dispatchedTo"
  | "alreadyInStockMessage"
  | "receivingFrom"
  | "caseOpened"
  | "scannedTwice"
  | "scannedTwiceHint"
  | "undo"
  | "undoSeconds"
  | "undone"
  | "undoFailed"
  | "kindLot"
  | "kindCase"
  | "kindTray"
  | "kindPack"
  | "shipmentsTitle"
  | "shipmentProgress"
  | "shipmentProgressMissing"
  | "shipmentFrom"
  | "markShort"
  | "markShortTitle"
  | "markShortConfirm"
  | "markShortIntro"
  | "missingCodes"
  | "selectAll"
  | "reason"
  | "reasonNotDelivered"
  | "reasonDamaged"
  | "reasonOther"
  | "note"
  | "noteHint"
  | "pickAtLeastOne"
  | "shortDone"
  | "recentTitle"
  | "recentEmpty"
  | "recentWaiting"
  | "offlineBanner"
  | "offlineBannerOne"
  | "offlineNoQueue"
  | "pendingBanner"
  | "pendingBannerOne"
  | "syncNow"
  | "syncing"
  | "synced"
  | "announceQueued"
  | "networkError";

export const scanMessages: Messages<ScanKey> = {
  en: {
    menuLabel: "Scan",
    menuDescription: "One scanner for everything: first scan receives, second scan sends it on",
    pageEyebrow: "Scan",
    pageTitle: "Scan",
    pageSubtitle: "First scan receives an item. The next scan sends it on.",
    scanLabel: "Scan a case, tray or pack",
    scanPlaceholder: "Scan or type a code, then Enter",
    sendingTo: "Sending to",
    sendingToNone: "Choose who you are sending to",
    sendingToHint: "Stays selected until you change it.",
    sendingToLoading: "Loading your partners…",
    sendingToEmpty: "No partners are assigned to you yet.",
    chooseDestination: "Choose who you are sending {code} to.",
    chooseDestinationThen: "Nothing was sent. Pick a partner in \"Sending to\", then press Send.",
    sendNow: "Send {code}",
    outcomeReceived: "Received",
    outcomeDispatched: "Sent",
    outcomeAlreadyInStock: "Already in your stock",
    outcomeError: "Not accepted",
    outcomeQueued: "Waiting to sync",
    receivedMessage: "Received into your stock",
    dispatchedMessage: "Sent on",
    dispatchedTo: "Sent to {name}",
    alreadyInStockMessage: "Already in your stock",
    receivingFrom: "Receiving from {name}",
    caseOpened: "Case opened automatically",
    scannedTwice: "Scanned twice – check first",
    scannedTwiceHint: "{code} was scanned again within a few seconds. If that was a mistake, undo it.",
    undo: "Undo",
    undoSeconds: "Undo ({seconds}s)",
    undone: "Last scan of {code} undone",
    undoFailed: "Could not undo: {message}",
    kindLot: "Case or tray",
    kindCase: "Case",
    kindTray: "Tray",
    kindPack: "Pack",
    shipmentsTitle: "Arriving shipments",
    shipmentProgress: "Shipment {id}: {received} of {expected} received",
    shipmentProgressMissing: "Shipment {id}: {received} of {expected} received – {missing} missing",
    shipmentFrom: "From {name}",
    markShort: "Mark as short",
    markShortTitle: "Mark shipment {id} as short",
    markShortConfirm: "Mark as short",
    markShortIntro: "Pick the codes that did not arrive. The shipment closes as short and the sender and Velza HQ are told.",
    missingCodes: "Missing codes",
    selectAll: "Select all",
    reason: "Reason",
    reasonNotDelivered: "Not delivered",
    reasonDamaged: "Damaged in transit",
    reasonOther: "Other",
    note: "Note (optional)",
    noteHint: "For example the driver's name or vehicle number.",
    pickAtLeastOne: "Pick at least one missing code.",
    shortDone: "Shipment {id} marked as short ({count} missing)",
    recentTitle: "Recent scans",
    recentEmpty: "Your scans appear here.",
    recentWaiting: "Waiting to sync",
    offlineBanner: "You are offline. {count} scans waiting to sync.",
    offlineBannerOne: "You are offline. 1 scan waiting to sync.",
    offlineNoQueue: "You are offline. Keep scanning: scans are saved on this device and sent when the internet is back.",
    pendingBanner: "{count} scans waiting to sync",
    pendingBannerOne: "1 scan waiting to sync",
    syncNow: "Sync now",
    syncing: "Syncing…",
    synced: "All scans synced",
    announceQueued: "{code} saved on this device. It will sync when you are back online.",
    networkError: "No connection. The scan was saved and will sync later.",
  },
};
