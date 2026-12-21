import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/*
 * Spec 003 acceptance: guided flow, navigation, payment → plan, start over,
 * accessibility (axe) and no horizontal scrolling.
 */

const primary = (page: Page) => page.locator("footer button");

async function fillCostco(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Where are you shopping?" })).toBeVisible();
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await expect(primary(page)).toBeDisabled();
  await expect(page.getByText("Choose a store.")).toBeVisible();

  await page.getByRole("radio", { name: /Costco\.com/ }).click();
  await expect(page.getByText("Enter your sales tax rate.")).toBeVisible();
  await page.getByLabel("Tax rate").fill("7");
  await primary(page).click();

  await expect(page.getByRole("heading", { level: 1, name: "What are you buying?" })).toBeVisible();
  await expect(page.getByText("Describe item 1.")).toBeVisible();
  await page.getByLabel("Item", { exact: true }).fill("French-door refrigerator with installation");
  await page.getByLabel("Type").selectOption("appliance_with_installation");
  await page.getByLabel("Price before tax").fill("3499.93");
  await page.getByRole("button", { name: "Add another item" }).click();
  await page.locator("#item-1-desc").fill("Water filter 3-pack");
  await page.locator("#item-1-price").fill("400");
  await expect(page.getByText("$4,172.93")).toBeVisible();
  await primary(page).click();

  await expect(page.getByRole("heading", { level: 1, name: "Which cards do you have?" })).toBeVisible();
  await expect(primary(page)).toBeDisabled();
}

async function pickBenchmarkCards(page: Page) {
  for (const name of [/Customized Cash/, /PayPal/, /Uncapped flat-rate/]) {
    await page.getByRole("checkbox", { name }).first().click();
  }
  await expect(primary(page)).toHaveText("See my savings");
  await primary(page).click();
}

test("walks through four screens to the savings quote, pays and sees the plan", async ({ page }) => {
  await fillCostco(page);
  await pickBenchmarkCards(page);

  await expect(page.getByRole("heading", { level: 1, name: "Your savings" })).toBeVisible();
  await expect(page.getByText("SplitMax found")).toBeVisible();
  await expect(page.getByText("You keep")).toBeVisible();
  const pay = primary(page);
  await expect(pay).toHaveText(/Pay \$[\d,.]+ and unlock my plan|Unlock my plan \(free\)/);

  await pay.click();
  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Step-by-step plan" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();

  await primary(page).click(); // Start a new purchase
  await expect(page.getByRole("heading", { level: 1, name: "Where are you shopping?" })).toBeVisible();
  await page.getByRole("radio", { name: /Amazon/ }).click();
  await page.getByLabel("Tax rate").fill("8");
  await primary(page).click();
  await expect(page.getByLabel("Item", { exact: true })).toHaveValue("");
  await page.getByLabel("Item", { exact: true }).fill("TV");
  await page.getByLabel("Price before tax").fill("500");
  await primary(page).click();
  // Cards were kept.
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3);
});

test("Back, browser back and reload keep answers; incomplete steps can't be skipped", async ({ page }) => {
  await fillCostco(page);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "What are you buying?" })).toBeVisible();
  await expect(page.locator("#item-1-desc")).toHaveValue("Water filter 3-pack");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "What are you buying?" })).toBeVisible();
  await expect(page.locator("#item-0-price")).toHaveValue("3499.93");

  await page.getByRole("button", { name: "Store", exact: true }).click(); // nav-bar Back
  await expect(page.getByRole("heading", { level: 1, name: "Where are you shopping?" })).toBeVisible();
  await expect(page.getByLabel("Tax rate")).toHaveValue("7");

  // Savings isn't reachable before cards are chosen.
  await expect(page.getByRole("button", { name: /Step 4: Savings/ })).toBeDisabled();
  await page.goto("/?step=savings");
  await expect(page.getByRole("heading", { level: 1, name: "Which cards do you have?" })).toBeVisible();
});

test("changing an earlier answer refreshes the quote", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Try an example/ }).click();
  await page.getByRole("button", { name: /Step 3: Cards/ }).click();
  await primary(page).click();
  const extra = page.locator("section[aria-label='Extra cash back'] p").nth(1);
  await expect(extra).toHaveText(/^\+\$/);
  const before = await extra.textContent();

  await page.getByRole("button", { name: /Step 2: Items/ }).click();
  await page.locator("#item-1-price").fill("900");
  await page.getByRole("button", { name: /Step 4: Savings/ }).click();
  await expect(extra).not.toHaveText(before!);
});

for (const scheme of ["light", "dark"] as const) {
  for (const width of [390, 1280]) {
    test(`no serious accessibility issues on every screen (${scheme}, ${width}px)`, async ({ page }) => {
      // Reduced motion so contrast isn't measured mid-fade.
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const check = async (label: string) => {
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        const bad = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
        expect(bad.map((v) => `${label}: ${v.id} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
      };
      await check("store (empty)");
      await page.getByRole("button", { name: /Try an example/ }).click();
      await check("store");
      await primary(page).click();
      await check("items");
      await primary(page).click();
      await page.getByText("Card details").click();
      await check("cards");
      await primary(page).click();
      await expect(page.getByText("You keep")).toBeVisible();
      await check("savings");
      await primary(page).click();
      await expect(page.getByRole("heading", { name: "Step-by-step plan" })).toBeVisible({ timeout: 30_000 });
      await check("plan");
    });
  }
}

for (const width of [320, 390]) {
  test(`no horizontal scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: /Try an example/ }).click();
    for (let i = 0; i < 3; i++) {
      await noOverflow();
      await primary(page).click();
    }
    await expect(page.getByText("You keep")).toBeVisible();
    await noOverflow();
    await primary(page).click();
    await expect(page.getByRole("heading", { name: "Step-by-step plan" })).toBeVisible({ timeout: 30_000 });
    await noOverflow();
  });
}
