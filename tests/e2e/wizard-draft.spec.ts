import { expect, test } from "@playwright/test";
import { jasurServiceId, registerApi, settled } from "./helpers";

// The creator's profile wizard: the five steps can be opened in any order, a draft can be saved with gaps, and the gaps are
// listed when the profile is sent. Every scenario makes its own creator; nothing is shared.

const HEADLINE = "Kafe va tadbirlar uchun mobilograf";

test("a new creator moves freely through the five steps, saves a draft, and is told what is missing when sending", async ({ browser }) => {
  const { ctx } = await registerApi("PROVIDER");
  const context = await browser.newContext({ storageState: await ctx.storageState() });
  const page = await context.newPage();
  await page.goto("/dashboard/provider/profile/wizard");
  await settled(page);

  // Every step can be opened from the start, before anything is filled in.
  const tabs = page.locator("ol button");
  await expect(tabs).toHaveCount(5);
  for (let i = 0; i < 5; i++) await expect(tabs.nth(i)).toBeEnabled();
  const draft = page.getByRole("button", { name: "Qoralama sifatida saqlash" });
  await expect(draft).toBeVisible();
  await expect(page.getByRole("button", { name: "Keyingisi" })).toBeVisible();

  await tabs.nth(2).click();
  await expect(page.getByRole("heading", { level: 3, name: "1-paket" })).toBeVisible();
  await tabs.nth(4).click();
  await expect(page.getByRole("heading", { level: 2, name: "Profilni tekshiring" })).toBeVisible();

  // A draft needs the direction (the one thing the database cannot leave empty), and says so in plain words on any step.
  await draft.click();
  const alert = page.getByRole("alert").filter({ hasText: /\S/ }); // Next's route announcer is an empty alert too
  await expect(alert).toContainText("Qoralamani saqlash uchun avval 1-qadamda yoʻnalishni tanlang.");

  // Step 1: a headline and a direction, then the draft button.
  await tabs.nth(0).click();
  await page.getByLabel("Sarlavha").fill(HEADLINE);
  await page.getByLabel("Yoʻnalish", { exact: true }).selectOption({ index: 1 });
  await draft.click();
  await expect(page.getByText("Qoralama saqlandi.")).toBeVisible();

  // Step 3: half a package, then "Keyingisi": it moves on at once and keeps what was typed.
  await tabs.nth(2).click();
  await page.getByLabel("Nomi").fill("Reels bir kunda");
  await page.getByRole("button", { name: "Keyingisi" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "1-ish" })).toBeVisible();
  await page.reload();
  await settled(page);
  await tabs.nth(0).click();
  await expect(page.getByLabel("Sarlavha")).toHaveValue(HEADLINE);
  await tabs.nth(2).click();
  await expect(page.getByLabel("Nomi")).toHaveValue("Reels bir kunda");

  // Sending with gaps lists them, each with its step.
  await tabs.nth(4).click();
  await page.getByRole("button", { name: "Tekshiruvga yuborish" }).click();
  await expect(alert).toContainText("Kamida bitta tilni tanlang (2-qadam)");
  await expect(alert).toContainText("(3-qadam)");
  await expect(alert).toContainText("Portfolioga kamida bitta ish qoʻshing (4-qadam)");

  // Fill the gaps in a different order than the steps, then send.
  await tabs.nth(3).click();
  await page.getByLabel("Nomi").fill("Kafe uchun reel");
  await page.getByLabel("Video havola").fill("https://example.com/reel");
  await tabs.nth(1).click();
  await page.locator("fieldset label", { hasText: "Rus" }).locator("input").check();
  await tabs.nth(2).click();
  await page.getByLabel("Nimalar kiradi?").fill("Bir kunlik syomka va bitta vertikal reelning montaji.");
  await page.getByLabel("Narx (soʻm)").fill("250000");
  await tabs.nth(4).click();
  await page.getByRole("button", { name: "Tekshiruvga yuborish" }).click();
  await expect(page.getByText("Tekshiruvga yuborildi.")).toBeVisible();

  // A profile that is sent is edited step by step, with the full rules: no draft button any more.
  await tabs.nth(0).click();
  await expect(page.getByRole("button", { name: "Qoralama sifatida saqlash" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Saqlash va davom etish" })).toBeVisible();
  await context.close();
});

test("the draft save of the API: only the direction is needed, a bad link is refused, nobody else's package is touched", async () => {
  const { ctx } = await registerApi("PROVIDER");
  const wizard = await (await ctx.get("/dashboard/provider/profile/wizard")).text();
  const categoryId = /<option value="([a-z0-9]{10,})"/.exec(wizard)?.[1];
  expect(categoryId).toBeTruthy();
  const rest = { bio: "", city: "Andijon", languages: [], services: [], items: [] };
  const save = (data: object, step = 1) => ctx.put("/api/profile", { data: { step, draft: true, data: { headline: "", categoryId, ...rest, ...data } } });

  // Without a direction there is no profile to keep a draft in.
  expect((await save({ categoryId: "" })).status()).toBe(400);

  // With only the direction, everything else empty, the draft is kept; an empty package row is not.
  const first = await save({ services: [{ title: "", description: "" }], items: [{ title: "", videoUrl: "", imageUrl: "" }] });
  expect(first.status()).toBe(200);
  expect((await first.json()).serviceIds).toEqual([null]);

  // A link that is not https is refused even in a draft, and the answer says which field.
  const bad = await save({ items: [{ title: "x", videoUrl: "javascript:alert(1)", imageUrl: "" }] }, 4);
  expect(bad.status()).toBe(400);
  expect((await bad.json()).issues).toEqual([{ path: "items.0.videoUrl", message: "Havola https:// bilan boshlanishi kerak" }]);

  // Someone else's package cannot be taken over by sending its id.
  const stranger = await jasurServiceId((await registerApi("CLIENT")).ctx); // a creator cannot open another creator's page
  const taken = await save({ services: [{ id: stranger, title: "Mening paketim", description: "Boshqa birovniki", price: 100000 }] }, 3);
  expect(taken.status()).toBe(400);
  expect((await taken.json()).error).toBe("Paketlardan biri sizning profilingizga tegishli emas.");

  // A package saved twice with its id stays one package.
  const one = await save({ services: [{ title: "Reels", description: "qisqa", price: 150000 }] }, 3);
  const id = (await one.json()).serviceIds[0] as string;
  const two = await save({ services: [{ id, title: "Reels", description: "qisqa matn", price: 160000 }] }, 3);
  expect((await two.json()).profile.services).toHaveLength(1);

  // Sending lists every gap, each with its step: a half-written draft does not pass.
  await save({ headline: "Kalta", services: [{ id, title: "Reels", description: "qisqa", price: 150000 }], items: [{ title: "Ish", videoUrl: "", imageUrl: "" }] }, 5);
  const early = await ctx.put("/api/profile", { data: { step: 5 } });
  expect(early.status()).toBe(422);
  expect((await early.json()).details.problems).toEqual([
    "Sarlavhani kamida 10 ta belgi bilan yozing (1-qadam).",
    "Kamida bitta tilni tanlang (2-qadam).",
    "Har bir paketda nomi, nimalar kirishi (kamida 10 ta belgi), narxi (kamida 20 000 soʻm) va muddati boʻlsin (3-qadam).",
    "Portfolioning har bir ishida nomi va video yoki rasm havolasi boʻlsin (4-qadam).",
  ]);

  // A draft may hold a contact, but it cannot be sent with one: the profile is public.
  const complete = {
    headline: HEADLINE, languages: ["Rus"],
    services: [{ id, title: "Reels", description: "Bir kunlik syomka va montaj.", price: 150000, deliveryDays: 3, revisions: 1 }],
    items: [{ title: "Ish", videoUrl: "https://example.com/reel", imageUrl: "" }],
  };
  expect((await save({ ...complete, equipment: "Sony, tel 90 123 45 67" }, 5)).status()).toBe(200);
  const withContact = await ctx.put("/api/profile", { data: { step: 5 } });
  expect(withContact.status()).toBe(422);
  expect((await withContact.json()).details.problems).toEqual(["Telefon, karta, Telegram nomi yoki emailni oʻchiring (2-qadam)."]);

  // Complete, it goes through; after that a draft save is refused (a sent profile is edited step by step).
  const full = await save({
    headline: HEADLINE, languages: ["Rus"],
    services: [{ id, title: "Reels", description: "Bir kunlik syomka va montaj.", price: 150000, deliveryDays: 3, revisions: 1 }],
    items: [{ title: "Ish", videoUrl: "https://example.com/reel", imageUrl: "" }],
  }, 5);
  expect(full.status()).toBe(200);
  expect((await ctx.put("/api/profile", { data: { step: 5 } })).status()).toBe(200);
  expect((await save({}, 1)).status()).toBe(409);
});
