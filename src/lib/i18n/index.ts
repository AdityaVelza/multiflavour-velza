// Tiny i18n helper. Each feature keeps its own message file (e.g. ./scan.ts, ./signup.ts) shaped as
// { en: {...}, hi?: {...}, mr?: {...} }. English is the fallback; Hindi and Marathi are added later
// by filling the same keys. Placeholders use {name} and are filled by `fmt`.

export type Locale = "en" | "hi" | "mr";
export const LOCALES: readonly Locale[] = ["en", "hi", "mr"];
export const DEFAULT_LOCALE: Locale = "en";

export type Messages<K extends string> = { en: Record<K, string> } & Partial<Record<Exclude<Locale, "en">, Partial<Record<K, string>>>>;

/** Current locale. Reads `velza-locale` from localStorage when available, else English. */
export function currentLocale(): Locale {
  try {
    const v = typeof window !== "undefined" ? window.localStorage.getItem("velza-locale") : null;
    return v && (LOCALES as readonly string[]).includes(v) ? (v as Locale) : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

/** Replace {name} placeholders with values. Unknown placeholders are left as-is. */
export function fmt(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Build a translator for one message file: t("key", { name: "DB-A" }). Falls back to English. */
export function translator<K extends string>(messages: Messages<K>, locale: Locale = currentLocale()) {
  return (key: K, vars?: Record<string, string | number>): string => {
    const loc = locale === "en" ? undefined : messages[locale]?.[key];
    return fmt(loc ?? messages.en[key], vars);
  };
}
