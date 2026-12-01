"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Reveal, RevealItem } from "@/components/motion";
import { MENU_ICONS } from "@/components/Sidebar";
import { IconArrowRight, IconInbox, IconPackage, IconPackageOpen, IconWarehouse } from "@/components/icons";
import { useSession } from "@/components/session";
import { Card, PageTitle, Stat } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { ROLE_LABELS } from "@/lib/core/types";
import { translator } from "@/lib/i18n";
import { homeMessages } from "@/lib/i18n/home";
import { MENU, PUBLIC_CHECK_PATH, RECEIVE_DISPATCH_HOME_ROLES, SCAN_HOME_ROLES } from "@/lib/menu";

/** Super Stockist and Customs start here: two big choices, then the rest of their pages. */
function ReceiveDispatchHome({ role }: { role: keyof typeof MENU }) {
  const t = translator(homeMessages);
  const choices = [
    { href: "/receive", title: t("receiveTitle"), text: t("receiveText"), Icon: IconInbox, testId: "home-receive" },
    { href: "/dispatch", title: t("dispatchTitle"), text: t("dispatchText"), Icon: MENU_ICONS["/dispatch"] ?? IconArrowRight, testId: "home-dispatch" },
  ];
  const more = MENU[role].filter((m) => m.href !== "/receive" && m.href !== "/dispatch");
  return (
    <>
      <PageTitle eyebrow={ROLE_LABELS[role] + " portal"} title={t("chooseTitle")} subtitle={t("chooseSubtitle")} />
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
        {choices.map(({ href, title, text, Icon, testId }) => (
          <Link key={href} href={href} data-testid={testId} className="group block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2">
            <Card className="flex min-h-40 flex-col justify-between transition-[border-color,box-shadow,transform] duration-300 ease-out group-hover:-translate-y-1 group-hover:border-brand-line group-hover:shadow-hover group-active:translate-y-0">
              <span className="flex h-14 w-14 items-center justify-center rounded-xl border border-brand-line bg-brand-soft text-brand group-hover:bg-primary group-hover:text-primary-foreground">
                <Icon size={28} />
              </span>
              <div className="mt-4">
                <div className="text-2xl font-bold tracking-[-0.01em] text-foreground">{title}</div>
                <p className="mt-1 text-[0.9375rem] leading-relaxed text-muted-foreground">{text}</p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
      <h2 className="mb-3 text-[0.8125rem] font-semibold text-muted-foreground">{t("moreTitle")}</h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {more.map((m) => {
          const Icon = MENU_ICONS[m.href];
          return (
            <li key={m.href}>
              <Link href={m.href} className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-[0.9375rem] font-semibold text-foreground hover:border-brand-line">
                {Icon && <Icon size={18} className="text-brand" />}
                {m.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Same /api/stock response the My stock page reads (only the counts are shown here). */
interface StockSummary {
  counts: { cases: number; trays: number; openedCases: number; openedTrays: number; loosePacks: number };
  incoming: unknown[];
}

export default function Home() {
  const { role, user, organisation } = useSession();
  const router = useRouter();
  // Distributors and Retailers start on the single scan screen (the scanner opens straight away).
  const scanHome = !!role && SCAN_HOME_ROLES.includes(role);
  // Velza field staff have no portal: an old field sign-in lands on the public product check.
  const fieldStaff = role === "VELZA_FIELD";
  useEffect(() => {
    if (scanHome) router.replace("/scan");
    else if (fieldStaff) router.replace(PUBLIC_CHECK_PATH);
  }, [scanHome, fieldStaff, router]);
  const choiceHome = !!role && RECEIVE_DISPATCH_HOME_ROLES.includes(role);
  // Roles with a "My stock" page see their live stock figures at the top of the overview.
  const hasStock = !!role && MENU[role].some((m) => m.href === "/stock");
  const { data: stock } = useApi<StockSummary>(hasStock && !scanHome && !choiceHome ? "/api/stock" : null, { refreshOnChange: true });
  if (!role || !user || scanHome || fieldStaff) return null;
  if (choiceHome) return <ReceiveDispatchHome role={role} />;

  return (
    <>
      <PageTitle eyebrow={ROLE_LABELS[role] + " portal"} title={`Welcome back, ${user.name.split(" ")[0]}`} subtitle={`Signed in as ${user.name} (${user.id}) · ${organisation}`} />

      {hasStock && stock && (
        <Reveal className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
          <RevealItem>
            <Stat label="Cases here" value={stock.counts.cases} icon={IconPackage} hint={stock.counts.openedCases ? `${stock.counts.openedCases} opened` : undefined} />
          </RevealItem>
          <RevealItem>
            <Stat label="Trays here" value={stock.counts.trays} icon={IconWarehouse} hint={stock.counts.openedTrays ? `${stock.counts.openedTrays} opened` : undefined} />
          </RevealItem>
          <RevealItem>
            <Stat label="Loose packs" value={stock.counts.loosePacks} icon={IconPackageOpen} />
          </RevealItem>
          <RevealItem>
            <Stat label="Incoming" value={stock.incoming.length} icon={IconInbox} tone={stock.incoming.length ? "warn" : undefined} />
          </RevealItem>
        </Reveal>
      )}

      <h2 className="mb-3 text-[0.8125rem] font-semibold text-muted-foreground">Quick access</h2>
      <Reveal className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
        {MENU[role].map((m) => {
          const Icon = MENU_ICONS[m.href];
          return (
            <RevealItem key={m.href} className="h-full">
              <Link href={m.href} className="group block h-full rounded-card">
                <Card className="flex h-full flex-col transition-[border-color,box-shadow,transform] duration-300 ease-out group-hover:-translate-y-1 group-hover:border-brand-line group-hover:shadow-hover group-active:translate-y-0">
                  <div className="flex items-start justify-between gap-4">
                    {Icon && (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-brand-line bg-brand-soft text-brand transition-[background-color,color,transform] duration-300 ease-out group-hover:scale-105 group-hover:bg-primary group-hover:text-primary-foreground">
                        <Icon size={24} />
                      </span>
                    )}
                    <IconArrowRight size={20} className="mt-1 text-subtle-foreground transition-[transform,color] duration-300 ease-out group-hover:translate-x-1 group-hover:text-brand" />
                  </div>
                  <div className="mt-4">
                    <div className="text-lg font-bold leading-snug tracking-[-0.005em] text-foreground sm:text-[1.1875rem]">{m.label}</div>
                    <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted-foreground">{m.description}</p>
                  </div>
                </Card>
              </Link>
            </RevealItem>
          );
        })}
      </Reveal>
    </>
  );
}
