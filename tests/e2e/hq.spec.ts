// HQ screens (quarantine, scan alerts, shipments, unaccounted, territories) against the in-memory mock
// (NEXT_PUBLIC_SCAN_MOCK=1, set for the e2e build in playwright.config.ts). Data comes from src/lib/api/hqMock.ts.

import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Sample2026pass"; // every sample sign-in (tests/fixtures/sampleNetwork.ts)

async function asHq(page: Page, path: string) {
  const r = await page.request.post("/api/auth/login", { data: { loginId: "HQ0001", password: PASSWORD } });
  expect(r.status(), "sign in HQ0001").toBe(200);
  await page.goto(path);
}

const result = (page: Page) => page.getByTestId("hq-result");

test.describe("HQ screens (mock API)", () => {
  test("every HQ page opens from the menu set", async ({ page }) => {
    await asHq(page, "/hq/quarantine");
    await expect(page.getByRole("heading", { name: "Quarantine", level: 1 })).toBeVisible();
    await expect(page.getByTestId("quarantine-list").locator("li").first()).toBeVisible();

    await page.goto("/hq/scan-alerts");
    await expect(page.getByTestId("scan-alert-list").locator("li").first()).toBeVisible();

    await page.goto("/hq/shipments");
    await expect(page.getByTestId("open-shipments")).toContainText("SH-2611-018");
    await expect(page.getByTestId("short-reports")).toContainText("ORP2611003301");

    await page.goto("/hq/unaccounted");
    await expect(page.getByTestId("unaccounted-row")).toHaveCount(3);
    await expect(page.getByTestId("unaccounted-row").first()).toContainText("Full");
    await expect(page.getByTestId("unaccounted-row").nth(1)).toContainText("Assisted");

    await page.goto("/hq/territories");
    await expect(page.getByRole("form", { name: "Super Stockist states" })).toBeVisible();

    // The existing alerts page still works.
    await page.goto("/hq/alerts");
    await expect(page.getByRole("heading", { name: "Alerts", level: 1 })).toBeVisible();
  });

  test("quarantine: release one item, write off another after confirming", async ({ page }) => {
    await asHq(page, "/hq/quarantine");
    const list = page.getByTestId("quarantine-list");
    await expect(list.locator("li")).toHaveCount(4);

    await page.getByRole("button", { name: "Release ORC2611000041" }).click();
    await expect(result(page)).toContainText("ORC2611000041 released");
    await expect(list.locator('li[data-code="ORC2611000041"]')).toHaveCount(0);

    await page.getByRole("button", { name: "Write off GAT2611000007" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("This is final");
    await dialog.getByRole("button", { name: "Write off for good" }).click();
    await expect(dialog).toBeHidden();
    await expect(result(page)).toContainText("GAT2611000007 written off");
    await expect(list.locator("li")).toHaveCount(2);
  });

  test("scan alerts: filter by seen after not received", async ({ page }) => {
    await asHq(page, "/hq/scan-alerts");
    await page.getByLabel("Filter by reason").selectOption("SEEN_AFTER_NOT_RECEIVED");
    await expect(page.getByTestId("scan-alert-count")).toHaveText("2 alerts");
    const items = page.getByTestId("scan-alert-list").locator("li");
    await expect(items).toHaveCount(2);
    for (const li of await items.all()) await expect(li).toHaveAttribute("data-reason", "SEEN_AFTER_NOT_RECEIVED");
  });

  test("territories: save states for an SS and areas for a DB", async ({ page }) => {
    await asHq(page, "/hq/territories");
    const ssForm = page.getByRole("form", { name: "Super Stockist states" });
    await ssForm.getByLabel("Karnataka").check();
    await ssForm.getByRole("button", { name: "Save" }).click();
    await expect(result(page)).toContainText("States saved for Pune Super Stockist");

    const dbForm = page.getByRole("form", { name: "Distributor areas" });
    await dbForm.getByRole("combobox").selectOption("DB-16");
    await dbForm.getByLabel("Areas").fill("411038");
    await dbForm.getByRole("button", { name: "Save" }).click();
    await expect(result(page)).toContainText("already belongs to Kothrud Distributors"); // exclusive areas

    await dbForm.getByLabel("Areas").fill("422101, 422102");
    await dbForm.getByRole("button", { name: "Save" }).click();
    await expect(result(page)).toContainText("Areas saved for Nashik Road Agencies");
  });
});
