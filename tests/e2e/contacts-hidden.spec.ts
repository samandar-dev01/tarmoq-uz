import { test, expect, type APIRequestContext } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PASSWORD, apiAs, jasurServiceId, login, registerApi, settled } from "./helpers";

/**
 * Contacts are never shown to the other side: they read "•••" in the chat, the chat list and the order, before and after
 * the order is paid. And the admin can block a client who breaks the rule.
 */
const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

const PHONE = "+998 93 555 12 34";
const HANDLE = "@e2e_hidden_name";
const brief = `Kafem uchun 45 soniyalik reel kerak. Raqamim ${PHONE}, bogʻlaning.`;

const text = async (ctx: APIRequestContext, path: string) => await (await ctx.get(path)).text();

test("contacts stay hidden from the other person, also after payment", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const jasur = await apiAs("jasur@demo.test");
  const serviceId = await jasurServiceId(client.ctx);

  // A request (not bought yet): the creator reads the brief without the number, the client keeps their own words.
  const made = await client.ctx.post("/api/orders", { data: { serviceId, brief } });
  expect(made.status()).toBe(201);
  const orderId = (await made.json()).order.id as string;
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: { clientId: true, providerId: true, conversation: { select: { id: true } } } });
  const chatId = order.conversation!.id;

  const sent = await client.ctx.post(`/api/conversations/${chatId}/messages`, { data: { body: `Telegramim ${HANDLE}` } });
  expect(sent.status()).toBe(201);
  expect((await sent.json()).message).toMatchObject({ body: `Telegramim ${HANDLE}`, hidden: true });

  // Every way the creator can read it: the chat endpoint, the chat page, the chat list (page and endpoint), the order.
  for (const path of [`/api/conversations/${chatId}/messages`, `/messages/${chatId}`, "/messages", "/api/conversations", `/orders/${orderId}`]) {
    const body = await text(jasur, path);
    expect(body, path).not.toContain("555 12 34");
    expect(body, path).not.toContain("e2e_hidden_name");
  }
  expect(await text(jasur, `/orders/${orderId}`)).toContain("Raqamim •••");
  expect(await text(jasur, `/api/conversations/${chatId}/messages`)).toContain("Telegramim •••");
  // The list endpoint never hands a participant the admin's marks.
  expect(await text(jasur, "/api/conversations")).not.toContain("flags");
  expect(await text(client.ctx, `/orders/${orderId}`)).toContain(PHONE);
  // What is stored is what was written.
  expect(await prisma.message.count({ where: { conversationId: chatId, body: `Telegramim ${HANDLE}` } })).toBe(1);

  // Texts that are frozen into the agreement or public are refused instead.
  const terms = { price: 300000, deliveryDays: 2, revisions: 1 };
  const refused = await jasur.post(`/api/orders/${orderId}/propose`, { data: { ...terms, notes: "Qoʻngʻiroq qiling 90 123 45 67" } });
  expect(refused.status()).toBe(400);
  expect((await refused.json()).issues[0].path).toBe("notes");

  // Terms, with the new clause, then the payment.
  const proposed = await jasur.post(`/api/orders/${orderId}/propose`, { data: terms });
  expect(proposed.status()).toBe(201);
  const { termsHash } = (await proposed.json()).agreement;
  expect(await text(client.ctx, `/orders/${orderId}`)).toContain("12. Toʻlov faqat Tarmoq orqali");
  expect((await client.ctx.post(`/api/orders/${orderId}/agreement`, { data: { termsHash, accept: true } })).ok()).toBeTruthy();

  await login(page, client.email, "Passw0rd!x");
  await page.goto(`/messages/${chatId}`);
  await settled(page);
  await expect(page.getByTestId("contacts-note")).toContainText("suhbatdoshga koʻrsatilmaydi");
  await expect(page.getByText("Suhbatdosh bu kontaktni koʻrmaydi.").first()).toBeVisible();

  await page.goto(`/checkout/${orderId}`);
  await settled(page);
  await page.getByRole("button", { name: "Toʻldirish: Muvaffaqiyatli" }).click();
  await page.getByRole("button", { name: /toʻlash$/ }).click();
  await expect(page).toHaveURL(/paid=1/);

  // Paid: the creator still reads the marks, everywhere.
  for (const path of [`/api/conversations/${chatId}/messages`, `/messages/${chatId}`, "/messages", "/api/conversations", `/orders/${orderId}`]) {
    const body = await text(jasur, path);
    expect(body, path).not.toContain("555 12 34");
    expect(body, path).not.toContain("e2e_hidden_name");
  }
  // A request written after payment is filtered for the other side too, and not for the writer.
  const asked = await client.ctx.post(`/api/orders/${orderId}/requests`, { data: { type: "EXTEND", extraDays: 1, reason: `Kelishamiz, raqamim ${PHONE}` } });
  expect(asked.status()).toBe(201);
  expect(await text(jasur, `/orders/${orderId}`)).not.toContain("555 12 34");
  expect(await text(client.ctx, `/orders/${orderId}`)).toContain(PHONE);
  await page.goto(`/messages/${chatId}`);
  await settled(page);
  await expect(page.getByTestId("contacts-note")).toBeVisible();
});

test("the admin blocks a client, who is signed out and cannot sign in, then opens the account again", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const me = await prisma.user.findUniqueOrThrow({ where: { email: client.email }, select: { id: true } });
  expect((await client.ctx.get("/api/auth/me")).ok()).toBeTruthy();
  const signIn = () => client.ctx.post("/api/auth/login", { data: { email: client.email, password: "Passw0rd!x" } });

  // Only the admin may.
  const jasur = await apiAs("jasur@demo.test");
  for (const ctx of [client.ctx, jasur]) {
    expect((await ctx.patch(`/api/admin/clients/${me.id}`, { data: { action: "suspend" } })).status()).toBe(403);
  }
  // A creator is not blocked here.
  const admin = await apiAs("admin@demo.test");
  const creator = await prisma.user.findUniqueOrThrow({ where: { email: "jasur@demo.test" }, select: { id: true } });
  expect((await admin.patch(`/api/admin/clients/${creator.id}`, { data: { action: "suspend" } })).status()).toBe(404);

  await login(page, "admin@demo.test", PASSWORD);
  await page.goto(`/admin/clients?q=${encodeURIComponent(client.email)}`);
  await settled(page);
  const card = page.getByTestId("client-card");
  await expect(card).toHaveCount(1);
  page.on("dialog", (d) => void d.accept());
  await card.getByRole("button", { name: "Bloklash" }).click();
  await expect(card.getByTestId("client-status")).toHaveText("bloklangan");

  expect((await client.ctx.get("/api/auth/me")).status()).toBe(401);
  expect((await signIn()).status()).toBe(403);
  expect((await admin.patch(`/api/admin/clients/${me.id}`, { data: { action: "suspend" } })).status()).toBe(409);

  await card.getByRole("button", { name: "Qayta ochish" }).click();
  await expect(card.getByTestId("client-status")).toHaveText("faol");
  // The old session stays ended; signing in works again.
  expect((await client.ctx.get("/api/auth/me")).status()).toBe(401);
  expect((await signIn()).ok()).toBeTruthy();
  expect(await prisma.auditLog.count({ where: { entityId: me.id, action: { in: ["CLIENT_SUSPENDED", "CLIENT_REINSTATED"] } } })).toBe(2);
});
