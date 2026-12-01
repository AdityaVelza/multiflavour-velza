// Single scan screen for Distributors and Retailers (design doc 7 and 9), against the in-memory mock
// (NEXT_PUBLIC_SCAN_MOCK=1, set for the e2e build in playwright.config.ts). Codes are mock codes, so the format check is off.

import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Sample2026pass"; // every sample sign-in (tests/fixtures/sampleNetwork.ts)

async function signIn(page: Page, loginId: string) {
  const r = await page.request.post("/api/auth/login", { data: { loginId, password: PASSWORD } });
  expect(r.status(), `sign in ${loginId}`).toBe(200);
  await page.goto("/");
  await expect(page).toHaveURL(/\/scan$/); // DB and Retailer start on the scan screen
}

async function scan(page: Page, code: string) {
  await page.locator("#scan-input").fill(code);
  await page.locator("#scan-input").press("Enter");
}

const flash = (page: Page) => page.getByTestId("scan-flash");
const recentRow = (page: Page, code: string) => page.locator(`[data-testid="recent-scans"] li[data-code="${code}"]`);

test.describe("single scan screen (mock API)", () => {
  test("distributor: receive, then dispatch to the chosen partner", async ({ page }) => {
    await signIn(page, "DB0001");
    await page.getByLabel("Sending to").selectOption("RT-1");
    await scan(page, "CASE0000000001");
    await expect(flash(page)).toHaveAttribute("data-outcome", "RECEIVED");
    await expect(page.getByTestId("scan-announcement")).toContainText("Received");
    await page.waitForTimeout(5_500); // past the double-scan window
    await scan(page, "CASE0000000001");
    await expect(flash(page)).toHaveAttribute("data-outcome", "DISPATCHED");
    await expect(flash(page)).toContainText("Sent to Camp Kirana");
    await expect(page.getByTestId("double-scan")).toHaveCount(0);
  });

  test("distributor: no destination → asked first, nothing sent", async ({ page }) => {
    await signIn(page, "DB0001");
    await page.getByLabel("Sending to").selectOption("");
    await scan(page, "CASE0000000002");
    await expect(flash(page)).toHaveAttribute("data-outcome", "RECEIVED");
    await scan(page, "CASE0000000002");
    await expect(flash(page)).toHaveAttribute("data-outcome", "NEEDS_DESTINATION");
    await page.getByLabel("Sending to").selectOption("RT-2");
    await page.getByTestId("send-pending").click();
    await expect(flash(page)).toHaveAttribute("data-outcome", "DISPATCHED");
  });

  test("double scan shows the warning and Undo reverts it", async ({ page }) => {
    await signIn(page, "DB0001");
    await page.getByLabel("Sending to").selectOption("RT-1");
    await scan(page, "PACKSEALED0000001");
    await expect(flash(page)).toHaveAttribute("data-outcome", "RECEIVED");
    await scan(page, "PACKSEALED0000001");
    await expect(flash(page)).toHaveAttribute("data-outcome", "DISPATCHED");
    await expect(page.getByTestId("auto-opened")).toHaveText("Case opened automatically");
    await expect(page.getByTestId("double-scan")).toContainText("Scanned twice – check first");
    await page.getByTestId("double-scan").getByRole("button", { name: /Undo/ }).click();
    await expect(page.getByTestId("scan-notice")).toContainText("undone");
    await expect(page.getByTestId("double-scan")).toHaveCount(0);
    await expect(flash(page)).toHaveCount(0); // the undone scan's big card is cleared too
    // One-hand use: the scan box and its buttons are at least 48px tall.
    for (const el of [page.locator("#scan-input"), page.getByRole("button", { name: "Scan", exact: true }), page.getByRole("button", { name: /camera/i })]) {
      expect((await el.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(48);
    }
  });

  test("errors show the server message", async ({ page }) => {
    await signIn(page, "DB0001");
    await scan(page, "UNKNOWN123");
    await expect(flash(page)).toHaveAttribute("data-outcome", "ERROR");
    await expect(flash(page)).toContainText("Unknown code");
    await scan(page, "RECALL123");
    await expect(flash(page)).toContainText("Recalled – do not sell");
  });

  test("retailer: no picker; second scan is 'Already in your stock'", async ({ page }) => {
    await signIn(page, "RT0001");
    await expect(page.getByLabel("Sending to")).toHaveCount(0);
    await scan(page, "PACK0000000000001");
    await expect(flash(page)).toHaveAttribute("data-outcome", "RECEIVED");
    await scan(page, "PACK0000000000001");
    await expect(flash(page)).toHaveAttribute("data-outcome", "ALREADY_IN_STOCK");
    await expect(flash(page)).toContainText("Already in your stock");
  });

  test("offline scans are queued and synced on reconnect", async ({ page, context }) => {
    await signIn(page, "RT0001");
    await context.setOffline(true);
    await scan(page, "CASE0000000010");
    await scan(page, "CASE0000000011");
    await scan(page, "CASE0000000012");
    await expect(page.getByTestId("offline-banner")).toContainText("3 scans waiting to sync");
    await expect(recentRow(page, "CASE0000000010")).toHaveAttribute("data-outcome", "QUEUED");
    await context.setOffline(false);
    await expect(page.getByTestId("offline-banner")).toHaveCount(0);
    for (const c of ["CASE0000000010", "CASE0000000011", "CASE0000000012"]) await expect(recentRow(page, c)).toHaveAttribute("data-outcome", "RECEIVED");
  });

  test("shipment progress and Mark as short", async ({ page }) => {
    await signIn(page, "DB0001");
    const ship = page.locator('[data-testid="shipment"][data-shipment="S-123"]');
    await expect(ship.getByTestId("shipment-line")).toHaveText("Shipment S-123: 48 of 50 received – 2 missing");
    await scan(page, "S123-49");
    await expect(flash(page)).toContainText("Receiving from");
    await expect(ship.getByTestId("shipment-line")).toHaveText("Shipment S-123: 49 of 50 received – 1 missing");
    await ship.getByRole("button", { name: "Mark as short" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("S123-50");
    await dialog.getByLabel("Reason").selectOption("NOT_DELIVERED");
    await dialog.getByLabel("Note (optional)").fill("Driver MH12 AB 1234");
    await dialog.getByRole("button", { name: "Mark as short" }).click();
    await expect(page.getByTestId("scan-notice")).toContainText("Shipment S-123 marked as short (1 missing)");
    await expect(ship).toHaveCount(0);
  });
});
