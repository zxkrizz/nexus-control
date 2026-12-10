import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("accessibility", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.getByPlaceholder("Password").fill("admin");
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page.getByText("Console Home")).toBeVisible();
  });

  test("dashboard has no a11y violations", async ({ page }) => {
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test("inventory has no a11y violations", async ({ page }) => {
    await page.getByRole("link", { name: /Inventory/ }).first().click();
    await expect(page.getByRole("heading", { name: /Infrastructure Inventory/ })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
