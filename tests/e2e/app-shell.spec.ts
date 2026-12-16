import { test, expect, type Page } from "@playwright/test";
import { login, settled } from "./helpers";

/**
 * The app layout around every page: the side menu of the workspace pages (a drawer on a phone; public pages have none), the search field in the top bar, the panel on the
 * right of a page, and the tabs of a creator's page. Seeded accounts only; nothing here writes data.
 */

const CLIENT = "client@demo.test";
const CREATOR = "jasur@demo.test";
const PROFILE = "/providers/jasur-karimov";

const sideMenu = (page: Page) => page.getByRole("navigation", { name: "Asosiy menyu" });
const panel = (page: Page) => page.locator('aside[aria-label="Yon panel"]');
const menuButton = (page: Page) => page.locator("header").getByRole("button", { name: "Menyu", exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

test.describe("the side menu", () => {
  test("Sevimlilar and Premium are shown as coming soon and cannot be pressed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, CLIENT);
    await page.goto("/dashboard/client");
    await settled(page);
    const soon = sideMenu(page).getByRole("link", { name: /^Sevimlilar/ });
    await expect(soon).toContainText("Tez orada");
    await expect(soon).toHaveAttribute("aria-disabled", "true");
    await expect(soon).not.toHaveAttribute("href", /.*/);
    const premium = page.getByRole("region", { name: "Premium obuna" });
    await expect(premium).toContainText("Tez orada");
    await expect(premium.getByRole("button", { name: /Faollashtirish/ })).toBeDisabled();
  });

  test("a creator's menu has no creator list, no search field and no way to reach the search page", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, CREATOR);
    await page.goto("/dashboard/provider");
    await settled(page);
    await expect(page.getByRole("search")).toHaveCount(0);
    await expect(page.locator('a[href="/search"]')).toHaveCount(0);
    await expect(sideMenu(page).getByText("Sevimlilar")).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
  });

  test("the search field in the top bar opens the search page with what was typed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PROFILE);
    await settled(page);
    await page.getByRole("searchbox", { name: "Qidiruv" }).fill("reel");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=reel$/);
    // The search page has its own field, so the top bar does not repeat it there (nor on the home page).
    await expect(page.locator("header").getByRole("searchbox")).toHaveCount(0);
    await page.goto("/");
    await expect(page.locator("header").getByRole("searchbox")).toHaveCount(0);
  });
});

test.describe("the sign-in and sign-up pages are bare", () => {
  for (const path of ["/login?role=client", "/login?role=provider", "/register?role=client"]) {
    test(`${path}: the logo and the form, with no menu, no Premium card, no search and no second pair of sign-in buttons`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      await settled(page);
      await expect(sideMenu(page)).toHaveCount(0);
      await expect(page.getByRole("region", { name: "Premium obuna" })).toHaveCount(0);
      await expect(page.getByRole("search")).toHaveCount(0);
      await expect(page.locator("header").getByRole("link", { name: /sifatida kirish$/ })).toHaveCount(0);
      await expect(page.locator("header").getByRole("link", { name: "Tarmoq.uz: bosh sahifa" })).toBeVisible();
      await expect(page.locator("header").getByRole("button", { name: /rejimga oʻtish$/ })).toBeVisible(); // the colour-scheme button stays
      await expect(page.locator("main form")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    });
  }

  test("on a phone there is no Menyu button there either, and the logo is in the bar", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login?role=client");
    await settled(page);
    await expect(menuButton(page)).toHaveCount(0);
    await expect(page.locator("header").getByRole("link", { name: "Tarmoq.uz: bosh sahifa" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

});

test.describe("public pages have no side menu", () => {
  const PUBLIC = ["/", "/search", PROFILE, "/forgot", "/maxfiylik", "/forbidden", "/no-such-page"];

  for (const who of ["a visitor", "a client"] as const) {
    test(`${who}: no menu, no Premium card and no Menyu button, at any width, and the logo is in the bar`, async ({ page }) => {
      if (who === "a client") await login(page, CLIENT);
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        for (const path of PUBLIC) {
          await page.goto(path);
          await settled(page);
          const where = `${path} at ${width}`;
          await expect(page.locator("header").getByRole("link", { name: "Tarmoq.uz: bosh sahifa" }), where).toBeVisible();
          await expect(page.locator("#app-sidebar"), where).toHaveCount(0);
          await expect(menuButton(page), where).toHaveCount(0);
          await expect(page.getByRole("region", { name: "Premium obuna" }), where).toHaveCount(0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(width);
        }
      }
    });
  }

  test("the workspace keeps it, and it comes and goes as a client moves between the two", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, CLIENT);
    for (const path of ["/dashboard/client", "/messages", "/notifications", "/settings"]) {
      await page.goto(path);
      await settled(page);
      await expect(sideMenu(page), path).toBeVisible();
    }
    await sideMenu(page).getByRole("link", { name: "Ijodkorlar" }).click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(sideMenu(page)).toHaveCount(0);
    await page.goBack();
    await expect(sideMenu(page)).toBeVisible();
  });
});

test.describe("the panel on the right", () => {
  test("a client sees a quick order card and the top creators on the cabinet, from a wide screen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, CLIENT);
    await page.goto("/dashboard/client");
    await settled(page);
    await expect(panel(page)).toBeVisible();
    const order = panel(page).getByRole("link", { name: /Buyurtma berish/ });
    await expect(order).toHaveAttribute("href", "/search");
    await expect(panel(page).getByText("Tez buyurtma")).toBeVisible();
    await expect(panel(page).getByText("Top ijodkorlar")).toBeVisible();
    expect(await panel(page).locator("ul li a").count()).toBeGreaterThanOrEqual(1);
    await order.click();
    await expect(page).toHaveURL(/\/search$/);
  });

  test("a visitor sees it beside a creator's page, without that creator in the list", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PROFILE);
    await settled(page);
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).locator(`a[href="${PROFILE}"]`)).toHaveCount(0);
    // The packages are how you order from this creator; a second "Buyurtma berish" leading to the list would mean something else.
    await expect(panel(page).getByText("Tez buyurtma")).toHaveCount(0);
    await expect(panel(page).getByRole("link", { name: /Buyurtma berish/ })).toHaveCount(0);
    await expect(panel(page).getByText("Top ijodkorlar")).toBeVisible();
  });

  test("below the width where it fits, the page is drawn without it", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(PROFILE);
    await settled(page);
    await expect(panel(page)).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  });

  test("a creator and an admin get no panel at all, not even an empty column", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, CREATOR);
    await page.goto(PROFILE); // a creator's own page opens
    await settled(page);
    await expect(page.getByRole("heading", { level: 1, name: "Jasur Karimov" })).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    // An admin works from the admin area and is not offered the creator list either.
    await page.context().clearCookies();
    await login(page, "admin@demo.test");
    await page.goto(PROFILE);
    await settled(page);
    await expect(page.getByRole("heading", { level: 1, name: "Jasur Karimov" })).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
  });
});

test.describe("a creator's page: hero and tabs", () => {
  test("shows the name with the three numbers, and the packages first when there is no portfolio", async ({ page }) => {
    await page.goto(PROFILE);
    await settled(page);
    await expect(page.getByRole("heading", { level: 1, name: "Jasur Karimov" })).toBeVisible();
    for (const label of ["Sharhlar", "Bajarilgan ishlar", "Reyting"]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    // No blue tick: every public creator is approved, so it would tell nothing (and read as "identity checked").
    await expect(page.getByRole("img", { name: "Tasdiqlangan" })).toHaveCount(0);
    await expect(tab(page, "Xizmatlar")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Paketlar", exact: true })).toBeVisible();
  });

  test("a tab shows its panel and hides the others, and the arrow keys move between tabs", async ({ page }) => {
    await page.goto(PROFILE);
    await settled(page);
    await tab(page, "Izohlar").click();
    await expect(tab(page, "Izohlar")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel", { name: "Izohlar" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Paketlar", exact: true })).toBeHidden();
    await expect(page).toHaveURL(/#reviews$/); // written back without a reload or a scroll
    // Only the selected tab is in the tab order; the arrows, Home and End move and select.
    await expect(tab(page, "Xizmatlar")).toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Maʼlumot")).toBeFocused();
    await expect(tab(page, "Maʼlumot")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight"); // wraps to the first
    await expect(tab(page, "Portfolio")).toBeFocused();
    await page.keyboard.press("End");
    await expect(tab(page, "Maʼlumot")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tab(page, "Portfolio")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Portfolioga hali ish qoʻshilmagan")).toBeVisible();
  });

  test("an address that names a tab opens it, and the facts are in Maʼlumot", async ({ page }) => {
    await page.goto(`${PROFILE}#info`);
    await settled(page);
    await expect(tab(page, "Maʼlumot")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Qisqacha" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Himoyalangan buyurtma" })).toBeVisible();
  });

  test("changing tabs asks the server for nothing", async ({ page }) => {
    await page.goto(PROFILE);
    await settled(page);
    // Count what is asked for this very page (its HTML or its data). Links elsewhere on the page may be fetched ahead of time by
    // the browser in a production build; that is not the tabs asking for anything.
    const asked: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname === PROFILE) asked.push(r.url());
    });
    for (const name of ["Izohlar", "Maʼlumot", "Portfolio", "Xizmatlar"]) await tab(page, name).click();
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
  });
});

test.describe("on a phone, the side menu is a drawer", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("opens from the Menyu button, closes with Esc and hands the focus back, and closes when a page is chosen", async ({ page }) => {
    await login(page, CLIENT);
    await page.goto("/dashboard/client");
    await settled(page);
    await expect(sideMenu(page)).toBeHidden(); // closed: out of sight and out of the tab order
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
    expect((await menuButton(page).boundingBox())!.width).toBeGreaterThanOrEqual(44);

    await menuButton(page).click();
    await expect(sideMenu(page)).toBeVisible();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: "Menyuni yopish" })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // The page behind cannot be reached while the drawer is over it.
    expect(await page.locator("main").evaluate((el) => !!el.closest("[inert]"))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(sideMenu(page)).toBeHidden();
    await expect(menuButton(page)).toBeFocused();
    expect(await page.locator("main").evaluate((el) => !!el.closest("[inert]"))).toBe(false);

    // The dimmed page closes it too.
    await menuButton(page).click();
    await expect(sideMenu(page)).toBeVisible();
    await page.mouse.click(380, 400);
    await expect(sideMenu(page)).toBeHidden();

    // Choosing a page goes there and closes it. A public page has no drawer, and is left neither locked nor out of reach.
    await menuButton(page).click();
    await expect(sideMenu(page).getByRole("link", { name: "Ijodkorlar" })).toBeVisible();
    await sideMenu(page).getByRole("link", { name: "Ijodkorlar" }).click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(sideMenu(page)).toHaveCount(0);
    expect(await page.locator("main").evaluate((el) => !!el.closest("[inert]"))).toBe(false);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  });

  test("a client's drawer has the signed-in rows, and Chiqish signs out", async ({ page }) => {
    await login(page, CLIENT);
    await page.goto("/dashboard/client");
    await settled(page);
    await menuButton(page).click();
    await expect(sideMenu(page).getByRole("link", { name: "Buyurtmalar" })).toHaveAttribute("aria-current", "page");
    await expect(sideMenu(page).getByRole("link", { name: "Xabarlar" })).toBeVisible();
    await sideMenu(page).getByRole("button", { name: "Chiqish" }).click();
    await expect(page.locator("nav[aria-label='Kirish']").getByRole("link", { name: "Mijoz sifatida kirish" })).toBeVisible();
  });
});
