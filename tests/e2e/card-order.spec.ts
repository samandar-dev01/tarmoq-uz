import { test, expect, type Page } from "@playwright/test";
import { login, settled } from "./helpers";

// A package card (search, and the home page's rows) opens its package on the creator's page, and has its own
// "Buyurtma berish" for whoever may order: a visitor is asked to sign up as a client, a client goes to the order form.

const firstCard = (page: Page) => page.locator("main a[href*='?package=']").first();
const packageOf = async (page: Page) => /package=([^&#]+)/.exec((await firstCard(page).getAttribute("href")) ?? "")?.[1] ?? "";

test("a card opens its package on the creator's page, on the packages tab", async ({ page }) => {
  await page.goto("/search");
  await settled(page);
  const id = await packageOf(page);
  expect(id).not.toBe("");
  await firstCard(page).click();
  await expect(page).toHaveURL(new RegExp(`/providers/[a-z0-9-]+\\?package=${id}#paket-${id}$`));
  await expect(page.getByRole("tab", { name: "Xizmatlar" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(`[id="paket-${id}"]`)).toHaveAttribute("aria-current", "true");
});

test("a visitor's card button asks them to sign up as a client, without leaving the list", async ({ page }) => {
  await page.goto("/search");
  await settled(page);
  await page.getByRole("link", { name: /^Buyurtma berish: / }).first().click();
  await expect(page.getByRole("dialog", { name: "Buyurtma berish uchun roʻyxatdan oʻting" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/search");
});

test("a client's card button opens that package's order form, from search and from the home page", async ({ page }) => {
  await login(page, "client@demo.test");
  for (const path of ["/search", "/"]) {
    await page.goto(path);
    await settled(page);
    const id = await packageOf(page);
    expect(id).not.toBe("");
    await page.locator(`main a[href="/orders/new?service=${id}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`/orders/new\\?service=${id}$`));
  }
});

test("an admin sees the cards without order buttons", async ({ page }) => {
  await login(page, "admin@demo.test");
  await page.goto("/search");
  await settled(page);
  await expect(firstCard(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Buyurtma berish: / })).toHaveCount(0);
});

test("from the keyboard: the card's link rings the whole card, then the heart, then the order button", async ({ page }) => {
  await page.goto("/search");
  await settled(page);
  const link = firstCard(page);
  await link.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab"); // a keyboard focus, so :focus-visible holds
  await expect(link).toBeFocused();
  // The ring is on the card around the link (on the link itself the picture would cover it).
  const card = link.locator("xpath=..");
  expect(await card.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Tab");
  await expect(card.getByRole("button", { name: /saqla/i })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(card.getByRole("link", { name: /^Buyurtma berish: / })).toBeFocused();
});
