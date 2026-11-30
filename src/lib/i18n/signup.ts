// Text for the self sign-up page (src/app/signup). Placeholders are filled by `fmt` / `translator` from ./index.

import type { Messages } from "./index";

export type SignupKey =
  | "title"
  | "intro"
  | "iAmA"
  | "typeRetailer"
  | "typeRetailerHint"
  | "typeDistributor"
  | "typeDistributorHint"
  | "typeSuperStockist"
  | "typeSuperStockistHint"
  | "shopName"
  | "yourName"
  | "place"
  | "placePlaceholder"
  | "address"
  | "addressPlaceholder"
  | "city"
  | "state"
  | "choose"
  | "pincode"
  | "pincodePlaceholder"
  | "pincodeInvalid"
  | "phone"
  | "email"
  | "emailPlaceholder"
  | "password"
  | "passwordHint"
  | "confirm"
  | "suppliedBy"
  | "suppliedByHint"
  | "supplierWaiting"
  | "supplierLooking"
  | "supplierNone"
  | "supplierVelza"
  | "supplierError"
  | "supplierStillLooking"
  | "isRequired"
  | "passwordsDiffer"
  | "consentMissing"
  | "fixFields"
  | "creating"
  | "create"
  | "haveAccount"
  | "signIn"
  | "doneTitle"
  | "donePendingTitle"
  | "doneStartNow"
  | "doneWaiting"
  | "partnerId"
  | "partnerIdHint"
  | "signInWith"
  | "signInHint"
  | "goToSignIn";

export const SIGNUP_MESSAGES: Messages<SignupKey> = {
  en: {
    title: "Create an account",
    intro: "For Super Stockists, Distributors and Retailers. Fields marked * are required.",
    iAmA: "I am a *",
    typeRetailer: "Retailer",
    typeRetailerHint: "Can start working as soon as the account is created",
    typeDistributor: "Distributor",
    typeDistributorHint: "Velza approves the account before it can be used",
    typeSuperStockist: "Super Stockist",
    typeSuperStockistHint: "Velza approves the account before it can be used",
    shopName: "Shop / business name",
    yourName: "Your name",
    place: "Place (locality)",
    placePlaceholder: "e.g. FC Road",
    address: "Address",
    addressPlaceholder: "Shop / building, street",
    city: "City",
    state: "State",
    choose: "Choose…",
    pincode: "PIN code",
    pincodePlaceholder: "6 digits",
    pincodeInvalid: "PIN code must be exactly 6 digits",
    phone: "Phone",
    email: "Email",
    emailPlaceholder: "optional",
    password: "Password",
    passwordHint: "At least 8 characters, letters and digits",
    confirm: "Repeat password",
    suppliedBy: "Supplied by",
    suppliedByHint: "Filled in automatically from your state and PIN code",
    supplierWaiting: "Choose your state and enter your PIN code",
    supplierLooking: "Finding your supplier…",
    supplierNone: "Velza will assign your supplier",
    supplierVelza: "Velza (supplies Super Stockists directly)",
    supplierError: "Could not look up your supplier. Velza will assign your supplier.",
    supplierStillLooking: "Please wait while we find your supplier",
    isRequired: "{label} is required",
    passwordsDiffer: "The two passwords are different",
    consentMissing: "Please tick the box to agree before creating the account",
    fixFields: "Please complete the fields marked in red.",
    creating: "Creating account…",
    create: "Create account",
    haveAccount: "Already have an account?",
    signIn: "Sign in",
    doneTitle: "Account created",
    donePendingTitle: "Account created — waiting for approval",
    doneStartNow: "Your account is active. You can start working now.",
    doneWaiting: "Waiting for Velza approval. You can sign in once Velza approves your account.",
    partnerId: "Your partner ID",
    partnerIdHint: "Quote this ID when you contact Velza.",
    signInWith: "Sign in with",
    signInHint: "Use this and the password you chose to sign in.",
    goToSignIn: "Go to sign in",
  },
};
