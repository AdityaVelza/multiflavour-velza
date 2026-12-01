"use client";

// Self sign-up for Super Stockist, Distributor and Retailer shops (design: docs/superpowers/specs/2026-11-14-self-signup-design.md,
// docs/STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md section 8). No GSTIN is collected. PIN is required. "Supplied by" is filled
// automatically from state + PIN by the server and only shown. A Retailer can start at once; a Super Stockist or
// Distributor waits for Velza approval. Sign-in uses the login the server returns (phone number per the design).

import { useEffect, useState, type FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { FormField } from "@/components/signup/FormField";
import { SupplierDisplay, type SupplierState } from "@/components/signup/SupplierDisplay";
import { Button, Input, Notice, Select } from "@/components/ui";
import { lookupSupplier, PINCODE_RE, type PartnerSignupType } from "@/lib/api/partners";
import { INDIAN_STATES } from "@/lib/core/ids";
import { api, errorText } from "@/lib/client";
import { translator } from "@/lib/i18n";
import { SIGNUP_MESSAGES, type SignupKey } from "@/lib/i18n/signup";
import { LEGAL } from "@/lib/legal";

type ShopType = PartnerSignupType;
/** POST /api/signup response. `partnerCode` (e.g. DB-MH-014) is the new generated ID; older servers send only `id`. */
interface Result {
  id: string;
  partnerCode?: string | null;
  loginId: string;
  pending: boolean;
  message: string;
}

const TYPES: { value: ShopType; label: SignupKey; hint: SignupKey }[] = [
  { value: "RETAILER", label: "typeRetailer", hint: "typeRetailerHint" },
  { value: "DB", label: "typeDistributor", hint: "typeDistributorHint" },
  { value: "SS", label: "typeSuperStockist", hint: "typeSuperStockistHint" },
];

const EMPTY = { name: "", contactPerson: "", place: "", address: "", city: "", state: "", pincode: "", phone: "", email: "", password: "", confirm: "" };
type Key = keyof typeof EMPTY;

// Every text box, select and button: 48px touch target.
const TOUCH = "min-h-12";

export default function SignupPage() {
  const t = translator(SIGNUP_MESSAGES);
  const [type, setType] = useState<ShopType | "">("");
  const [f, setF] = useState(EMPTY);
  const [lookup, setLookup] = useState<SupplierState>({ status: "idle" });
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Result | null>(null);
  // DPDP Act 2023 s.6: consent must be a clear, affirmative action, so the box starts unticked.
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const pinOk = PINCODE_RE.test(f.pincode);
  const needsLookup = (type === "DB" || type === "RETAILER") && !!f.state && pinOk;

  // Ask the server who supplies this shop once type, state and a full PIN are known (debounced while typing).
  useEffect(() => {
    if (!needsLookup || !type) return;
    let live = true;
    const timer = setTimeout(() => {
      setLookup({ status: "loading" });
      lookupSupplier({ state: f.state, pincode: f.pincode, type }).then(
        (r) => live && setLookup(r.supplier ? { status: "found", supplier: r.supplier } : { status: "none" }),
        () => live && setLookup({ status: "error" }),
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
      setLookup({ status: "idle" });
    };
  }, [needsLookup, type, f.state, f.pincode]);

  // What the read-only "Supplied by" box shows: SS are supplied by Velza; others need state + PIN first.
  const supplier: SupplierState = type === "SS" ? { status: "velza" } : !needsLookup ? { status: "idle" } : lookup.status === "idle" ? { status: "loading" } : lookup;

  const set = (k: Key) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((m) => (m[k] ? { ...m, [k]: undefined } : m));
  };
  const err = (k: Key) => errors[k] ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const required: [Key, SignupKey][] = [
      ["name", "shopName"],
      ["contactPerson", "yourName"],
      ["place", "place"],
      ["address", "address"],
      ["city", "city"],
      ["state", "state"],
      ["pincode", "pincode"],
      ["phone", "phone"],
      ["password", "password"],
    ];
    const missing: Partial<Record<Key, string>> = {};
    for (const [k, label] of required) if (!f[k].trim()) missing[k] = t("isRequired", { label: t(label) });
    if (f.pincode.trim() && !pinOk) missing.pincode = t("pincodeInvalid");
    if (f.password && f.confirm !== f.password) missing.confirm = t("passwordsDiffer");
    const noConsent = !consent;
    setConsentError(noConsent ? t("consentMissing") : null);
    if (Object.keys(missing).length || noConsent) {
      setErrors(missing);
      setError(t("fixFields"));
      const firstKey = Object.keys(missing)[0] ?? "consent";
      const first = document.querySelector<HTMLElement>(`[data-field="${firstKey}"]`);
      first?.scrollIntoView({ block: "center" });
      first?.focus({ preventScroll: true });
      return;
    }
    if (supplier.status === "loading") {
      setError(t("supplierStillLooking"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { confirm: _confirm, ...rest } = f;
      void _confirm;
      // The server picks the supplier; parentId is still sent when one was found so the current route keeps working.
      const parentId = supplier.status === "found" ? supplier.supplier.id : null;
      setDone(await api<Result>("/api/signup", { body: { ...rest, type, parentId } }));
    } catch (e2) {
      setError(errorText(e2));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const partnerId = done.partnerCode || done.id;
    return (
      <AuthShell>
        <div className="space-y-5" data-testid="signup-done">
          <h1 className="text-xl font-bold tracking-tight text-foreground">{done.pending ? t("donePendingTitle") : t("doneTitle")}</h1>
          <Notice tone={done.pending ? "warn" : "ok"}>
            <p className="font-semibold" data-testid="signup-next-step">
              {done.pending ? t("doneWaiting") : t("doneStartNow")}
            </p>
            {done.message && <p className="mt-1">{done.message}</p>}
          </Notice>
          <div className="space-y-4 rounded-control border border-line p-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("partnerId")}</div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground" data-testid="signup-partner-id">
                {partnerId}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("partnerIdHint")}</p>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("signInWith")}</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground" data-testid="signup-login-id">
                {done.loginId}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("signInHint")}</p>
            </div>
          </div>
          <a href="/login" className="block">
            <Button className={`${TOUCH} w-full`} tabIndex={-1}>
              {t("goToSignIn")}
            </Button>
          </a>
        </div>
      </AuthShell>
    );
  }

  const text = (k: Key, label: SignupKey, opts: { required?: boolean; placeholder?: string; type?: string; autoComplete?: string; hint?: string } = {}) => (
    <FormField id={`signup-${k}`} label={t(label)} required={opts.required} hint={opts.hint} error={err(k)}>
      {(c) => (
        <Input
          {...c}
          data-field={k}
          className={TOUCH}
          type={opts.type}
          autoComplete={opts.autoComplete}
          placeholder={opts.placeholder}
          value={f[k]}
          onChange={(e) => set(k)(e.target.value)}
        />
      )}
    </FormField>
  );

  return (
    <AuthShell wide>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">{t("title")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("intro")}</p>
        </div>

        {/* Not a <Field>: a <label> around buttons would name the first button after the label. */}
        <div>
          <div id="signup-type" className="mb-1.5 block text-sm font-semibold text-foreground-2">
            {t("iAmA")}
          </div>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="signup-type">
            {TYPES.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={type === o.value}
                onClick={() => setType(o.value)}
                className={`${TOUCH} rounded-control border p-3 text-left transition-colors ${type === o.value ? "border-foreground bg-muted" : "border-line hover:border-muted-foreground"}`}
              >
                <div className="text-sm font-semibold text-foreground">{t(o.label)}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{t(o.hint)}</div>
              </button>
            ))}
          </div>
        </div>

        {type && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {text("name", "shopName", { required: true })}
              {text("contactPerson", "yourName", { required: true, autoComplete: "name" })}
              {text("place", "place", { required: true, placeholder: t("placePlaceholder") })}
              {text("address", "address", { required: true, autoComplete: "street-address", placeholder: t("addressPlaceholder") })}
              {text("city", "city", { required: true })}
              <FormField id="signup-state" label={t("state")} required error={err("state")}>
                {(c) => (
                  <Select {...c} data-field="state" className={`${TOUCH} w-full`} value={f.state} onChange={(e) => set("state")(e.target.value)}>
                    <option value="">{t("choose")}</option>
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
              <FormField id="signup-pincode" label={t("pincode")} required error={err("pincode")}>
                {(c) => (
                  <Input
                    {...c}
                    data-field="pincode"
                    className={TOUCH}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder={t("pincodePlaceholder")}
                    value={f.pincode}
                    onChange={(e) => set("pincode")(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    onBlur={() => {
                      if (f.pincode && !PINCODE_RE.test(f.pincode)) setErrors((m) => ({ ...m, pincode: t("pincodeInvalid") }));
                    }}
                  />
                )}
              </FormField>
              <SupplierDisplay state={supplier} />
              {text("phone", "phone", { required: true, type: "tel", autoComplete: "tel", placeholder: "+91 98765 43210" })}
              {text("email", "email", { type: "email", autoComplete: "email", placeholder: t("emailPlaceholder") })}
              {text("password", "password", { required: true, type: "password", autoComplete: "new-password", hint: t("passwordHint") })}
              {text("confirm", "confirm", { required: true, type: "password", autoComplete: "new-password" })}
            </div>
            <div className="space-y-2 rounded-control border border-line bg-surface-2 p-4 text-sm">
              <p className="text-muted-foreground">
                We use these details to register your shop, route stock to you and contact you. Your activity in the app is recorded for product
                traceability. You can ask to see, correct or delete your data at any time. Details are in the{" "}
                <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-foreground underline underline-offset-2">
                  privacy notice
                </a>
                .
              </p>
              <label className="flex min-h-12 items-start gap-3 font-medium text-foreground">
                <input
                  type="checkbox"
                  data-field="consent"
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked) setConsentError(null);
                  }}
                  aria-invalid={consentError ? true : undefined}
                  aria-describedby={consentError ? "consent-error" : undefined}
                  className="mt-0.5 h-6 w-6 shrink-0 accent-primary"
                />
                <span>
                  I agree to the{" "}
                  <a href="/terms" target="_blank" rel="noopener" className="underline underline-offset-2">
                    terms of use
                  </a>{" "}
                  and to Velza processing my details as described in the privacy notice (version {LEGAL.version}). *
                </span>
              </label>
              {consentError && (
                <p id="consent-error" role="alert" className="text-[0.8125rem] font-medium text-danger">
                  {consentError}
                </p>
              )}
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <Button type="submit" className={`${TOUCH} w-full`} loading={busy} disabled={busy}>
              {busy ? t("creating") : t("create")}
            </Button>
          </>
        )}
        {!type && error && <Notice tone="error">{error}</Notice>}
        <p className="text-sm text-muted-foreground">
          {t("haveAccount")}{" "}
          <a href="/login" className="inline-flex min-h-12 items-center font-semibold text-foreground underline underline-offset-2">
            {t("signIn")}
          </a>
        </p>
      </form>
    </AuthShell>
  );
}
