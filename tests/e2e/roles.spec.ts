// Every role's start screen and menu after the 30 Nov 2026 UI changes:
// - SS and Customs start on a big Receive / Dispatch choice; the Manufacturer keeps its overview.
// - Distributor and Retailer start on the single scan screen.
// - No Product details tab for DB, RT or the Manufacturer (Operator, QC); SS has no Open lot.
// - Velza field staff have no portal: they use the public product check /check (no sign-in).
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Sample2026pass"; // every sample sign-in (tests/fixtures/sampleNetwork.ts)

async function signIn(page: Page, loginId: string) {
  const r = await page.request.post("/api/auth/login", { data: { loginId, password: PASSWORD } });
  expect(r.status(), `sign in ${loginId}`).toBe(200);
  await page.goto("/");
}

const nav = (page: Page) => page.locator("nav");

test.describe("each role's first screen and menu", () => {
  test("Super Stockist: Receive / Dispatch choice, no Open lot, keeps Product details", async ({ page }) => {
    await signIn(page, "SS0001");
    await expect(page.getByRole("heading", { name: "What are you doing?" })).toBeVisible();
    await expect(page.getByTestId("home-receive")).toBeVisible();
    await expect(page.getByTestId("home-dispatch")).toBeVisible();
    await expect(nav(page)).not.toContainText("Open lot");
    await expect(nav(page)).toContainText("Product details");
    await page.getByTestId("home-receive").click();
    await expect(page).toHaveURL(/\/receive$/);
  });

  test("Customs: Receive / Dispatch choice", async ({ page }) => {
    await signIn(page, "VW0001");
    await expect(page.getByTestId("home-receive")).toBeVisible();
    await page.getByTestId("home-dispatch").click();
    await expect(page).toHaveURL(/\/dispatch$/);
  });

  test("Manufacturer Operator and QC: old overview, no Product details", async ({ page }) => {
    for (const id of ["MF0001-OP", "MF0001-QC"]) {
      await signIn(page, id);
      await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
      await expect(page.getByTestId("home-receive")).toHaveCount(0);
      await expect(nav(page)).not.toContainText("Product details");
    }
  });

  test("Distributor and Retailer: scan screen, no Product details", async ({ page }) => {
    for (const id of ["DB0001", "RT0001"]) {
      await signIn(page, id);
      await expect(page).toHaveURL(/\/scan$/);
      await expect(nav(page)).not.toContainText("Product details");
      await expect(nav(page)).toContainText("My stock");
      await expect(nav(page)).toContainText("Damaged");
    }
  });

  test("Admin and HQ: unchanged overview", async ({ page }) => {
    for (const id of ["AD0001", "HQ0001"]) {
      await signIn(page, id);
      await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
      await expect(page.getByTestId("home-receive")).toHaveCount(0);
    }
  });

  test("Velza field staff: public product check without sign-in", async ({ page }) => {
    await page.goto("/login");
    await page.getByTestId("field-staff-check").click();
    await expect(page).toHaveURL(/\/check$/);
    await expect(page.getByRole("heading", { name: "Check a product" })).toBeVisible();
    await page.getByLabel("Scan or type the code on the sticker").fill("XX0000000000000");
    await page.getByLabel("Scan or type the code on the sticker").press("Enter");
    await expect(page).toHaveURL(/\/t\/XX0000000000000$/); // the public QR page answers (unknown code here)
    // An old field-staff sign-in lands on the public check, not a portal.
    await signIn(page, "VF0001");
    await expect(page).toHaveURL(/\/check$/);
  });
});
