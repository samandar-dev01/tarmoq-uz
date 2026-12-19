import { test, expect, type Page } from "@playwright/test";
import { login, settled, jasurServiceId } from "./helpers";

// Sharing a package: the link opens for visitors and clients, and a visitor who presses "Order" is asked to register as
// a client, then lands on that package's order form.

const SLUG = "jasur-karimov";
const sharedUrl = (id: string) => `/providers/${SLUG}?package=${id}#paket-${id}`;

/** Opens the shared link and returns the package's card. */
async function follow(page: Page, id: string) {
  await page.goto(sharedUrl(id));
  await settled(page);
  return page.locator(`[id="paket-${id}"]`);
}

let serviceId: string;
test.beforeAll(async ({ playwright, baseURL }) => {
  const ctx = await playwright.request.newContext({ baseURL });
  serviceId = await jasurServiceId(ctx);
  await ctx.dispose();
});

test("the share button hands the package's link to the phone's share sheet", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => { (window as unknown as { shared: ShareData }).shared = data; } });
  });
  const card = await follow(page, serviceId);
  await card.getByRole("button", { name: /^Ulashish/ }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared);
  expect(shared.url).toBe(new URL(sharedUrl(serviceId), page.url()).href);
});

test("without a share sheet the link is copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { configurable: true, value: undefined }));
  const card = await follow(page, serviceId);
  await card.getByRole("button", { name: /^Ulashish/ }).click();
  await expect(card.getByRole("status")).toHaveText("Havola nusxalandi");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(sharedUrl(serviceId), page.url()).href);
});

test("if copying is refused too, the link is shown to be copied by hand", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    document.execCommand = () => false;
  });
  const card = await follow(page, serviceId);
  await card.getByRole("button", { name: /^Ulashish/ }).click();
  await expect(card.getByLabel("Havolani nusxalab oling")).toHaveValue(new URL(sharedUrl(serviceId), page.url()).href);
});

test("the link preview names the package", async ({ request }) => {
  const html = await (await request.get(`/providers/${SLUG}?package=${serviceId}`)).text();
  const title = /<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? "";
  expect(title).toContain("soʻm");
  expect(title).not.toBe("Jasur Karimov");
  expect(html).toContain(`?package=${serviceId}"`); // og:url keeps the package
  // An unknown package leaves the creator's own preview.
  const other = await (await request.get(`/providers/${SLUG}?package=nothing`)).text();
  expect(other).toContain('<meta property="og:title" content="Jasur Karimov"');
});

test("a visitor sees the shared package, and Order opens the sign-up pop-up, which can be closed", async ({ page }) => {
  const card = await follow(page, serviceId);
  await expect(card).toBeInViewport();
  await expect(card).toHaveAttribute("aria-current", "true");
  await expect(page.locator('li[aria-current="true"]')).toHaveCount(1);

  const popup = page.getByRole("dialog", { name: "Buyurtma berish uchun roʻyxatdan oʻting" });
  await expect(popup).toHaveCount(0);
  await card.getByRole("link", { name: "Buyurtma berish" }).click();
  await expect(popup).toBeVisible();
  expect(page.url()).toContain(`/providers/${SLUG}`); // still on the package
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);

  await card.getByRole("link", { name: "Buyurtma berish" }).click();
  await popup.getByRole("button", { name: "Yopish" }).click();
  await expect(popup).toHaveCount(0);

  await card.getByRole("link", { name: "Buyurtma berish" }).click();
  await page.mouse.click(5, 5); // the dimmed page around the box
  await expect(popup).toHaveCount(0);

  // The comparison table's buttons ask the same way.
  await page.getByRole("table").getByRole("link", { name: /^Buyurtma berish/ }).first().click();
  await expect(popup).toBeVisible();
});

test("a visitor registers from the pop-up as a client and lands on that package's order form", async ({ page }) => {
  const card = await follow(page, serviceId);
  const name = (await card.getByRole("heading").innerText()).trim();
  await card.getByRole("link", { name: "Buyurtma berish" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Mijoz sifatida roʻyxatdan oʻtish" }).click();

  await expect(page).toHaveURL(/\/register\?role=client/);
  await expect(page.getByRole("heading", { name: "Mijoz hisobini yarating" })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0); // no creator choice on this way in
  await settled(page);
  await page.getByLabel("Ism-familiya").fill("Share Client");
  await page.getByLabel("Email").fill(`e2e-share-${Date.now()}@example.test`);
  await page.getByLabel("Telefon", { exact: true }).fill("+998 90 123 45 67");
  await page.getByLabel("Parol").fill("Passw0rd!x");
  await page.getByRole("button", { name: "Roʻyxatdan oʻtish" }).click();

  await expect(page).toHaveURL(new RegExp(`/orders/new\\?service=${serviceId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  expect((await (await page.request.get("/api/auth/me")).json()).user.role).toBe("CLIENT");

  // Now a client: the same link shows the package, and Order goes straight to the form.
  const again = await follow(page, serviceId);
  await again.getByRole("link", { name: "Buyurtma berish" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/new\\?service=${serviceId}$`));
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("someone with a client account signs in from the pop-up and lands on the order form", async ({ page }) => {
  const card = await follow(page, serviceId);
  await card.getByRole("link", { name: "Buyurtma berish" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Kiring" }).click();
  await expect(page).toHaveURL(/\/login\?role=client/);
  await settled(page);
  await page.getByLabel("Email").fill("client@demo.test");
  await page.getByLabel("Parol").fill(process.env.SEED_DEMO_PASSWORD ?? "Demo12345!");
  await page.getByRole("button", { name: "Kirish" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/new\\?service=${serviceId}$`));
});

test("the ordinary sign-up still asks which kind of account", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("radio")).toHaveCount(2);
});

test("the owner can share their package; another creator does not see it", async ({ page, browser }) => {
  await login(page, "jasur@demo.test");
  const card = await follow(page, serviceId);
  await expect(card.getByRole("button", { name: /^Ulashish/ })).toBeVisible();
  await expect(card.getByRole("link", { name: "Buyurtma berish" })).toHaveCount(0);

  const other = await browser.newPage();
  await login(other, "madina@demo.test");
  await other.goto(sharedUrl(serviceId));
  await expect(other).toHaveURL(/\/forbidden/);
  await other.close();
});

for (const width of [320, 390]) {
  test(`on a ${width} px phone the card and the pop-up fit the screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    const card = await follow(page, serviceId);
    await expect(card).toBeInViewport();
    // Nothing on a package card sticks out of the screen (the cards clip, so the Order button would be cut off).
    const cut = await page.locator('li[id^="paket-"] :is(a, button, h3)').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().right > window.innerWidth).length);
    expect(cut).toBe(0);
    await card.getByRole("link", { name: "Buyurtma berish" }).click();
    const popup = page.getByRole("dialog");
    const box = (await popup.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    // No label spills out of its button (a link that wraps over lines has no client width, so only boxes are measured).
    expect(await popup.evaluate((d) => [...d.querySelectorAll("a, button")].filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
  });
}

test("the header's Order button opens the packages tab, from any tab", async ({ page }) => {
  await page.goto(`/providers/${SLUG}#reviews`);
  await settled(page);
  const services = page.getByRole("tab", { name: "Xizmatlar" });
  await expect(services).toHaveAttribute("aria-selected", "false");
  // The packages are hidden, so the only Order link that can be seen is the header's.
  await page.getByRole("link", { name: "Buyurtma berish" }).first().click();
  await expect(services).toHaveAttribute("aria-selected", "true");
  await expect(services).toBeInViewport();
  expect(page.url()).toContain(`/providers/${SLUG}#services`);
  await expect(page.locator(`[id="paket-${serviceId}"]`).getByRole("link", { name: "Buyurtma berish" })).toBeVisible();
});
