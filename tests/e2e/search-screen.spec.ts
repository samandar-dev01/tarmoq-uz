import { test, expect, type Page } from "@playwright/test";
import { settled } from "./helpers";

// The home page's search: pressing the field opens a screen of its own, with recent and popular searches, and
// suggestions while typing. Only the demo creators are relied on.

const POPULAR = ["Toʻy fotografi", "Reels uchun mobilograf", "Samarqand videograf", "Dron orqali tasvirga olish", "Video montaj"];
const homeField = (page: Page) => page.getByRole("searchbox", { name: "Sizga nima kerak?" });
const screen = (page: Page) => page.getByRole("dialog", { name: "Qidiruv" });
const field = (page: Page) => screen(page).getByRole("combobox", { name: "Sizga nima kerak?" });
// The suggestions only: the city selector's choices are options too.
const options = (page: Page) => screen(page).getByRole("listbox", { name: "Takliflar" }).getByRole("option");
const section = (page: Page, name: string) => screen(page).getByRole("region", { name });
const typed = (page: Page) => page.locator("[data-typed]");

async function openHome(page: Page) {
  await page.goto("/");
  await settled(page);
}
async function openScreen(page: Page) {
  await homeField(page).click();
  await expect(field(page)).toBeFocused();
}

test("pressing the field opens the screen, with popular searches and no history yet", async ({ page }) => {
  await openHome(page);
  await expect(screen(page)).toBeHidden();
  await openScreen(page);
  const box = (await screen(page).boundingBox())!;
  expect(box.width).toBeCloseTo(page.viewportSize()!.width, 0);
  expect(box.height).toBeCloseTo(page.viewportSize()!.height, 0);
  await expect(section(page, "Mashhur qidiruvlar").getByRole("link")).toHaveText(POPULAR);
  await expect(section(page, "Oxirgi qidiruvlar")).toHaveCount(0);
});

test("typing suggests at once, a city narrows it, and Enter opens the results", async ({ page }) => {
  await openHome(page);
  await openScreen(page);
  await field(page).fill("foto");
  await expect(options(page).nth(0)).toContainText("Fotograf");
  await expect(options(page).nth(1)).toContainText("Toʻy fotografi");
  await expect(options(page).nth(2)).toContainText("Mahsulot fotografi");
  await screen(page).getByRole("combobox", { name: "Shahar" }).selectOption("Toshkent");
  await expect(options(page).nth(0)).toContainText("Toshkent");
  await field(page).press("Enter");
  await expect(page).toHaveURL(/\/search\?q=foto&city=Toshkent$/);
  await expect(screen(page)).toHaveCount(0);
});

test("creators are suggested by name, with their city, and open their profile", async ({ page }) => {
  await openHome(page);
  await openScreen(page);
  await field(page).fill("Jasur");
  const creator = options(page).filter({ hasText: "Jasur Karimov" }).first();
  await expect(creator).toContainText("Ijodkor · Andijon");
  await creator.click();
  await expect(page).toHaveURL(/\/providers\/jasur-karimov$/);
});

test("arrows pick a suggestion and Enter follows it", async ({ page }) => {
  await openHome(page);
  await openScreen(page);
  await field(page).fill("mont");
  await expect(options(page).first()).toContainText("Video montaj");
  await field(page).press("ArrowDown");
  await expect(options(page).first()).toHaveAttribute("aria-selected", "true");
  await field(page).press("Enter");
  await expect(page).toHaveURL(/\/search\?category=video-editing$/);
});

test("recent searches: the latest five, newest first, each can be opened or removed", async ({ page }) => {
  await openHome(page);
  for (const words of ["bir", "ikki", "uch", "tort", "besh", "olti"]) {
    await openScreen(page);
    await field(page).fill(words);
    await field(page).press("Enter");
    await expect(page).toHaveURL(new RegExp(`q=${words}$`));
    await openHome(page);
  }
  await openScreen(page);
  const recent = section(page, "Oxirgi qidiruvlar");
  await expect(recent.getByRole("link")).toHaveText(["olti", "besh", "tort", "uch", "ikki"]);
  await recent.getByRole("button", { name: "Tarixdan oʻchirish: tort" }).click();
  await expect(recent.getByRole("link")).toHaveText(["olti", "besh", "uch", "ikki"]);
  await expect(field(page)).toBeFocused();
  await recent.getByRole("link", { name: "uch" }).click();
  await expect(page).toHaveURL(/\/search\?q=uch$/);
  // Removing the last one takes the heading away too.
  await openHome(page);
  await openScreen(page);
  for (const words of ["uch", "olti", "besh", "ikki"]) await recent.getByRole("button", { name: `Tarixdan oʻchirish: ${words}` }).click();
  await expect(recent).toHaveCount(0);
});

test("a popular search opens its results; Back returns to the home page, not to the screen", async ({ page }) => {
  await openHome(page);
  await openScreen(page);
  await section(page, "Mashhur qidiruvlar").getByRole("link", { name: "Samarqand videograf" }).click();
  await expect(page).toHaveURL(/\/search\?q=videograf&city=Samarqand$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(screen(page)).toHaveCount(0);
});

test("the close button, Escape and the browser's Back button each leave the screen and stay on the page", async ({ page }) => {
  await page.goto("/search");
  await openHome(page);
  for (const leave of [() => screen(page).getByRole("button", { name: "Yopish" }).click(), () => page.keyboard.press("Escape"), () => page.goBack()]) {
    await openScreen(page);
    await leave();
    await expect(screen(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/$/);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  }
  // One more Back leaves the home page: the screen left nothing behind in the history.
  await page.goBack();
  await expect(page).toHaveURL(/\/search$/);
});

test("on a phone there is a back arrow, and the screen's controls are easy to press", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await openHome(page);
  await homeField(page).tap();
  await expect(field(page)).toBeFocused();
  await expect(screen(page).getByRole("button", { name: "Yopish" })).toHaveCount(0);
  const back = screen(page).getByRole("button", { name: "Orqaga" });
  for (const control of [back, field(page), screen(page).getByRole("button", { name: "Qidirish", exact: true }), screen(page).getByRole("link", { name: "Video montaj" })]) {
    // Rounded: the browser can report a 44px box as 43.999998.
    expect(Math.round((await control.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  }
  await back.tap();
  await expect(screen(page)).toHaveCount(0);
  await context.close();
});

test("the keyboard reaches the field without opening anything; typing then opens the screen with what was typed", async ({ page }) => {
  await openHome(page);
  await homeField(page).focus();
  await expect(screen(page)).toHaveCount(0);
  await page.keyboard.type("dron");
  await expect(field(page)).toHaveValue("dron");
  await expect(field(page)).toBeFocused();
});

test("the examples are typed over the idle field, and never while it is in use", async ({ page }) => {
  await openHome(page);
  await expect(homeField(page)).toHaveAttribute("placeholder", "Masalan, toʻy fotografi, reels montaj, dron tasvirga olish...");
  await expect(typed(page)).toHaveText("Masalan, toʻy fotografi", { timeout: 15_000 });
  await expect(typed(page)).toHaveText(/^Masalan, r/, { timeout: 15_000 }); // erased, then the next one
  await homeField(page).focus();
  await expect(page.locator("[data-typewriter]")).toHaveCount(0);
  await homeField(page).blur();
  await expect(page.locator("[data-typewriter]")).toHaveCount(1);
});

test("with less motion asked for, the placeholder stays still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page);
  await expect(page.locator("[data-typewriter]")).toHaveCount(0);
});

test("without JavaScript the field and button still search", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await homeField(page).fill("reels");
  await page.getByRole("button", { name: "Qidirish", exact: true }).first().click();
  await expect(page).toHaveURL(/\/search\?q=reels&city=$/);
  await context.close();
});
