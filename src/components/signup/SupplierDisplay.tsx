"use client";

// Read-only "Supplied by" box on the sign-up form. The server picks the supplier from state + PIN;
// the shop only sees the result. aria-live so the result is read out when it arrives.

import { IconLoader } from "@/components/icons";
import type { Supplier } from "@/lib/api/partners";
import { translator } from "@/lib/i18n";
import { SIGNUP_MESSAGES } from "@/lib/i18n/signup";

export type SupplierState =
  | { status: "idle" }
  | { status: "velza" }
  | { status: "loading" }
  | { status: "found"; supplier: Supplier }
  | { status: "none" }
  | { status: "error" };

export function SupplierDisplay({ state }: { state: SupplierState }) {
  const t = translator(SIGNUP_MESSAGES);
  const text =
    state.status === "idle"
      ? t("supplierWaiting")
      : state.status === "velza"
        ? t("supplierVelza")
        : state.status === "loading"
          ? t("supplierLooking")
          : state.status === "none"
            ? t("supplierNone")
            : state.status === "error"
              ? t("supplierError")
              : null;
  return (
    <div className="block text-sm sm:col-span-2">
      <div id="signup-supplier-label" className="mb-1.5 block text-[0.8125rem] font-semibold tracking-[0.01em] text-foreground-2">
        {t("suppliedBy")}
      </div>
      <div
        role="status"
        aria-live="polite"
        aria-labelledby="signup-supplier-label"
        aria-describedby="signup-supplier-hint"
        data-testid="signup-supplier"
        className="flex min-h-12 items-center gap-2 rounded-control border border-line bg-muted px-3 py-2 text-sm text-foreground"
      >
        {state.status === "loading" && <IconLoader size={16} className="animate-spin text-muted-foreground" aria-hidden="true" />}
        {state.status === "found" ? (
          <span>
            <span className="font-semibold">{state.supplier.name}</span>{" "}
            <span className="font-mono text-muted-foreground">({state.supplier.partnerCode})</span>
          </span>
        ) : (
          <span className={state.status === "idle" ? "text-muted-foreground" : undefined}>{text}</span>
        )}
      </div>
      <span id="signup-supplier-hint" className="mt-1.5 block text-[0.8125rem] leading-snug text-muted-foreground">
        {t("suppliedByHint")}
      </span>
    </div>
  );
}
