import { readFileSync } from "node:fs";
import { expect, request as pwRequest, test, type APIRequestContext, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { apiAs, BASE, registerApi, settled } from "./helpers";

// A creator's portfolio is one uploaded video (a photographer: video or photo). Links from before still show, until replaced.

const webm = readFileSync("tests/e2e/fixtures/reel.webm");
const jpg = readFileSync("tests/e2e/fixtures/photo.jpg");
const asVideo = { name: "reel.webm", mimeType: "video/webm", buffer: webm };
const prisma = new PrismaClient();
test.afterAll(() => prisma.$disconnect());

/** A new creator with steps 1 to 3 done, so the wizard opens at the portfolio. */
async function creator(category: "mobile-videography" | "photography") {
  const made = await registerApi("PROVIDER");
  const { id: categoryId } = await prisma.category.findUniqueOrThrow({ where: { slug: category } });
  const steps = [
    { step: 1, data: { headline: "Reels va tadbirlar uchun ijodkor", bio: "", categoryId } },
    { step: 2, data: { city: "Toshkent", languages: ["Oʻzbek"] } },
    {
      step: 3,
      data: { services: [{ title: "Bitta reel", description: "Ikki soatgacha suratga olish va montaj.", price: 250000, deliveryDays: 3, revisions: 1, subcategory: "" }] },
    },
  ];
  for (const body of steps) expect((await made.ctx.put("/api/profile", { data: body })).status()).toBe(200);
  const profile = await prisma.providerProfile.findFirstOrThrow({ where: { user: { email: made.email } } });
  return { ...made, profile };
}

async function signIn(page: Page, email: string) {
  await page.goto("/login?role=provider");
  await settled(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parol").fill("Passw0rd!x");
  await page.getByRole("button", { name: "Kirish" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

const upload = (ctx: APIRequestContext, file: { name: string; mimeType: string; buffer: Buffer }) => ctx.post("/api/profile/portfolio", { multipart: { file } });
const itemOf = (profileId: string) => prisma.portfolioItem.findFirstOrThrow({ where: { profileId, fileKey: { not: null } } });

test("a creator uploads a video, sends the profile, and clients watch it after approval", async ({ page, browser }) => {
  const { ctx, email, profile } = await creator("mobile-videography");
  await signIn(page, email);
  await page.goto("/dashboard/provider/profile/wizard");
  await settled(page);

  await page.getByLabel("Video yuklash").setInputFiles("tests/e2e/fixtures/reel.webm");
  await expect(page.getByText("Fayl yuklandi.")).toBeVisible();
  const video = page.locator("video");
  await expect(video).toHaveAttribute("poster", /\/api\/portfolio\/.+\?poster=1$/); // the browser took a cover picture
  await page.getByRole("button", { name: "Keyingisi" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Profilni tekshiring" })).toBeVisible();
  await page.getByRole("button", { name: "Tekshiruvga yuborish" }).click();
  await expect(page.getByText("Tekshiruvga yuborildi.")).toBeVisible();

  const item = await itemOf(profile.id);
  const url = `/api/portfolio/${item.id}`;
  const anyone = await pwRequest.newContext({ baseURL: BASE });
  // Not approved yet: only the creator and the admin.
  expect((await anyone.get(url)).status()).toBe(404);
  expect((await ctx.get(url)).status()).toBe(200);
  const admin = await apiAs("admin@demo.test");
  const part = await admin.get(url, { headers: { Range: "bytes=0-99" } });
  expect(part.status()).toBe(206);
  expect(part.headers()["content-type"]).toBe("video/webm");

  expect((await admin.patch(`/api/admin/providers/${profile.id}`, { data: { action: "approve" } })).status()).toBe(200);
  expect((await anyone.get(url)).status()).toBe(200);
  const poster = await anyone.get(`${url}?poster=1`);
  expect(poster.headers()["content-type"]).toBe("image/jpeg");
  // Another creator may not look.
  expect((await (await apiAs("jasur@demo.test")).get(url)).status()).toBe(404);

  // A signed-out visitor plays it on the creator's page.
  const visitor = await browser.newPage();
  await visitor.goto(`/providers/${profile.slug}`);
  await settled(visitor);
  const player = visitor.locator("video");
  await expect(player).toBeVisible();
  await player.evaluate((v) => {
    (v as HTMLVideoElement).muted = true;
    return (v as HTMLVideoElement).play();
  });
  await expect.poll(() => player.evaluate((v) => (v as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
  await visitor.close();

  // A new file takes the old one's place.
  expect((await upload(ctx, asVideo)).status()).toBe(201);
  expect(await prisma.portfolioItem.count({ where: { profileId: profile.id } })).toBe(1);
  expect((await anyone.get(url)).status()).toBe(404);
});

test("only a creator's real video is taken; a photographer may give a photo", async ({ page }) => {
  const video = await creator("mobile-videography");
  const photo = { name: "photo.jpg", mimeType: "image/jpeg", buffer: jpg };
  expect((await upload(video.ctx, photo)).status()).toBe(400);
  expect((await upload(video.ctx, { name: "reel.mp4", mimeType: "video/mp4", buffer: Buffer.from("not a video") })).status()).toBe(400);
  expect((await upload(video.ctx, { name: "big.webm", mimeType: "video/webm", buffer: Buffer.concat([webm, Buffer.alloc(26 * 1024 * 1024)]) })).status()).toBe(413);
  expect((await upload((await registerApi("CLIENT")).ctx, asVideo)).status()).toBe(403);
  expect((await upload(await pwRequest.newContext({ baseURL: BASE }), asVideo)).status()).toBe(401);
  expect(await prisma.portfolioItem.count({ where: { profileId: video.profile.id } })).toBe(0);
  // Before there is a profile at all, the answer says what to do first.
  const early = await upload((await registerApi("PROVIDER")).ctx, asVideo);
  expect(early.status()).toBe(409);
  expect((await early.json()).error).toBe("Fayl yuklash uchun avval 1-qadamda yoʻnalishni tanlang.");

  const photographer = await creator("photography");
  await signIn(page, photographer.email);
  await page.goto("/dashboard/provider/profile/wizard");
  await settled(page);
  await page.getByLabel("Video yoki rasm yuklash").setInputFiles("tests/e2e/fixtures/photo.jpg");
  await expect(page.getByText("Fayl yuklandi.")).toBeVisible();
  const item = await itemOf(photographer.profile.id);
  expect(item.mimeType).toBe("image/jpeg");
  await expect(page.locator(`img[src="/api/portfolio/${item.id}"]`)).toBeVisible();
});

test("uploads stop when the space set aside for portfolios is used up", async () => {
  const jasur = await prisma.providerProfile.findUniqueOrThrow({ where: { slug: "jasur-karimov" } });
  // A row that claims 600 MB: more than the 500 MB set aside.
  const row = await prisma.portfolioItem.create({ data: { profileId: jasur.id, title: "", fileKey: "portfolio/none/none.webm", mimeType: "video/webm", fileSize: 600 * 1024 * 1024 } });
  try {
    const { ctx } = await creator("mobile-videography");
    expect((await upload(ctx, asVideo)).status()).toBe(503);
  } finally {
    await prisma.portfolioItem.delete({ where: { id: row.id } });
  }
});

test("links from before uploads still show, their creator is warned, and a video replaces them", async ({ page, browser }) => {
  const { ctx, email, profile } = await creator("mobile-videography");
  const link = "https://example.com/old-reel";
  await prisma.portfolioItem.create({ data: { profileId: profile.id, title: "Eski ish", videoUrl: link } });
  await prisma.providerProfile.update({ where: { id: profile.id }, data: { status: "APPROVED", wizardStep: 5 } });

  const visitor = await browser.newPage();
  await visitor.goto(`/providers/${profile.slug}`);
  await expect(visitor.getByRole("link", { name: "Videoni koʻrish" })).toHaveAttribute("href", link);

  // Signing in lands on the dashboard, with the warning and every step of what to do.
  await signIn(page, email);
  const warning = page.getByTestId("replace-links-warning");
  await expect(warning).toContainText("Muhim: portfoliongizdagi havolalarni videoga almashtiring!");
  await expect(warning.locator("li")).toHaveCount(4);
  await expect(warning).toContainText("Tayyor: yangi fayl havolalaringiz oʻrnini oladi.");
  // Elsewhere it stays, in its short form.
  await page.goto("/messages");
  await expect(warning).toBeVisible();
  await expect(warning.locator("li")).toHaveCount(0);

  // Its button opens the portfolio step, where the upload takes the warning away.
  await warning.getByRole("link", { name: "Portfolio qadamini ochish" }).click();
  await expect(page.getByLabel("Video yuklash")).toBeAttached();
  await settled(page);
  await expect(warning.locator("li")).toHaveCount(4);
  // A live profile can not save this step without a file.
  await page.getByRole("button", { name: "Saqlash va davom etish" }).click();
  await expect(page.getByText("Davom etish uchun avval faylni yuklang.")).toBeVisible();
  await page.getByLabel("Video yuklash").setInputFiles("tests/e2e/fixtures/reel.webm");
  await expect(page.getByText("Fayl yuklandi.")).toBeVisible();
  await expect(warning).toHaveCount(0);

  // The link is gone, from the database and from the page.
  expect(await prisma.portfolioItem.count({ where: { profileId: profile.id } })).toBe(1);
  await visitor.reload();
  await expect(visitor.locator("video")).toBeVisible();
  expect(await visitor.content()).not.toContain(link);
  expect(await (await visitor.request.get("/api/providers")).text()).not.toContain(link);
  await visitor.close();

  // Nobody without old links is warned.
  await page.goto("/dashboard/provider");
  await expect(warning).toHaveCount(0);
  expect(await (await ctx.get("/dashboard/provider")).text()).not.toContain("replace-links-warning");
});
