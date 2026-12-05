// M2 "done when": enter income, bills and debts, then see the engine's plan as
// a plain list on /river. Runs against the hosted dev project with a
// throwaway user (created with the secret key, no email sent, deleted after).
import { existsSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { expect, test, type BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const admin = () => createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

let userId: string | undefined;
/** E2E_SHOTS=1 saves full-page screenshots to test-results/ (for a look at the screens). */
const shot = async (page: import("@playwright/test").Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `test-results/onboarding-${name}.png`, fullPage: true });
};

/** Sign a new test user in the way the app does, and copy its session cookies into the browser. */
async function signInAsNewUser(context: BrowserContext) {
  const email = `e2e-${randomUUID()}@example.com`;
  const password = randomBytes(24).toString("base64url"); // never stored
  const created = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  userId = created.data.user.id;

  const jar: { name: string; value: string }[] = [];
  const supabase = createServerClient(url, publishable, {
    cookies: {
      getAll: () => jar,
      setAll: (cookies) => cookies.forEach(({ name, value }) => jar.push({ name, value })),
    },
  });
  const signIn = await supabase.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  await context.addCookies(jar.map((c) => ({ ...c, domain: "localhost", path: "/", sameSite: "Lax" as const })));
}

test.skip(!secret, "needs SUPABASE_SECRET_KEY in .env.local");
test.afterEach(async () => {
  if (userId) await admin().auth.admin.deleteUser(userId);
  userId = undefined;
});

test("onboarding steps 3–7 end in a month plan on /river", async ({ page, context }) => {
  test.setTimeout(120_000);
  await signInAsNewUser(context);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date());

  await page.goto("/river");
  await expect(page.getByText("Unfinished setup")).toBeVisible();
  await page.getByRole("link", { name: "Set up my plan" }).click();

  // Step 3 — Income
  await expect(page.getByRole("heading", { name: "Income" })).toBeVisible();
  await page.getByLabel("Take-home per paycheck ($)").fill("0");
  await page.getByLabel("Next payday").fill(today);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Must be more than $0")).toBeVisible();
  await page.getByLabel("Take-home per paycheck ($)").fill("1,400.00");
  await page.getByLabel("How often").selectOption("semimonthly");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Pick which two days you're paid")).toBeVisible();
  await page.getByLabel("Which two days?").selectOption("15_last");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 4 — Fixed expenses
  await expect(page.getByRole("heading", { name: "Fixed expenses" })).toBeVisible();
  await page.getByRole("button", { name: "+ Rent" }).click();
  await page.getByLabel("Amount ($)").fill("1100");
  await page.getByLabel("Due day (1–31)").fill("1");
  await page.getByRole("button", { name: "Add an essential" }).click();
  await page.getByLabel("Per month ($)").fill("400");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 5 — Accounts & cards: a card becomes a debt
  await expect(page.getByRole("heading", { name: "Accounts & cards" })).toBeVisible();
  await page.getByRole("button", { name: "Add an account or card" }).click();
  await page.getByLabel("Nickname").fill("Visa");
  await page.getByLabel("Type").selectOption("credit_card");
  await page.getByLabel("Last 4 digits").fill("1234");
  await page.getByLabel("Balance owed ($)").fill("2500");
  await page.getByLabel("Interest (APR %)").fill("20.99");
  await page.getByLabel("Payment due day").fill("25");
  await page.getByLabel("Minimum payment ($)").fill("90");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 6 — Debts: the card is already here; add a loan, then avalanche order
  await expect(page.getByRole("heading", { name: "Debts" })).toBeVisible();
  await expect(page.getByLabel("Name").first()).toHaveValue("Visa");
  await expect(page.getByText("Payoff order compared")).toBeVisible();
  await page.getByRole("button", { name: "Add a debt" }).click();
  const loan = page.locator("fieldset").nth(1);
  await loan.getByLabel("Name").fill("Car loan");
  await loan.getByLabel("Type").selectOption("car_loan");
  await loan.getByLabel("Balance ($)").fill("12000");
  await loan.getByLabel("Interest (APR %)").fill("6.99");
  await loan.getByLabel("Minimum / month ($)").fill("320");
  await loan.getByLabel("Due day").fill("5");
  await page.getByRole("button", { name: "Smallest balance first" }).click();
  await expect(page.locator("legend").first()).toHaveText("#1 Visa");
  await shot(page, "debts");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 7 — Starting balance
  await expect(page.getByRole("heading", { name: "Starting balance" })).toBeVisible();
  await page.getByLabel(/How much is in your chequing/).fill("100");
  await expect(page.getByLabel(/already set aside for upcoming bills/)).toHaveValue("100");
  await page.getByRole("button", { name: "See my plan" }).click();

  // The plan, as a plain list
  await expect(page).toHaveURL(/\/river$/);
  const plan = page.getByTestId("month-plan");
  await expect(plan).toBeVisible();
  await expect(plan.getByText("Setup month")).toBeVisible();
  await expect(plan.getByText("Debt-free by")).toBeVisible();
  await shot(page, "river");
});
