import { test, expect, type Page } from "@playwright/test";
import { settled } from "./helpers";

// The home page is for finding someone: one search, then real creators. Signing up is asked for only when a visitor
// wants to write to a creator or order from one. Only the demo creators are relied on.

const CREATOR = "/providers/jasur-karimov";
const FEATURED = "Tavsiya etilgan ijodkorlar";
const directions = (page: Page) => page.getByRole("navigation", { name: "Yoʻnalishlar menyusi" });
const creators = (page: Page) => page.getByRole("list", { name: FEATURED });

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`at ${width} px the creators start on the first screen, under one search and nothing else`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settled(page);
    const hero = page.locator("main section").first();
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText("Ijodingiz uchun kerakli insonni toping.");
    await expect(hero.getByText("Fotograf, videograf, mobilograf va boshqa ijodkorlarni shaharingizdan toping.")).toBeVisible();
    await expect(hero.getByRole("searchbox", { name: "Sizga nima kerak?" })).toBeVisible();
    await expect(hero.getByRole("combobox", { name: "Shahar" })).toHaveValue("");
    // No pictures, no row of directions and no way to sign up between the visitor and the results.
    await expect(hero.locator("img")).toHaveCount(0);
    await expect(hero.getByRole("link")).toHaveCount(0);
    await expect(directions(page)).toHaveCount(0);

    expect((await page.getByRole("heading", { level: 2, name: FEATURED }).boundingBox())!.y).toBeLessThan(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("each recommended creator's card says who, what, where, what others say and from what price, with one action", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  const card = creators(page).getByRole("listitem").filter({ hasText: "Jasur Karimov" });
  for (const text of ["Jasur Karimov", "Mobilograf", "Andijon", "Tasdiqlangan"]) await expect(card).toContainText(text);
  await expect(card).toContainText(/soʻmdan/);
  await expect(card).toContainText(/sharh/);
  await expect(card.getByRole("link")).toHaveCount(1);
  const action = card.getByRole("link", { name: "Profilni koʻrish: Jasur Karimov" });
  await expect(action).toHaveText("Profilni koʻrish");
  // The whole card is that one link: a press near its top opens the profile too.
  await card.click({ position: { x: 100, y: 40 } });
  await expect(page).toHaveURL(new RegExp(`${CREATOR}$`));
});

test("on a wide screen the creators are a grid of three or four", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await settled(page);
  const tops = await creators(page).getByRole("listitem").evaluateAll((items) => items.map((li) => Math.round(li.getBoundingClientRect().top)));
  const first = tops.filter((top) => top === tops[0]).length;
  expect(first).toBeGreaterThanOrEqual(3);
  expect(first).toBeLessThanOrEqual(4);
});

test("on a phone the creators slide sideways, with the next one peeking in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await settled(page);
  const list = creators(page);
  expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth + 100)).toBe(true);
  const [one, two] = await list.getByRole("listitem").evaluateAll((items) => items.slice(0, 2).map((li) => li.getBoundingClientRect().toJSON() as DOMRect));
  expect(two!.top).toBe(one!.top);
  expect(two!.left).toBeGreaterThan(one!.right);
  expect(two!.left).toBeLessThan(390); // part of it shows
  expect(two!.right).toBeGreaterThan(390); // and part does not
});

test("«Barcha ijodkorlarni koʻrish» opens the creators view of the search", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.getByRole("link", { name: "Barcha ijodkorlarni koʻrish" }).click();
  await expect(page).toHaveURL(/\/search\?view=creators$/);
  const tabs = page.getByRole("navigation", { name: "Natijalar turi" });
  await expect(tabs.getByRole("link", { name: "Ijodkorlar" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/^\d+ ta ijodkor topildi$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Profilni koʻrish: Jasur Karimov" })).toBeVisible();
  // The filters stay in this view, and the other view is one press away.
  await page.getByLabel("Shahar", { exact: true }).selectOption("Toshkent");
  await page.getByRole("button", { name: "Filtrlarni qoʻllash" }).click();
  await expect(page).toHaveURL(/view=creators/);
  await expect(page.getByText("1 ta ijodkor topildi")).toBeVisible();
  await tabs.getByRole("link", { name: "Xizmatlar" }).click();
  await expect(page).toHaveURL(/\/search\?(?!.*view=).*city=Toshkent/);
  await expect(page.getByText(/^\d+ ta xizmat topildi$/)).toBeVisible();
});

test("the row of directions stays on the search page and on a creator's page", async ({ page }) => {
  for (const path of ["/search", CREATOR]) {
    await page.goto(path);
    await settled(page);
    await expect(directions(page), path).toBeVisible();
  }
  // It comes back when moving between pages in the browser, and goes again on the home page.
  await page.locator("header a").first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(directions(page)).toHaveCount(0);
});

test("writing to a creator asks to sign in, and signing up from there keeps the way back", async ({ page }) => {
  await page.goto(CREATOR);
  await settled(page);
  await page.getByRole("link", { name: "Xabar yozish" }).click();
  await expect(page).toHaveURL(/\/login\?role=client&next=%2Fmessages/);
  const next = new URL(page.url()).searchParams.get("next")!;
  const signUp = page.getByRole("link", { name: "Roʻyxatdan oʻting" });
  await expect(signUp).toBeVisible();
  await signUp.click();
  await expect(page).toHaveURL(/\/register\?/);
  expect(new URL(page.url()).searchParams.get("next")).toBe(next);
});
