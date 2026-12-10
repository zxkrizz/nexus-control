import { expect, test } from "@playwright/test";

test("login lands on console home", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Sign in to continue")).toBeVisible();
  await page.getByPlaceholder("Password").fill("admin");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page.getByText("Console Home")).toBeVisible();
});

test("create asset through the UI", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Password").fill("admin");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await page.getByRole("link", { name: /Inventory/ }).first().click();
  await page.getByRole("button", { name: /New asset/i }).click();
  await page.getByPlaceholder("web-01").fill("e2e-asset");
  await page.getByRole("button", { name: /Create asset/i }).click();
  await expect(page.getByText("e2e-asset")).toBeVisible();
});

test("audit log is reachable for admin", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Password").fill("admin");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await page.getByRole("link", { name: /Audit/ }).first().click();
  await expect(page.getByText("Audit Log")).toBeVisible();
  await expect(page.getByText("login").first()).toBeVisible();
});

test("alerts page lists seeded rule", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Password").fill("admin");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await page.getByRole("link", { name: /Alerts/ }).first().click();
  await expect(page.getByText("CPU high")).toBeVisible();
  await expect(page.getByText("Notification log")).toBeVisible();
  await page.getByRole("button", { name: /New rule/i }).click();
  await page.getByPlaceholder("Rule name").fill("e2e-rule");
  await page.getByRole("button", { name: /Create rule/i }).click();
  await expect(page.getByText("e2e-rule")).toBeVisible();
});
