import { test, expect, type Page } from "@playwright/test";
import { apiAs, goodBrief, jasurServiceId, registerApi, settled } from "./helpers";

// Joining (first how the account will be used, then its details) and switching one account between client and creator.

const QUESTION = "Tarmoq.uz’dan qanday foydalanmoqchisiz?";

async function fillAndSubmit(page: Page) {
  await page.getByLabel("Ism-familiya").fill("E2E Joiner");
  await page.getByLabel("Email").fill(`e2e-join-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`);
  await page.getByLabel("Parol").fill("Passw0rd!x");
  await page.getByRole("button", { name: "Roʻyxatdan oʻtish" }).click();
}

test("«Qoʻshilish» asks how the site will be used, with two equal choices and no third", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.locator("header").getByRole("link", { name: "Qoʻshilish" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { level: 1, name: QUESTION })).toBeVisible();
  const client = page.getByRole("link", { name: /^Mijozman/ });
  const creator = page.getByRole("link", { name: /^Ijodkorman/ });
  await expect(client).toContainText("Ijodkorlarni toping, ishlarini koʻring va xizmat buyurtma qiling.");
  await expect(creator).toContainText("Xizmatlaringizni joylang, portfelingizni koʻrsating va yangi mijozlarni toping.");
  await expect(page.getByRole("main").getByRole("listitem").getByRole("link")).toHaveCount(2);
  await expect(page.getByText("Ikkalasi ham")).toHaveCount(0);
  const [a, b] = await Promise.all([client, creator].map(async (x) => (await x.boundingBox())!));
  expect(Math.abs(a!.width - b!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(a!.height - b!.height)).toBeLessThanOrEqual(1);
  // No account details before the choice.
  await expect(page.getByLabel("Email")).toHaveCount(0);
});

for (const [name, lands] of [["Mijozman", /\/search$/], ["Ijodkorman", /\/dashboard\/provider\/profile\/wizard$/]] as const) {
  test(`«${name}» goes on to the account form, which can be changed, and makes the account`, async ({ page }) => {
    await page.goto("/register");
    await settled(page);
    await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Hisob yarating" })).toBeVisible();
    await expect(page.locator("form")).toContainText(name);
    await expect(page.getByRole("link", { name: "Oʻzgartirish" })).toHaveAttribute("href", "/register");
    await settled(page);
    await fillAndSubmit(page);
    await expect(page).toHaveURL(lands);
  });
}

test("an address that names no known choice asks again", async ({ page }) => {
  await page.goto("/register?role=both");
  await expect(page.getByRole("heading", { level: 1, name: QUESTION })).toBeVisible();
});

test("the choice keeps the way back to what the visitor wanted", async ({ page }) => {
  await page.goto("/register?next=%2Forders%2Fnew%3Fservice%3Dabc");
  await expect(page.getByRole("link", { name: /^Mijozman/ })).toHaveAttribute("href", "/register?role=client&next=%2Forders%2Fnew%3Fservice%3Dabc");
});

test("one account switches to creator and back in the settings", async ({ page }) => {
  await page.goto("/register?role=client");
  await settled(page);
  await fillAndSubmit(page);
  await expect(page).toHaveURL(/\/search$/);

  await page.goto("/settings");
  await settled(page);
  await expect(page.getByText("Hozir: mijoz rejimi")).toBeVisible();
  await page.getByRole("button", { name: "Ijodkor rejimiga oʻtish" }).click();
  await expect(page).toHaveURL(/\/dashboard\/provider\/profile\/wizard$/);

  await page.goto("/settings");
  await settled(page);
  await expect(page.getByText("Hozir: ijodkor rejimi")).toBeVisible();
  await page.getByRole("button", { name: "Mijoz rejimiga oʻtish" }).click();
  await expect(page).toHaveURL(/\/search$/);
  await page.goto("/dashboard/client");
  await expect(page).toHaveURL(/\/dashboard\/client$/);
});

test("a creator working as a client is not listed, not orderable, and comes back on switching again", async ({ browser }) => {
  const creator = await apiAs("bobur@demo.test");
  const visitor = await browser.newPage();
  const listed = async () => ((await (await visitor.request.get("/api/providers?q=Bobur")).json()) as { total: number }).total;
  expect(await listed()).toBe(1);
  await visitor.goto("/providers/bobur-tursunov");
  const order = await visitor.getByRole("link", { name: "Buyurtma berish" }).first().getAttribute("href");
  const serviceId = decodeURIComponent(order!).match(/service=([a-z0-9]+)/)![1]!;

  try {
    expect((await creator.post("/api/account/mode", { data: { mode: "CLIENT" } })).status()).toBe(200);
    expect(await listed()).toBe(0);
    expect((await visitor.goto("/providers/bobur-tursunov"))!.status()).toBe(404);
    const client = await registerApi("CLIENT");
    expect((await client.ctx.post("/api/orders", { data: { serviceId, brief: goodBrief } })).status()).toBe(404);
    await client.ctx.dispose();
  } finally {
    // The demo creator goes back, whatever happened: other tests rely on the demo accounts.
    expect((await creator.post("/api/account/mode", { data: { mode: "PROVIDER" } })).status()).toBe(200);
  }
  expect(await listed()).toBe(1);
  await creator.dispose();
  await visitor.close();
});

test("no switch while an order is unfinished, on either side; nobody can ask to be an admin", async () => {
  const client = await registerApi("CLIENT");
  const serviceId = await jasurServiceId(client.ctx);
  const made = await client.ctx.post("/api/orders", { data: { serviceId, brief: goodBrief } });
  expect(made.status()).toBe(201);
  const { order } = (await made.json()) as { order: { id: string } };

  const refused = await client.ctx.post("/api/account/mode", { data: { mode: "PROVIDER" } });
  expect(refused.status()).toBe(409);
  expect(((await refused.json()) as { error: string }).error).toBe("Avval tugallanmagan buyurtmalarni yakunlang: 1 ta.");
  const jasur = await apiAs("jasur@demo.test");
  expect((await jasur.post("/api/account/mode", { data: { mode: "CLIENT" } })).status()).toBe(409);

  expect((await client.ctx.post("/api/account/mode", { data: { mode: "ADMIN" } })).status()).toBe(400);
  const admin = await apiAs("admin@demo.test");
  expect((await admin.post("/api/account/mode", { data: { mode: "CLIENT" } })).status()).toBe(403);

  // Once the order is cancelled, the switch goes through.
  expect((await client.ctx.post(`/api/orders/${order.id}/cancel`, { data: { reason: "E2E: not needed any more" } })).status()).toBe(200);
  expect((await client.ctx.post("/api/account/mode", { data: { mode: "PROVIDER" } })).status()).toBe(200);
  // As a creator the account can no longer order.
  expect((await client.ctx.post("/api/orders", { data: { serviceId, brief: goodBrief } })).status()).toBe(403);
  await Promise.all([client.ctx.dispose(), jasur.dispose(), admin.dispose()]);
});
