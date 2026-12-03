import { expect, test } from "@playwright/test";

test("home page links to sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Budget River" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByLabel("Email")).toBeVisible();
});

test("invalid email shows an error", async ({ page }) => {
  await page.goto("/sign-in");
  // Bypass the browser's own email check to reach our server-side validation.
  await page.locator("form").evaluate((f) => f.setAttribute("novalidate", ""));
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a valid email address.");
});

test("signed-out visitors are sent to sign-in", async ({ page }) => {
  await page.goto("/river");
  await expect(page).toHaveURL(/\/sign-in$/);
});
