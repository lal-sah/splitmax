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
  await expect(page.getByText("Step 1 of 5")).toBeVisible();
  // No errors before the customer has tried anything (no premature validation).
  await expect(page.getByText("Choose a store.")).toHaveCount(0);
  await primary(page).click();
  await expect(page.getByText("Choose a store.")).toBeVisible();
  await expect(page.getByText("Enter your sales tax rate.")).toBeVisible();
  await expect(page.locator("#merchant")).toBeFocused();
  await expect(page.getByRole("heading", { level: 1, name: "Where are you shopping?" })).toBeVisible();

  await page.getByRole("radio", { name: /Costco\.com/ }).click();
  await expect(page.getByText("Choose a store.")).toHaveCount(0); // clears as soon as it's fixed
  await page.getByLabel("Tax rate").fill("7");
  await expect(page.getByText("Enter your sales tax rate.")).toHaveCount(0);
  await primary(page).click();

  await expect(page.getByRole("heading", { level: 1, name: "What are you buying?" })).toBeVisible();
  await primary(page).click();
  await expect(page.getByText("Describe item 1.")).toBeVisible();
  await expect(page.locator("#item-0-desc")).toBeFocused();
  await expect(page.locator("#item-0-desc")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Item", { exact: true }).fill("French-door refrigerator with installation");
  await page.getByLabel("Type").selectOption("appliance_with_installation");
  await page.getByLabel("Price before tax").fill("3499.93");
  await page.getByRole("button", { name: "Add another item" }).click();
  await page.locator("#item-1-desc").fill("Water filter 3-pack");
  await page.locator("#item-1-price").fill("400");
  await expect(page.getByText("$4,172.93")).toBeVisible();
  await primary(page).click();

  await expect(page.getByRole("heading", { level: 1, name: "Which cards do you have?" })).toBeVisible();
}

async function pickBenchmarkCards(page: Page) {
  await primary(page).click();
  await expect(page.getByText("Select at least one card you have.")).toBeVisible();
  await expect(page.locator("#cards")).toBeFocused();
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
  await expect(primary(page)).toHaveText("Review and pay");
  await primary(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Review and pay" })).toBeVisible();
  await expect(page.getByText("Step 5 of 5")).toBeVisible();
  const pay = primary(page);
  await expect(pay).toHaveText(/Confirm and pay \$[\d,.]+|Confirm and unlock \(free\)/);

  await pay.click();
  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Step-by-step plan" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();

  // Start a new purchase asks first; "Keep my plan" changes nothing.
  await primary(page).click();
  const dialog = page.getByRole("dialog", { name: "Start a new purchase?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep my plan" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
  await primary(page).click();
  await dialog.getByRole("button", { name: "Start over" }).click();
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
      await expect(page.getByRole("heading", { level: 1, name: "Review and pay" })).toBeVisible();
      await check("review");
      await primary(page).click();
      await expect(page.getByRole("heading", { name: "Step-by-step plan" })).toBeVisible({ timeout: 30_000 });
      await check("plan");
      await primary(page).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check("confirm dialog");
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
    await expect(page.getByRole("heading", { level: 1, name: "Review and pay" })).toBeVisible();
    await noOverflow();
    await primary(page).click();
    await expect(page.getByRole("heading", { name: "Step-by-step plan" })).toBeVisible({ timeout: 30_000 });
    await noOverflow();
  });
}

test("errors appear only after leaving a filled field, with text and icon, and clear when fixed", async ({ page }) => {
  await page.goto("/?step=store");
  await page.getByRole("button", { name: /Try an example/ }).click();
  await primary(page).click();
  const price = page.locator("#item-1-price");
  await price.fill("abc");
  await expect(page.locator("#item-1-price-error")).toHaveCount(0); // still typing
  await page.locator("#item-1-desc").focus();
  const error = page.locator("#item-1-price-error");
  await expect(error).toHaveText("Enter a price above $0 for item 2.");
  await expect(error.locator("svg")).toHaveCount(1);
  await expect(price).toHaveAttribute("aria-describedby", "item-1-price-error");
  await price.fill("12");
  await expect(error).toHaveCount(0);
  await expect(price).not.toHaveAttribute("aria-invalid", "true");
});

test("removing an item can be undone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Try an example/ }).click();
  await primary(page).click();
  await page.getByRole("button", { name: "Remove item 2" }).click();
  await expect(page.locator("#item-1-desc")).toHaveCount(0);
  const undo = page.getByRole("button", { name: "Undo" });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(page.locator("#item-1-desc")).toHaveValue("Water filter 3-pack");
});

test("sticky bars never cover the focused field", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: /Try an example/ }).click();
  await primary(page).click();
  const header = await page.locator("header").boundingBox();
  const footer = await page.locator("footer").boundingBox();
  for (const id of ["#item-0-desc", "#item-0-price", "#item-1-desc", "#item-1-price", "#add-item"]) {
    await page.locator(id).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const box = (await page.locator(id).boundingBox())!;
    expect(box.y, `${id} under header`).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
    expect(box.y + box.height, `${id} under footer`).toBeLessThanOrEqual(footer!.y + 1);
  }
});

/* ---------------- Spec 004: review & pay, locked quotes ---------------- */

/** The savings breakdown rows as { label: value }. */
const breakdown = async (page: Page, header: string) => {
  const group = page.locator("section", { has: page.getByRole("heading", { name: header, exact: true }) });
  await expect(group).toBeVisible();
  const rows = await group.locator("div.flex.min-h-11").allInnerTexts();
  return Object.fromEntries(rows.map((r) => r.split("\n").map((x) => x.trim()).filter(Boolean)).map(([k, ...v]) => [k, v.join(" ")]));
};

async function toSavings(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try an example/ }).click();
  for (let i = 0; i < 3; i++) await primary(page).click();
  await expect(page.getByText("You keep")).toBeVisible();
}

test("review shows the order and the same numbers; the plan matches the paid quote", async ({ page }) => {
  await toSavings(page);
  const onSavings = await breakdown(page, "Your savings");
  expect(onSavings["Cash back with SplitMax"]).toMatch(/^\$[\d,]+\.\d\d$/);

  await primary(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Review and pay" })).toBeVisible();
  await expect(page.getByText("Costco.com", { exact: true })).toBeVisible();
  await expect(page.getByText("French-door refrigerator with installation")).toBeVisible();
  await expect(page.getByText("Water filter 3-pack")).toBeVisible();
  const items = await breakdown(page, "Items (2)");
  expect(items).toMatchObject({ Subtotal: "$3,899.93", "Sales tax": "$273.00", "Order total": "$4,172.93" });
  await expect(page.getByText("Cards in your plan")).toBeVisible();
  expect(await breakdown(page, "Your savings")).toEqual(onSavings);
  await expect(primary(page)).toHaveText(`Confirm and pay ${onSavings["SplitMax fee (20% of the extra)"].replace("−", "")}`);

  await primary(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible({ timeout: 30_000 });
  const paid = await breakdown(page, "What you paid for");
  expect(paid["Cash back with SplitMax"]).toBe(onSavings["Cash back with SplitMax"]);
  expect(paid["Extra cash back"]).toBe(onSavings["Extra cash back"]);
  expect(paid["SplitMax fee paid"]).toBe(onSavings["SplitMax fee (20% of the extra)"]);
  expect(paid["You keep"]).toBe(onSavings["You keep"]);
  await expect(page.getByText(`${onSavings["Cash back with SplitMax"]}`).first()).toBeVisible();
});

test("review survives a reload without recalculating; Edit leads to a new quote", async ({ page }) => {
  await toSavings(page);
  await primary(page).click();
  const before = await breakdown(page, "Your savings");
  let quoteCalls = 0;
  page.on("request", (r) => r.url().endsWith("/api/quote") && quoteCalls++);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Review and pay" })).toBeVisible();
  expect(await breakdown(page, "Your savings")).toEqual(before);
  expect(quoteCalls).toBe(0);

  await page.getByRole("button", { name: "Edit items" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What are you buying?" })).toBeVisible();
  await page.locator("#item-1-price").fill("900");
  await page.getByRole("button", { name: /Step 5: Review/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Review and pay" })).toBeVisible();
  await expect.poll(async () => (await breakdown(page, "Your savings"))["Cash back with SplitMax"]).not.toBe(before["Cash back with SplitMax"]);
  expect(quoteCalls).toBe(1);
});

test("an expired quote is refreshed instead of paid", async ({ page }) => {
  await toSavings(page);
  await primary(page).click();
  await page.route("**/api/checkout", (route) =>
    route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "Expired", code: "QUOTE_STALE" }) }),
  );
  await primary(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your savings" })).toBeVisible();
  await expect(page.getByText("Your quote was refreshed. Please review it again.")).toBeVisible();
  await expect(page.getByText("You keep")).toBeVisible();
});
