import { test, expect, request as pwRequest, type APIRequestContext } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { BASE, apiAs, goodBrief, jasurServiceId, login, registerApi, settled } from "./helpers";

/**
 * What the owner controls around chats: the admin sees what is new, contacts can not be put in a name or a portfolio
 * link, suspending a creator closes their chats, and every text a person types into a chat is checked.
 */
const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});

const idOf = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } })).id;

async function chatWithJasur(client: APIRequestContext) {
  const opened = await client.get(`/messages/new?to=${await idOf("jasur@demo.test")}`);
  return new URL(opened.url()).pathname.split("/").pop()!;
}

const say = async (who: APIRequestContext, chatId: string, body: string) => who.post(`/api/conversations/${chatId}/messages`, { data: { body } });

test("the admin sees how many messages are new, and where they start", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  // Enough old messages that the new ones are far down the page.
  const me = await idOf(client.email);
  await prisma.message.createMany({
    data: Array.from({ length: 20 }, (_, i) => ({ conversationId: chatId, senderId: me, body: `Eski xabar ${i + 1}`, createdAt: new Date(Date.now() - (60 - i) * 1000) })),
  });

  await login(page, "admin@demo.test");
  const card = page.getByTestId("chat-card").filter({ has: page.locator(`a[href^="/admin/chats/${chatId}"]`) });

  // Never opened: all twenty are new.
  await page.goto("/admin/chats?all=1");
  await settled(page);
  await expect(card.getByTestId("chat-unseen")).toHaveText("20 ta yangi xabar");
  await expect(page.getByRole("link", { name: /^Hammasi · \d+ yangi$/ })).toBeVisible();
  const menu = page.locator('nav a[href="/admin/chats"]').first();
  await expect(menu).toHaveAttribute("data-count", /.+/);

  await card.getByTestId("chat-unseen").click();
  await expect(page.getByTestId("new-from")).toContainText("Yangi xabarlar: 20 ta");

  // Read: no button on the list, no line in the chat.
  await page.getByRole("link", { name: "Hamma suhbatlar" }).click();
  await expect(card.getByRole("link", { name: "Oʻqish" })).toBeVisible();
  await expect(card.getByTestId("chat-unseen")).toHaveCount(0);
  await card.getByRole("link", { name: "Oʻqish" }).click();
  await expect(page.getByTestId("chat-message")).toHaveCount(20);
  await expect(page.getByTestId("new-from")).toHaveCount(0);

  // Two more arrive: the count is two, the line sits right before them and the page opens there.
  expect((await say(client.ctx, chatId, "Birinchi yangi xabar")).status()).toBe(201);
  expect((await say(client.ctx, chatId, "Ikkinchi yangi xabar")).status()).toBe(201);
  await page.goto("/admin/chats?all=1");
  await settled(page);
  await expect(card.getByTestId("chat-unseen")).toHaveText("2 ta yangi xabar");
  await card.getByTestId("chat-unseen").click();
  const line = page.getByTestId("new-from");
  await expect(line).toContainText("Yangi xabarlar: 2 ta");
  await expect(line).toBeInViewport();
  await expect(page.locator('[data-testid="new-from"] + div')).toContainText("Birinchi yangi xabar");
  await expect(page.locator('[data-testid="chat-message"]').first()).not.toBeInViewport();

  // Going back with the browser must not bring the old button back.
  await page.goBack();
  await expect(card.getByRole("link", { name: "Oʻqish" })).toBeVisible();
});

test("a second admin has their own count", async () => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  await say(client.ctx, chatId, "Salom");

  const first = await apiAs("admin@demo.test");
  const original = await prisma.user.findUniqueOrThrow({ where: { email: "admin@demo.test" } });
  const other = await prisma.user.create({ data: { name: "Ikkinchi admin", email: `admin-${Date.now()}@example.test`, role: "ADMIN", passwordHash: original.passwordHash } });
  try {
    const second = await pwRequest.newContext({ baseURL: BASE });
    expect((await second.post("/api/auth/login", { data: { email: other.email, password: "Demo12345!" } })).status()).toBe(200);
    const count = async (who: APIRequestContext) => (await (await who.get("/api/notifications/count")).json()).messages as number;

    const before = await count(second);
    expect((await first.get(`/admin/chats/${chatId}`)).status()).toBe(200);
    // The first admin reading it changes nothing for the second.
    expect(await count(second)).toBe(before);
  } finally {
    await prisma.auditLog.deleteMany({ where: { actorId: other.id } });
    await prisma.user.delete({ where: { id: other.id } });
  }
});

test("a contact can not be put in a name or a portfolio link", async () => {
  const jasur = await apiAs("jasur@demo.test");
  const renamed = await jasur.patch("/api/account", { data: { name: "Jasur +998 90 123 45 67", phone: "+998 90 000 00 00" } });
  expect(renamed.status()).toBe(400);
  const linked = await jasur.put("/api/profile", { data: { step: 4, data: { items: [{ title: "Mening ishim", videoUrl: "https://t.me/jasur_direct" }] } } });
  expect(linked.status()).toBe(400);
  const visitor = await pwRequest.newContext({ baseURL: BASE });
  const signUp = await visitor.post("/api/auth/register", {
    data: { name: "Ali @ali_video", email: `e2e-${Date.now()}@example.test`, phone: "+998 90 123 45 67", password: "Passw0rd!x", role: "CLIENT" },
  });
  expect(signUp.status()).toBe(400);

  // A link saved before this rule stays on the page for now (the owner's choice): its creator has to replace it.
  const profile = await prisma.providerProfile.findFirstOrThrow({ where: { user: { email: "jasur@demo.test" } } });
  const old = await prisma.portfolioItem.create({ data: { profileId: profile.id, title: "Eski ish", videoUrl: "https://t.me/jasur_old_link", sortOrder: 0 } });
  try {
    expect(await (await visitor.get("/providers/jasur-karimov")).text()).toContain('href="https://t.me/jasur_old_link"');
  } finally {
    await prisma.portfolioItem.delete({ where: { id: old.id } });
  }
});

test("what is typed into an order request, an offer and a cancel reason is marked", async () => {
  const client = await registerApi("CLIENT");
  const placed = await client.ctx.post("/api/orders", { data: { serviceId: await jasurServiceId(client.ctx), brief: `${goodBrief} Tel: +998 90 123 45 67, naqd toʻlayman.` } });
  expect(placed.status()).toBe(201);
  const orderId = (await placed.json()).order.id as string;
  expect((await client.ctx.post(`/api/orders/${orderId}/cancel`, { data: { reason: "Telegramda yozing @jasur_direct" } })).status()).toBe(200);
  const lines = await prisma.message.findMany({ where: { conversation: { orderId } }, orderBy: { createdAt: "asc" }, select: { flags: true } });
  expect(lines[0]!.flags).toEqual(["phone", "payment_words"]);
  expect(lines[1]!.flags).toEqual(["handle", "messenger"]);

  const chatId = await chatWithJasur(client.ctx);
  const jasur = await apiAs("jasur@demo.test");
  const offered = await jasur.post(`/api/conversations/${chatId}/offers`, {
    data: { serviceId: await jasurServiceId(client.ctx), description: "Naqd toʻlasangiz arzonroq qilib beraman.", price: 500_000, deliveryDays: 3, revisions: 1 },
  });
  expect(offered.status()).toBe(201);
  const line = await prisma.message.findFirstOrThrow({ where: { conversationId: chatId }, select: { flags: true } });
  expect(line.flags).toEqual(["payment_words"]);
});

test("suspending a creator closes their chats for both, and reinstating opens them", async ({ page }) => {
  const client = await registerApi("CLIENT");
  const chatId = await chatWithJasur(client.ctx);
  expect((await say(client.ctx, chatId, "Salom")).status()).toBe(201);
  const profile = await prisma.providerProfile.findFirstOrThrow({ where: { user: { email: "jasur@demo.test" } } });
  const admin = await apiAs("admin@demo.test");
  const set = async (action: "suspend" | "reinstate") => expect((await admin.patch(`/api/admin/providers/${profile.id}`, { data: { action } })).status()).toBe(200);

  // The client has the chat open when the creator is suspended: the writing box goes away by itself.
  await login(page, client.email, "Passw0rd!x");
  await page.goto(`/messages/${chatId}`);
  await settled(page);
  await expect(page.getByRole("button", { name: "Yuborish" })).toBeVisible();
  try {
    await set("suspend");
    await expect(page.getByTestId("chat-closed")).toContainText("Bu suhbat endi faol emas");
    await expect(page.getByRole("button", { name: "Yuborish" })).toHaveCount(0);
    await expect(page.getByText("Salom")).toBeVisible(); // what was written can still be read

    await page.goto("/messages");
    await expect(page.getByText("Faol emas")).toBeVisible();

    const jasur = await apiAs("jasur@demo.test");
    for (const who of [jasur, client.ctx]) {
      const refused = await say(who, chatId, "Yana bir xabar");
      expect(refused.status()).toBe(409);
    }
    const theirs = await (await jasur.get(`/messages/${chatId}`)).text();
    expect(theirs).toContain("chat-closed");
  } finally {
    await set("reinstate");
  }
  await page.goto(`/messages/${chatId}`);
  await expect(page.getByRole("button", { name: "Yuborish" })).toBeVisible();
  expect((await say(client.ctx, chatId, "Yana salom")).status()).toBe(201);
});

test("a creator can send a portfolio link to themselves; the admin is warned before approving it", async ({ page, browser }) => {
  const me = await registerApi("PROVIDER");
  const category = await prisma.category.findFirstOrThrow();
  const link = "https://t.me/yangi_mobilograf";
  const saved = await me.ctx.put("/api/profile", {
    data: {
      step: 4,
      draft: true,
      data: {
        headline: "Toʻy va tadbirlar uchun video", bio: "", categoryId: category.id, city: "Toshkent", district: "", equipment: "", languages: ["Oʻzbek"],
        services: [{ title: "Reel", description: "Bitta vertikal video, montaj bilan.", price: 200_000, deliveryDays: 3, revisions: 1, subcategory: null, questions: [], faq: [] }],
        items: [{ title: "Mening ishim", videoUrl: link, imageUrl: "" }],
      },
    },
  });
  expect(saved.status()).toBe(200);
  const profile = () => prisma.providerProfile.findFirstOrThrow({ where: { user: { email: me.email } } });

  // The creator, in the form: nothing stops them.
  await page.goto("/login?role=provider"); // not login(): it only knows which door the demo accounts use
  await settled(page);
  await page.getByLabel("Email").fill(me.email);
  await page.getByLabel("Parol").fill("Passw0rd!x");
  await page.getByRole("button", { name: "Kirish" }).click();
  await expect(page).not.toHaveURL(/login/);
  await page.goto("/dashboard/provider/profile/wizard");
  await settled(page);
  await page.getByRole("button", { name: /Tekshirish$/ }).click();
  await page.getByRole("button", { name: "Tekshiruvga yuborish" }).click();
  await expect.poll(async () => (await profile()).status).toBe("PENDING_REVIEW");
  const { id } = await profile();

  // The admin, without having seen the warning (an old page): refused.
  const admin = await apiAs("admin@demo.test");
  const act = (data: object) => admin.patch(`/api/admin/providers/${id}`, { data });
  expect((await act({ action: "approve" })).status()).toBe(422);

  // On the page: the link is written on the card, and approving asks first. "No" changes nothing.
  const office = await (await browser.newContext({ baseURL: BASE })).newPage();
  await login(office, "admin@demo.test");
  await office.goto("/admin/providers");
  await settled(office);
  const card = office.getByTestId("provider-card").filter({ hasText: me.email });
  await expect(card.getByTestId("contact-links")).toContainText(link);
  let asked = "";
  office.once("dialog", (dialog) => { asked = dialog.message(); void dialog.dismiss(); });
  await card.getByRole("button", { name: "Tasdiqlash" }).click();
  expect(asked).toContain(link);
  expect((await profile()).status).toBe("PENDING_REVIEW");
  office.once("dialog", (dialog) => void dialog.accept());
  await card.getByRole("button", { name: "Tasdiqlash" }).click();
  await expect.poll(async () => (await profile()).status).toBe("APPROVED");

  // Now public: the approved link may stay, a new one of the kind may not be added.
  const kept = { title: "Mening ishim", videoUrl: link };
  const save = (items: object[]) => me.ctx.put("/api/profile", { data: { step: 4, data: { items } } });
  expect((await save([kept, { title: "Yangi ish", videoUrl: "https://youtu.be/dQw4w9WgXcQ" }])).status()).toBe(200);
  const added = await save([kept, { title: "Yangi ish", videoUrl: "https://linktr.ee/yangi" }]);
  expect(added.status()).toBe(400);
  expect(((await added.json()) as { issues: { path: string }[] }).issues.map((i) => i.path)).toEqual(["items.1.videoUrl"]);

  // Out of the public lists again, so no other test sees this creator.
  expect((await act({ action: "suspend" })).status()).toBe(200);
});
