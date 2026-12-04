import { test, expect, request as pwRequest, type APIRequestContext } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { BASE, apiAs, jasurServiceId, login, registerApi, settled } from "./helpers";

/**
 * Chat monitoring: a message with a phone number is marked when it is sent, the admin finds the chat on /admin/chats and
 * reads it on /admin/chats/<id>, every real reading is written to the audit log, and nobody else gets in.
 */
const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

/** A client opens a general chat with Jasur and returns the chat id (the same way the "Xabar yozish" button does). */
async function chatWithJasur(client: APIRequestContext) {
  const profile = await (await client.get("/providers/jasur-karimov")).text();
  const to = /messages%2Fnew%3Fto%3D([a-z0-9]+)|messages\/new\?to=([a-z0-9]+)/.exec(profile);
  const jasurId = (to?.[1] ?? to?.[2])!;
  const opened = await client.get(`/messages/new?to=${jasurId}`);
  return new URL(opened.url()).pathname.split("/").pop()!;
}

const views = (id: string) => prisma.auditLog.count({ where: { action: "CHAT_VIEWED", entity: "Conversation", entityId: id } });

test("a message with a phone number is marked, and the admin finds the chat, reads it and leaves a trace", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  // Letters only: a run of 9 or more digits would itself be marked as a phone or card number.
  const marker = `xq${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  const ordinary = `Salom, ertaga vaqtingiz bormi? ${marker}`;
  const flagged = `Menga +998 90 123 45 67 raqamiga qoʻngʻiroq qiling ${marker}`;

  expect((await client.ctx.post(`/api/conversations/${chatId}/messages`, { data: { body: ordinary } })).status()).toBe(201);
  const sent = await client.ctx.post(`/api/conversations/${chatId}/messages`, { data: { body: flagged } });
  expect(sent.status()).toBe(201);
  // The sender is told nothing: no flags in the answer, and none when the chat is read back.
  expect(JSON.stringify(await sent.json())).not.toContain("flags");
  expect(await (await client.ctx.get(`/api/conversations/${chatId}/messages`)).text()).not.toContain("flags");

  // What was stored: the ordinary message has none, the other one is marked as a phone number.
  const stored = await prisma.message.findMany({ where: { conversationId: chatId }, orderBy: { createdAt: "asc" }, select: { body: true, flags: true } });
  expect(stored.find((m) => m.body === ordinary)?.flags).toEqual([]);
  expect(stored.find((m) => m.body === flagged)?.flags).toContain("phone");

  await login(page, "admin@demo.test");
  const before = await views(chatId);

  // The list: this chat is there with its tag, and listing it writes no audit row.
  await page.goto("/admin/chats");
  await settled(page);
  const card = page.getByTestId("chat-card").filter({ has: page.locator(`a[href^="/admin/chats/${chatId}"]`) });
  await expect(card).toBeVisible();
  await expect(card.getByText("telefon raqami")).toBeVisible();
  await expect(card.getByText("1 ta belgilangan xabar")).toBeVisible();
  await expect(card.getByText("Buyurtmasiz suhbat")).toBeVisible();
  expect(await views(chatId)).toBe(before);

  // The chat: both messages in order, only the phone number one is highlighted, and the reading is logged once.
  await card.getByTestId("chat-unseen").click(); // never opened, so the button says how many are new
  await expect(page).toHaveURL(new RegExp(`/admin/chats/${chatId}#yangi$`));
  const messages = page.getByTestId("chat-message");
  await expect(messages).toHaveCount(2);
  await expect(messages.nth(0)).toContainText(ordinary);
  await expect(messages.nth(0)).not.toHaveAttribute("data-marked", "true");
  await expect(messages.nth(1)).toContainText(flagged);
  await expect(messages.nth(1)).toHaveAttribute("data-marked", "true");
  await expect(messages.nth(1).getByText("telefon raqami")).toBeVisible();
  await expect(page.getByText("faol").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Ijodkorlar sahifasida" })).toHaveAttribute("href", "/admin/providers");
  expect(await views(chatId)).toBe(before + 1);

  // Reading is not a participant's reading: the creator's unread message is still unread.
  const unread = await prisma.message.findFirst({ where: { conversationId: chatId, body: flagged }, select: { readAt: true } });
  expect(unread?.readAt).toBeNull();

  // The side menu has the tab, and it stays lit on the chat's page.
  await expect(page.getByRole("link", { name: "Suhbatlar" }).first()).toHaveAttribute("aria-current", "page");

  // "Hammasi" lists the chat too.
  await page.goto("/admin/chats?all=1");
  await settled(page);
  await expect(page.getByTestId("chat-card").filter({ has: page.locator(`a[href^="/admin/chats/${chatId}"]`) })).toBeVisible();
});

test("the admin reads the text of a custom offer inside the chat", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  const jasur = await apiAs("jasur@demo.test");
  const description = "Ikki kunlik suratga olish va tayyor vertikal reel, subtitrlar bilan.";
  const sent = await jasur.post(`/api/conversations/${chatId}/offers`, {
    data: { serviceId: await jasurServiceId(client.ctx), description, price: 750_000, deliveryDays: 4, revisions: 2 },
  });
  expect(sent.status()).toBe(201);

  await login(page, "admin@demo.test");
  await page.goto(`/admin/chats/${chatId}`);
  await settled(page);
  const offer = page.getByTestId("chat-offer");
  await expect(offer).toHaveCount(1);
  await expect(offer).toContainText(description);
  await expect(offer).toContainText("4 kunda topshiriladi");
  await expect(offer).toContainText("Javob kutilmoqda");
  await expect(page.getByRole("link", { name: "Hamma suhbatlar" })).toHaveAttribute("href", "/admin/chats?all=1");
});

test("chats older than the first hundred are on the next page", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const [me, creator] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: client.email }, select: { id: true } }),
    prisma.user.findUniqueOrThrow({ where: { email: "jasur@demo.test" }, select: { id: true } }),
  ]);
  // 101 chats dated far in the past, so they are the oldest there are and the very last one is past the first page.
  const ids = Array.from({ length: 101 }, (_, i) => `e2epage${Date.now()}n${String(i).padStart(3, "0")}`);
  await prisma.conversation.createMany({ data: ids.map((id) => ({ id, userAId: me.id, userBId: creator.id })) });
  await prisma.message.createMany({
    data: ids.map((conversationId, i) => ({ conversationId, senderId: me.id, body: "Salom", createdAt: new Date(Date.UTC(2001, 0, 1, 0, 101 - i)) })),
  });

  try {
    const total = (await prisma.message.groupBy({ by: ["conversationId"] })).length;
    const pages = Math.ceil(total / 100);
    const oldest = page.locator(`a[href^="/admin/chats/${ids[100]}"]`);

    await login(page, "admin@demo.test");
    await page.goto("/admin/chats?all=1");
    await settled(page);
    await expect(page.getByTestId("chat-card")).toHaveCount(100);
    await expect(oldest).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Oldingi sahifa" })).toHaveCount(0);

    // Page by page to the end: the oldest chat is on the last one, and there is nothing after it.
    for (let n = 2; n <= pages; n++) {
      await page.getByRole("link", { name: "Keyingi sahifa" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/chats\\?all=1&page=${n}$`));
      await expect(page.getByText(`${n}-sahifa`)).toBeVisible();
    }
    await expect(oldest).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Keyingi sahifa" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Oldingi sahifa" })).toBeVisible();

    // A page past the end says so, and a page that is not a number is the first one.
    await page.goto(`/admin/chats?all=1&page=${pages + 5}`);
    await expect(page.getByText("Bu sahifada suhbat yoʻq")).toBeVisible();
    await page.goto("/admin/chats?all=1&page=abc");
    await expect(page.getByTestId("chat-card")).toHaveCount(100);
  } finally {
    await prisma.conversation.deleteMany({ where: { id: { in: ids } } });
  }
});

/**
 * What the browser's router sends: an RSC request, which is a click on a link, or (with the prefetch header added) the same
 * page loaded ahead of a click. Next first answers it with a redirect that adds an `_rsc` word to the address.
 */
async function rscGet(ctx: APIRequestContext, path: string, extra: Record<string, string> = {}) {
  const headers = { rsc: "1", ...extra };
  let res = await ctx.get(path, { headers, maxRedirects: 0 });
  if (res.status() === 307) res = await ctx.get(res.headers()["location"]!, { headers, maxRedirects: 0 });
  return res;
}

test("a prefetch of the chat page reads nothing and leaves no trace, a click and a page load each leave one", async () => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  expect((await client.ctx.post(`/api/conversations/${chatId}/messages`, { data: { body: "Karta raqamim 8600 1234 5678 9012" } })).status()).toBe(201);

  const admin = await apiAs("admin@demo.test");
  const path = `/admin/chats/${chatId}`;
  const before = await views(chatId);

  const prefetch = await rscGet(admin, path, { "next-router-prefetch": "1" });
  expect(prefetch.status()).toBe(200);
  expect(await prefetch.text()).not.toContain("8600");
  expect(await views(chatId)).toBe(before);

  const click = await rscGet(admin, path);
  expect(click.status()).toBe(200);
  expect(await click.text()).toContain("8600 1234 5678 9012");
  expect(await views(chatId)).toBe(before + 1);

  const load = await admin.get(path);
  expect(load.status()).toBe(200);
  expect(await load.text()).toContain("8600 1234 5678 9012");
  expect(await views(chatId)).toBe(before + 2);

  // A chat that does not exist is a 404 and leaves no trace.
  expect((await admin.get("/admin/chats/does-not-exist")).status()).toBe(404);
  expect(await views("does-not-exist")).toBe(0);
});

test("only the admin gets in: a client, a creator and a visitor are all sent away from both pages", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  const before = await views(chatId);

  // Without a browser session: a visitor goes to the sign-in page, a client and a creator to /forbidden.
  const visitor = await pwRequest.newContext({ baseURL: BASE });
  for (const path of ["/admin/chats", `/admin/chats/${chatId}`]) {
    const res = await visitor.get(path);
    expect(new URL(res.url()).pathname).toBe("/login");
  }
  for (const ctx of [client.ctx, await apiAs("jasur@demo.test")]) {
    for (const path of ["/admin/chats", `/admin/chats/${chatId}`]) {
      const res = await ctx.get(path);
      expect(new URL(res.url()).pathname, path).toBe("/forbidden");
    }
  }

  // The same in a browser, signed in as a client.
  await login(page, client.email, "Passw0rd!x");
  await page.goto("/admin/chats");
  await expect(page).toHaveURL(/\/forbidden/);
  expect(await views(chatId)).toBe(before);
});
