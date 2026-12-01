// Typed browser client for partner look-ups used by the sign-up form.
//
// Proposed endpoint (to be built on the server):
//   GET /api/partners/supplier?state=<state>&pincode=<6 digits>&type=<DB|RETAILER|SS>
//   200 → { supplier: { id: string; name: string; partnerCode: string } | null }
// `supplier: null` means no Super Stockist / Distributor covers that state + PIN yet; Velza assigns one later.
//
// With NEXT_PUBLIC_SCAN_MOCK === "1" the answer is mocked in the browser (no server call).

import { api } from "@/lib/client";

export type PartnerSignupType = "SS" | "DB" | "RETAILER";

export interface Supplier {
  id: string;
  name: string;
  partnerCode: string;
}

export interface SupplierLookup {
  supplier: Supplier | null;
}

export interface LookupSupplierParams {
  state: string;
  pincode: string;
  type: PartnerSignupType;
}

export const PINCODE_RE = /^\d{6}$/;

const mockEnabled = () => process.env.NEXT_PUBLIC_SCAN_MOCK === "1";

/** Mock rules: PINs starting with "0" have no supplier; a Distributor gets a Super Stockist, a Retailer a Distributor. */
function mockLookup({ state, pincode, type }: LookupSupplierParams): SupplierLookup {
  if (type === "SS" || pincode.startsWith("0")) return { supplier: null };
  // Real codes come from the server; the mock only needs a believable one (Maharashtra → MH).
  const st = state === "Maharashtra" ? "MH" : (state.slice(0, 2) || "XX").toUpperCase();
  return type === "DB"
    ? { supplier: { id: "SS0001", name: `Mock Super Stockist (${state})`, partnerCode: `SS-${st}-001` } }
    : { supplier: { id: "DB0001", name: `Mock Distributor (${pincode})`, partnerCode: `DB-${st}-014` } };
}

/** Who supplies a new shop of this type at this state + PIN. Server decides; the form only shows it. */
export async function lookupSupplier(params: LookupSupplierParams): Promise<SupplierLookup> {
  if (mockEnabled()) {
    await new Promise((r) => setTimeout(r, 150));
    return mockLookup(params);
  }
  const q = new URLSearchParams({ state: params.state, pincode: params.pincode, type: params.type });
  const r = await api<SupplierLookup>(`/api/partners/supplier?${q.toString()}`);
  return { supplier: r?.supplier ?? null };
}
