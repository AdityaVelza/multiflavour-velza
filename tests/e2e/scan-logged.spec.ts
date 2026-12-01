// "Logged" popup (src/components/ScanLoggedFlash.tsx): after every scan the server accepted, a green "Logged"
// popup shows in the centre of the screen for about 1.2 s (shorter when scanning fast), on desktop, tablet and phone sizes. A refused scan shows none.
// Uses the single scan screen against its mock (NEXT_PUBLIC_SCAN_MOCK=1 in playwright.config.ts).

import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Sample2026pass"; // every sample sign-in (tests/fixtures/sampleNetwork.ts)

const SIZES = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "phone", width: 390, height: 844 },
];

async function signIn(page: Page, loginId: string) {
  const r = await page.request.post("/api/auth/login", { data: { loginId, password: PASSWORD } });
  expect(r.status(), `sign in ${loginId}`).toBe(200);
  await page.goto("/scan");
}

async function scan(page: Page, code: string) {
  await page.locator("#scan-input").fill(code);
  await page.locator("#scan-input").press("Enter");
}

const popup = (page: Page) => page.getByTestId("scan-logged");

for (const size of SIZES) {
  test(`"Logged" popup on an accepted scan, centred, gone within ~1.2 s (${size.name} ${size.width}px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await signIn(page, "RT0001");

    await scan(page, `PACK00000000${size.width}`.slice(0, 17));
    await expect(page.getByTestId("scan-flash")).toHaveAttribute("data-outcome", "RECEIVED");
    await expect(popup(page)).toBeVisible();
    await expect(popup(page)).toContainText("Logged");

    // Centred and fully on screen; no sideways scrolling. Measured on the layout box (offset size and the
    // un-animated wrapper's position), so the pop-in and fade-out transforms don't affect it.
    const box = await popup(page)
      .locator(".animate-logged")
      .evaluate((el: HTMLElement) => {
        const r = el.parentElement!.getBoundingClientRect();
        return { x: r.x, y: r.y, width: el.offsetWidth, height: el.offsetHeight };
      });
    // 120 × 40 px on every screen size.
    expect(Math.round(box.width)).toBe(120);
    expect(Math.round(box.height)).toBe(40);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThan(4);
    expect(Math.abs(box.y + box.height / 2 - size.height / 2)).toBeLessThan(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Never blocks the screen: clicks go through, and it is gone after about 1.2 s.
    await expect(popup(page)).toHaveCSS("pointer-events", "none");
    await expect(popup(page)).toHaveCount(0, { timeout: 2_500 });

    // A refused scan shows no popup.
    await scan(page, "UNKNOWN0000000001");
    await expect(page.getByTestId("scan-flash")).toHaveAttribute("data-outcome", "ERROR");
    await expect(popup(page)).toHaveCount(0);
  });
}

test('"Logged" popup restarts for every code from a fast scanner', async ({ page }) => {
  await signIn(page, "DB0001");
  await page.getByLabel("Sending to").selectOption("RT-1");
  const shown: number[] = [];
  await page.exposeFunction("__logged", () => shown.push(Date.now()));
  await page.evaluate(() => {
    const seen = new WeakSet<Element>();
    new MutationObserver(() =>
      document.querySelectorAll(".animate-logged").forEach((el) => {
        if (!seen.has(el)) {
          seen.add(el);
          (window as unknown as { __logged: () => void }).__logged();
        }
      }),
    ).observe(document.body, { childList: true, subtree: true });
  });
  for (const code of ["CASE0000000101", "CASE0000000102", "CASE0000000103"]) await scan(page, code);
  await expect.poll(() => shown.length).toBe(3);
  // Back-to-back scans: the popup is shorter than the 1.2 s of a single scan, so it keeps pace.
  expect(Number(await popup(page).getAttribute("data-duration"))).toBeLessThan(1200);
  await expect(popup(page)).toHaveCount(0, { timeout: 2_500 });
});
