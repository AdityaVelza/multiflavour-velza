// Text for the start screens: the Receive / Dispatch choice (Super Stockist, Customs) and the public
// product check used by Velza field staff (no sign-in).
import type { Messages } from "./index";

export type HomeKey =
  | "chooseTitle"
  | "chooseSubtitle"
  | "receiveTitle"
  | "receiveText"
  | "dispatchTitle"
  | "dispatchText"
  | "moreTitle"
  | "checkTitle"
  | "checkSubtitle"
  | "checkLabel"
  | "checkPlaceholder"
  | "checkSafeNote"
  | "fieldStaffLink"
  | "fieldStaffLinkText"
  | "signInLink";

export const homeMessages: Messages<HomeKey> = {
  en: {
    chooseTitle: "What are you doing?",
    chooseSubtitle: "Pick one to start scanning.",
    receiveTitle: "Receive",
    receiveText: "Stock arriving at your location: scan it in.",
    dispatchTitle: "Dispatch",
    dispatchText: "Stock leaving your location: scan it out with an invoice/challan.",
    moreTitle: "More",
    checkTitle: "Check a product",
    checkSubtitle: "For Velza field staff and anyone holding a Velza pack. No sign-in needed.",
    checkLabel: "Scan or type the code on the sticker",
    checkPlaceholder: "Scan or type a code, then Enter",
    checkSafeNote: "Shows the product, batch, manufacture and expiry dates, and whether it is genuine or recalled.",
    fieldStaffLink: "Velza field staff?",
    fieldStaffLinkText: "Check a product – no sign-in",
    signInLink: "Partner sign-in",
  },
};
