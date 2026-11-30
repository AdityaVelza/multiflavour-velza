// Status line for one stage of an item's journey (design: docs/STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md section 4).
// Derived from the stage columns every time; a server-provided `statusLine` always wins.
// All times are shown in IST on a 12-hour clock (e.g. "3:10 PM").

import { translator, type Locale } from "@/lib/i18n";
import { STATUS_MESSAGES } from "@/lib/i18n/status";

export const IST = "Asia/Kolkata";

export interface StageSnapshot {
  /** Stage label, e.g. "SS", "Distributor". */
  stage: string;
  /** Partner name at this stage, e.g. "Mumbai". Falls back to `stage` when empty. */
  name?: string | null;
  /** When the item was scanned in at this stage (ISO). */
  inAt?: string | null;
  /** When the item was dispatched from this stage (ISO). */
  outAt?: string | null;
  /** Dispatched, but the time is not known (treated like `outAt` being set). */
  sent?: boolean;
  /** The partner at this stage was set at dispatch (so it is expecting the item). */
  partnerAssigned?: boolean;
}

export interface StatusLineInput {
  /** Server-provided line; used as-is when present. */
  statusLine?: string | null;
  current: StageSnapshot;
  next?: StageSnapshot | null;
  prev?: StageSnapshot | null;
  /** SS sent straight to RT and this is the skipped (DB) stage. */
  direct?: boolean;
}

export interface StatusLineOptions {
  locale?: Locale;
  /** "Now" for deciding whether a time needs its date (defaults to the current time). */
  now?: Date;
}

const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true });
const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" });

const valid = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "3:10 PM" in IST. */
export function formatIstTime(iso: string): string {
  const d = valid(iso);
  return d ? timeFmt.format(d) : "";
}

/** "1 Dec 2026, 3:10 PM" in IST. */
export function formatIstDateTime(iso: string, locale?: Locale): string {
  const d = valid(iso);
  if (!d) return "";
  return translator(STATUS_MESSAGES, locale)("dateTime", { date: dateFmt.format(d), time: timeFmt.format(d) });
}

/** Time only when `iso` is on the same IST day as `now`, otherwise date and time. */
function sinceText(iso: string, now: Date, locale?: Locale): string {
  const d = valid(iso);
  if (!d) return "";
  return dayKeyFmt.format(d) === dayKeyFmt.format(now) ? timeFmt.format(d) : formatIstDateTime(iso, locale);
}

const nameOf = (s: StageSnapshot) => (s.name && s.name.trim()) || s.stage;

/** The line to show for `current`, or null when there is nothing to say (e.g. the item has not reached this stage). */
export function buildStatusLine(input: StatusLineInput, opts: StatusLineOptions = {}): string | null {
  const server = input.statusLine?.trim();
  if (server) return server;
  const t = translator(STATUS_MESSAGES, opts.locale);
  const { current, next, prev } = input;
  if (input.direct) return t("direct", { stage: current.stage });
  if (next && valid(next.inAt)) return t("delivered", { name: nameOf(next), when: formatIstDateTime(next.inAt as string, opts.locale) });
  if (valid(current.outAt) || current.sent) return next ? t("inTransit", { name: nameOf(next) }) : t("inTransitUnknown");
  if (valid(current.inAt)) return t("atStage", { stage: current.stage, name: nameOf(current), time: sinceText(current.inAt as string, opts.now ?? new Date(), opts.locale) });
  if (current.partnerAssigned && prev) return t("receiving", { name: nameOf(prev) });
  return null;
}

/** Minimal supply-chain step as returned by GET /api/details/:code. */
export interface ChainStep {
  name: string;
  tierLabel: string;
  receivedAt: string | null;
  onTheWay: boolean;
}

/** Status line for where an item is now, from its supply chain (last step = latest holder or recipient). */
export function statusLineFromChain(steps: ChainStep[], serverLine?: string | null, opts: StatusLineOptions = {}): string | null {
  if (serverLine?.trim()) return serverLine.trim();
  const last = steps[steps.length - 1];
  if (!last) return null;
  const toSnap = (s: ChainStep): StageSnapshot => ({ stage: s.tierLabel, name: s.name, inAt: s.receivedAt });
  if (last.onTheWay) {
    const from = steps[steps.length - 2];
    return buildStatusLine({ current: { ...(from ? toSnap(from) : { stage: "" }), sent: true }, next: { stage: last.tierLabel, name: last.name } }, opts);
  }
  return buildStatusLine({ current: toSnap(last) }, opts);
}
