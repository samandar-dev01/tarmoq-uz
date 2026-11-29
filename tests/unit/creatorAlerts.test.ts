import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as disconnect, POST as connect } from "@/app/api/account/telegram/route";
import { POST as signOutEverywhere } from "@/app/api/account/sessions/revoke/route";
import { POST as resetPassword } from "@/app/api/auth/reset/route";
import { POST as webhook } from "@/app/api/telegram/webhook/route";
import { hashToken, saveToken } from "@/lib/authTokens";
import { ALERT_TEXT, alertCreator, alertMessage, BOT_SAYS, type AlertKind } from "@/lib/creatorAlerts";
import { prisma } from "@/lib/db";
import { clearAllLimits } from "@/lib/rateLimit";
import { signToken } from "@/lib/token";

// Telegram alerts for creators: connecting, the webhook and sending. The real routes and the real library run here.
// Telegram is stood in for (`fetch`), and so are the database and the cookies.

type User = Record<string, any> & { id: string; role: string; tokenVersion: number; telegramChatId: string | null };

const store = vi.hoisted(() => ({
  users: [] as any[],
  tokens: [] as any[],
  orders: [] as any[],
  audit: [] as any[],
  cookies: new Map<string, string>(),
  reads: 0,
}));

vi.mock("@/lib/db", () => {
  const fits = (row: any, where: Record<string, any>) =>
    Object.entries(where).every(([key, want]) => {
      if (want && typeof want === "object" && "in" in want) return want.in.includes(row[key]);
      if (want && typeof want === "object" && "gt" in want) return row[key] > want.gt;
      return row[key] === want;
    });
  const apply = (row: any, data: Record<string, any>) => {
    const { tokenVersion, ...fields } = data;
    Object.assign(row, fields);
    if (tokenVersion) row.tokenVersion += tokenVersion.increment;
  };
  const prisma: any = {
    user: {
      findUnique: async ({ where }: any) => {
        const row = store.users.find((r) => fits(r, where));
        return row ? { ...row } : null;
      },
      update: async ({ where, data }: any) => {
        const row = store.users.find((r) => fits(r, where));
        if (!row) throw new Error("no such row");
        apply(row, data);
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        const rows = store.users.filter((r) => fits(r, where));
        for (const row of rows) apply(row, data);
        return { count: rows.length };
      },
    },
    authToken: {
      deleteMany: async ({ where }: any) => void (store.tokens = store.tokens.filter((t) => !fits(t, where))),
      create: async ({ data }: any) => void store.tokens.push({ usedAt: null, ...data }),
      updateMany: async ({ where, data }: any) => {
        const rows = store.tokens.filter((t) => fits(t, where));
        for (const row of rows) Object.assign(row, data);
        return { count: rows.length };
      },
      findUnique: async ({ where }: any) => store.tokens.find((t) => fits(t, where)) ?? null,
    },
    auditLog: { create: async ({ data }: any) => void store.audit.push(data) },
    order: {
      findUnique: async ({ where }: any) => {
        store.reads += 1;
        const order = store.orders.find((o) => o.id === where.id);
        if (!order) return null;
        const provider = store.users.find((u) => u.id === order.providerId);
        return { providerId: order.providerId, service: { title: order.title }, provider: { telegramChatId: provider.telegramChatId, isActive: provider.isActive } };
      },
    },
    // The two row locks: the signed-in session is still current, or the account is still an active creator.
    $queryRaw: async (sql: TemplateStringsArray, id: string, version?: number) => {
      const text = sql.join("?");
      if (text.includes('"tokenVersion"')) return store.users.some((u) => u.id === id && u.tokenVersion === version) ? [{}] : [];
      if (text.includes(`"role" = 'PROVIDER' AND "isActive"`)) return store.users.some((u) => u.id === id && u.role === "PROVIDER" && u.isActive) ? [{}] : [];
      throw new Error(`unexpected query: ${text}`);
    },
    $transaction: async (work: any) => {
      const before = structuredClone({ users: store.users, tokens: store.tokens });
      try {
        return await work(prisma);
      } catch (e) {
        store.users.forEach((row, i) => Object.assign(row, before.users[i]));
        store.tokens = before.tokens;
        throw e;
      }
    },
  };
  return { prisma };
});
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (store.cookies.has(name) ? { name, value: store.cookies.get(name) } : undefined),
    set: (name: string, value: string) => void store.cookies.set(name, value),
    delete: (name: string) => void store.cookies.delete(name),
  }),
}));
vi.mock("bcryptjs", () => ({ default: { hash: async (plain: string) => `hash:${plain}`, compare: async () => false } }));
vi.mock("@/lib/audit", () => ({ logAudit: async (entry: unknown) => void store.audit.push(entry) }));

const TOKEN = "123456:SECRET-bot-token";
const SECRET = "webhook_secret-0123456789abcdef";
const SITE = "https://tarmoq.test";

let telegram: ReturnType<typeof vi.fn>;
let errors: ReturnType<typeof vi.spyOn>;
/** What Telegram answers: the bot's name to getMe, "ok" to everything else, unless a test says otherwise. */
const telegramWorks = async (url: string) =>
  url.endsWith("/getMe") ? Response.json({ ok: true, result: { username: "tarmoq_test_bot" } }) : Response.json({ ok: true });
const sentMessages = () =>
  telegram.mock.calls.filter(([url]) => String(url).endsWith("/sendMessage")).map(([, init]) => JSON.parse(init.body) as { chat_id: string; text: string; parse_mode?: string });

function account(over: Partial<User> = {}): User {
  const row = {
    id: "creator1", email: "creator@example.com", name: "Secret Creator", phone: "+998901112233", role: "PROVIDER", isActive: true,
    avatarUpdatedAt: null, lastSeenAt: new Date(), tokenVersion: 0, passwordHash: "hash:x", telegramChatId: null, ...over,
  } as User;
  store.users.push(row);
  return row;
}

async function signIn(row: User) {
  store.cookies.set("session", await signToken({ sub: row.id, role: row.role as "PROVIDER", name: row.name, tv: row.tokenVersion }));
}

const post = (route: (req: Request) => Promise<Response>, body: unknown = {}, headers: Record<string, string> = {}, method = "POST") =>
  route(new Request(`${SITE}/api/test`, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));

/** An update as Telegram sends it, with the secret header unless the test overrides it. */
const fromTelegram = (text: string, chat: { id: number; type?: string } = { id: 555 }, secret: string | null = SECRET) =>
  post(webhook, { update_id: 1, message: { message_id: 2, text, chat: { type: "private", ...chat } } }, secret === null ? {} : { "x-telegram-bot-api-secret-token": secret });

/** Presses "connect" as the creator and returns the one-time token from the link. */
async function newLink(user: User): Promise<string> {
  await signIn(user);
  const res = await post(connect);
  expect(res.status).toBe(200);
  const url = new URL((await res.json()).url);
  return url.searchParams.get("start")!;
}

let botNumber = 0;

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "k3Jx9mQ2vLz8Pw4nTr6YbH1sDf0GcAeU5iVoXyNq7Ms=");
  // A different token per test, so the remembered bot name never carries over.
  vi.stubEnv("TELEGRAM_BOT_TOKEN", `${TOKEN}-${++botNumber}`);
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("TELEGRAM_CHAT_ID", "");
  vi.stubEnv("APP_URL", SITE);
  store.users.length = 0;
  store.tokens.length = 0;
  store.orders.length = 0;
  store.audit.length = 0;
  store.cookies.clear();
  store.reads = 0;
  clearAllLimits();
  telegram = vi.fn(telegramWorks);
  vi.stubGlobal("fetch", telegram);
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  errors.mockRestore();
});

describe("connect: the one-time link", () => {
  it("gives a creator a t.me link, stores only a hash, and lasts 15 minutes", async () => {
    const user = account();
    await signIn(user);
    const before = Date.now();
    const res = await post(connect);
    expect(res.status).toBe(200);
    const url = new URL((await res.json()).url);
    expect(url.origin + url.pathname).toBe("https://t.me/tarmoq_test_bot");
    const raw = url.searchParams.get("start")!;
    // Telegram's start parameter: these characters, at most 64.
    expect(raw).toMatch(/^[A-Za-z0-9_-]{40,64}$/);

    expect(store.tokens).toHaveLength(1);
    expect(store.tokens[0]).toMatchObject({ userId: user.id, kind: "telegram", tokenHash: hashToken(raw), usedAt: null });
    expect(JSON.stringify(store.tokens)).not.toContain(raw);
    const life = store.tokens[0].expiresAt.getTime() - before;
    expect(life).toBeGreaterThan(14 * 60_000);
    expect(life).toBeLessThanOrEqual(15 * 60_000 + 5_000);
    expect(user.telegramChatId).toBeNull(); // asking for a link connects nothing
  });

  it("replaces the older link", async () => {
    const user = account();
    const first = await newLink(user);
    const second = await newLink(user);
    expect(store.tokens).toHaveLength(1);
    expect((await (await fromTelegram(`/start ${first}`)).json()).text).toBe(BOT_SAYS.badLink);
    expect((await (await fromTelegram(`/start ${second}`)).json()).text).toBe(BOT_SAYS.connected);
  });

  it("is for signed-in creators only", async () => {
    expect((await post(connect)).status).toBe(401);
    await signIn(account({ id: "client1", role: "CLIENT" }));
    expect((await post(connect)).status).toBe(403);
    expect(store.tokens).toHaveLength(0);
  });

  it("does not exist until both the bot token and the webhook secret are set", async () => {
    await signIn(account());
    for (const missing of ["TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET"]) {
      vi.stubEnv(missing, "  ");
      expect((await post(connect)).status, missing).toBe(404);
      expect((await fromTelegram("/start x")).status, missing).toBe(404);
      vi.stubEnv(missing, "set-again-0123456789");
    }
    expect(telegram).not.toHaveBeenCalled();
  });

  it("answers 503 and saves nothing when Telegram can not be reached, without logging the token", async () => {
    await signIn(account());
    telegram.mockRejectedValue(new TypeError(`fetch failed https://api.telegram.org/bot${TOKEN}/getMe`));
    expect((await post(connect)).status).toBe(503);
    expect(store.tokens).toHaveLength(0);
    expect(errors.mock.calls.flat().join(" ")).not.toContain(TOKEN);
  });

  it("refuses a session that has been ended", async () => {
    const user = account();
    await signIn(user);
    user.tokenVersion += 1; // signed out everywhere on another device
    expect((await post(connect)).status).toBe(401);
    expect(store.tokens).toHaveLength(0);
  });

  it("is refused to another site's page", async () => {
    await signIn(account());
    expect((await post(connect, {}, { origin: "https://evil.example", host: "tarmoq.test" })).status).toBe(403);
  });
});

describe("the webhook", () => {
  it("refuses a call without the right secret header, and changes nothing", async () => {
    const user = account();
    const link = await newLink(user);
    for (const secret of [null, "", "wrong", `${SECRET}x`, SECRET.slice(0, -1), SECRET.toUpperCase()]) {
      expect((await fromTelegram(`/start ${link}`, { id: 555 }, secret)).status, String(secret)).toBe(401);
    }
    expect(user.telegramChatId).toBeNull();
    expect(store.tokens[0].usedAt).toBeNull();
  });

  it("connects the chat that presses Start, and answers in the same response", async () => {
    const user = account();
    const link = await newLink(user);
    telegram.mockClear();
    const res = await fromTelegram(`/start ${link}`, { id: 7_000_000_001 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ method: "sendMessage", chat_id: "7000000001", text: BOT_SAYS.connected });
    expect(user.telegramChatId).toBe("7000000001");
    expect(store.audit.at(-1)).toMatchObject({ action: "TELEGRAM_CONNECTED", actorId: user.id });
    expect(telegram).not.toHaveBeenCalled(); // no second call to Telegram
  });

  it("uses a link up: a second person can not connect with it", async () => {
    const user = account();
    const link = await newLink(user);
    await fromTelegram(`/start ${link}`, { id: 111 });
    expect((await (await fromTelegram(`/start ${link}`, { id: 222 })).json()).text).toBe(BOT_SAYS.badLink);
    expect(user.telegramChatId).toBe("111");
  });

  it("refuses an expired link, an unknown one, and a link of another kind", async () => {
    const user = account();
    const link = await newLink(user);
    store.tokens[0].expiresAt = new Date(Date.now() - 1000);
    expect((await (await fromTelegram(`/start ${link}`)).json()).text).toBe(BOT_SAYS.badLink);
    expect((await (await fromTelegram("/start nothing-like-a-saved-token")).json()).text).toBe(BOT_SAYS.badLink);
    const reset = await saveToken(prisma, user.id, "reset");
    expect((await (await fromTelegram(`/start ${reset}`)).json()).text).toBe(BOT_SAYS.badLink);
    expect(user.telegramChatId).toBeNull();
    expect(store.tokens.find((t) => t.kind === "reset")!.usedAt).toBeNull(); // and it was not used up
  });

  it("connects only an active creator", async () => {
    for (const over of [{ role: "CLIENT" }, { isActive: false }]) {
      store.users.length = 0;
      store.tokens.length = 0;
      const user = account();
      const link = await newLink(user);
      Object.assign(user, over); // changed after the link was made
      expect((await (await fromTelegram(`/start ${link}`)).json()).text).toBe(BOT_SAYS.badLink);
      expect(user.telegramChatId).toBeNull();
    }
  });

  it("ignores groups, other messages and anything that is not a message", async () => {
    const user = account();
    const link = await newLink(user);
    for (const res of [
      await fromTelegram(`/start ${link}`, { id: -100, type: "group" }),
      await fromTelegram(`/start ${link}`, { id: -200, type: "supergroup" }),
      await fromTelegram("salom"),
      await post(webhook, { update_id: 9, my_chat_member: {} }, { "x-telegram-bot-api-secret-token": SECRET }),
      await post(webhook, null, { "x-telegram-bot-api-secret-token": SECRET }),
      await post(webhook, { message: { chat: { id: "555", type: "private" }, text: "/stop" } }, { "x-telegram-bot-api-secret-token": SECRET }),
    ]) {
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({});
    }
    expect(user.telegramChatId).toBeNull();
    expect(store.tokens[0].usedAt).toBeNull();
  });

  it("explains itself to a plain /start", async () => {
    expect((await (await fromTelegram("/start")).json()).text).toBe(BOT_SAYS.howTo);
  });

  it("disconnects on /stop, only the chat that wrote it", async () => {
    const mine = account({ telegramChatId: "555" });
    const second = account({ id: "creator2", telegramChatId: "555" });
    const other = account({ id: "creator3", telegramChatId: "999" });
    expect((await (await fromTelegram("/stop")).json()).text).toBe(BOT_SAYS.stopped);
    expect([mine.telegramChatId, second.telegramChatId, other.telegramChatId]).toEqual([null, null, "999"]);
  });
});

describe("disconnecting", () => {
  it("the button removes the chat and ends an unused link, nothing else", async () => {
    const user = account({ telegramChatId: "555" });
    const link = await newLink(user);
    await saveToken(prisma, user.id, "reset");
    expect((await post(disconnect, {}, {}, "DELETE")).status).toBe(200);
    expect(user.telegramChatId).toBeNull();
    expect(store.tokens.map((t) => t.kind)).toEqual(["reset"]);
    expect((await (await fromTelegram(`/start ${link}`)).json()).text).toBe(BOT_SAYS.badLink);
  });

  it("needs the creator to be signed in", async () => {
    const user = account({ telegramChatId: "555" });
    expect((await post(disconnect, {}, {}, "DELETE")).status).toBe(401);
    expect(user.telegramChatId).toBe("555");
  });

  it("signing out everywhere ends an unused link but keeps the connected chat", async () => {
    const user = account({ telegramChatId: "555" });
    const link = await newLink(user);
    expect((await post(signOutEverywhere)).status).toBe(200);
    expect(user.telegramChatId).toBe("555");
    expect((await (await fromTelegram(`/start ${link}`, { id: 666 })).json()).text).toBe(BOT_SAYS.badLink);
    expect(user.telegramChatId).toBe("555");
  });

  it("a password reset disconnects the chat and ends an unused link", async () => {
    const user = account({ telegramChatId: "555" });
    const link = await newLink(user);
    const reset = await saveToken(prisma, user.id, "reset");
    expect((await post(resetPassword, { token: reset, password: "a-new-password-1" })).status).toBe(200);
    expect(user.telegramChatId).toBeNull();
    expect((await (await fromTelegram(`/start ${link}`)).json()).text).toBe(BOT_SAYS.badLink);
  });
});

describe("sending", () => {
  const order = (over: Record<string, unknown> = {}) => store.orders.push({ id: "ord1", providerId: "creator1", title: "Instagram Reel", ...over });
  const EVENTS: AlertKind[] = ["order_new", "payment", "revision", "dispute", "completed", "cancelled"];

  it("covers exactly the six events", () => {
    expect(Object.keys(ALERT_TEXT)).toEqual(EVENTS);
  });

  it("sends what happened, the package title and the link to the creator's chat, and nothing else", async () => {
    const user = account({ telegramChatId: "555" });
    order();
    for (const kind of EVENTS) await alertCreator("ord1", "client1", kind);
    const sent = sentMessages();
    expect(sent).toHaveLength(6);
    sent.forEach((m, i) => {
      expect(m.chat_id).toBe("555");
      expect(m.parse_mode).toBeUndefined(); // plain text
      expect(m.text.split("\n")).toEqual([ALERT_TEXT[EVENTS[i]!], "Paket: Instagram Reel", `${SITE}/orders/ord1`]);
      for (const secret of [user.name, user.email, user.phone]) expect(m.text).not.toContain(secret);
    });
    expect(new Set(sent.map((m) => m.text)).size).toBe(6);
  });

  it("keeps a package title on its own line and bounded", () => {
    const text = alertMessage("order_new", `Reel\nhttp://evil.example ${"x".repeat(400)}`, "ord1");
    expect(text.split("\n")).toHaveLength(3);
    expect(text.length).toBeLessThan(220);
  });

  it("says nothing about what the creator did, to an unconnected or switched-off creator, or about a missing order", async () => {
    const user = account({ telegramChatId: "555" });
    order();
    await alertCreator("ord1", user.id, "cancelled");
    await alertCreator("nothing", "client1", "cancelled");
    user.isActive = false;
    await alertCreator("ord1", "client1", "cancelled");
    Object.assign(user, { isActive: true, telegramChatId: null });
    await alertCreator("ord1", "client1", "cancelled");
    expect(telegram).not.toHaveBeenCalled();
  });

  it("does not even read the database when alerts are off", async () => {
    account({ telegramChatId: "555" });
    order();
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    await alertCreator("ord1", "client1", "order_new");
    expect(store.reads).toBe(0);
    expect(telegram).not.toHaveBeenCalled();
  });

  it("disconnects a creator who blocked the bot", async () => {
    const user = account({ telegramChatId: "555" });
    order();
    telegram.mockResolvedValue(new Response('{"description":"Forbidden: bot was blocked by the user"}', { status: 403 }));
    await alertCreator("ord1", "client1", "order_new");
    expect(user.telegramChatId).toBeNull();
  });

  it("keeps the connection and never rejects on any other failure", async () => {
    const user = account({ telegramChatId: "555" });
    order();
    for (const failure of [
      () => Promise.resolve(new Response("{}", { status: 500 })),
      () => Promise.resolve(new Response("{}", { status: 429 })),
      () => Promise.resolve(new Response("{}", { status: 401 })),
      () => Promise.reject(new TypeError("fetch failed")),
    ]) {
      telegram.mockImplementation(failure);
      await expect(alertCreator("ord1", "client1", "order_new")).resolves.toBeUndefined();
    }
    expect(user.telegramChatId).toBe("555");
    const read = vi.spyOn(prisma.order, "findUnique").mockRejectedValueOnce(new Error("database is away"));
    await expect(alertCreator("ord1", "client1", "order_new")).resolves.toBeUndefined();
    read.mockRestore();
  });

  it("gives up on a Telegram that does not answer", async () => {
    account({ telegramChatId: "555" });
    order();
    let signal: AbortSignal | undefined;
    telegram.mockImplementation(async (_url: string, init: RequestInit) => {
      signal = init.signal!;
      return Response.json({ ok: true });
    });
    await alertCreator("ord1", "client1", "order_new");
    expect(signal).toBeInstanceOf(AbortSignal); // the request carries a time limit
  });

  it("leaves the admin's alerts as they were: their own chat, with or without the webhook secret", async () => {
    vi.stubEnv("TELEGRAM_CHAT_ID", "42");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    const { sendTelegram } = await import("@/lib/notify");
    expect(await sendTelegram("hello admin")).toBe(true);
    expect(sentMessages()).toEqual([expect.objectContaining({ chat_id: "42", text: "hello admin" })]);
  });
});
