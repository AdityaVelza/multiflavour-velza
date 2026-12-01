"use client";

// Public product check (no sign-in): Velza field staff scan a sticker and see the same safe details as
// the QR page /t/<code> — product, batch, dates, genuine or recalled. No partners, invoices or history.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { Button, Input } from "@/components/ui";
import { homeMessages } from "@/lib/i18n/home";
import { translator } from "@/lib/i18n";
import { normalizeScannedCode } from "@/lib/scan/normalize";

export default function CheckPage() {
  const t = translator(homeMessages);
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");

  const go = () => {
    const code = normalizeScannedCode(ref.current?.value ?? value);
    if (code) router.push(`/t/${encodeURIComponent(code)}`);
  };

  return (
    <AuthShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">{t("checkTitle")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("checkSubtitle")}</p>
        </div>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <label htmlFor="check-input" className="block text-[0.8125rem] font-semibold text-foreground-2">
            {t("checkLabel")}
          </label>
          <div className="flex gap-2">
            <Input
              id="check-input"
              ref={ref}
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              placeholder={t("checkPlaceholder")}
              className="min-h-12 min-w-0 flex-1 font-mono text-base"
            />
            <Button type="submit" className="min-h-12" disabled={!value.trim()}>
              {t("checkTitle")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("checkSafeNote")}</p>
        </form>
        <p className="text-sm">
          <Link href="/login" className="font-semibold text-foreground underline underline-offset-4">
            {t("signInLink")}
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
