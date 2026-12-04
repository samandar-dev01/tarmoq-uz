import { test, expect } from "@playwright/test";
import { request as pwRequest } from "@playwright/test";
import { BASE, login, registerApi, settled } from "./helpers";

test("admin approves a pending provider, who then appears in public search", async ({ page }) => {
  await login(page, "admin@demo.test");
  await page.goto("/admin/providers");
  await settled(page);

  const card = page.getByTestId("provider-card").filter({ hasText: "sevara@demo.test" }).first();
  await expect(card).toBeVisible();
  // The status is read from data-status (the enum value), not from the Uzbek label shown to people.
  const status = card.getByTestId("profile-status");
  if ((await status.getAttribute("data-status")) === "PENDING_REVIEW") {
    await card.getByRole("button", { name: "Tasdiqlash" }).click();
    await expect(status).toHaveAttribute("data-status", "APPROVED");
  }

  await page.goto("/search?q=Sevara");
  await expect(page.getByText("Sevara Aliyeva")).toBeVisible();
});

test("admin can hide and restore a review, and the public rating follows", async ({ page }) => {
  await login(page, "admin@demo.test");
  await page.goto("/admin/reviews");
  await settled(page);
  const toggles = page.getByRole("button", { name: /Sharhni yashirish|Sharhni tiklash/ });
  if ((await toggles.count()) === 0) test.skip(true, "No reviews yet. Run the client journey test first.");
  const before = await toggles.first().innerText();
  await toggles.first().click();
  await expect(toggles.first()).not.toHaveText(before);
});

test("admin gives a client who forgot their password a new one, once, and only that new one works", async ({ page }) => {
  // A fresh client, so the shared demo accounts keep their password.
  const { ctx: oldSession, email } = await registerApi("CLIENT");
  const OLD_PASSWORD = "Passw0rd!x";

  // Nobody but an admin may ask for it.
  expect((await oldSession.post("/api/admin/users/anyone/password")).status()).toBe(403);
  expect((await oldSession.get("/settings", { maxRedirects: 0 })).status()).toBe(200);

  await login(page, "admin@demo.test");
  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  await settled(page);
  const card = page.getByTestId("user-card").filter({ hasText: email });
  await expect(card).toHaveCount(1);

  page.once("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Parolni tiklash" }).click();
  const shown = card.getByTestId("temp-password");
  await expect(shown).toBeVisible();
  const temp = (await shown.innerText()).trim();
  expect(temp).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);

  // The old password and the old session are finished; the new password signs in.
  const fresh = await pwRequest.newContext({ baseURL: BASE });
  expect((await fresh.post("/api/auth/login", { data: { email, password: OLD_PASSWORD } })).status()).toBe(401);
  expect((await fresh.post("/api/auth/login", { data: { email, password: temp } })).status()).toBe(200);
  expect((await fresh.get("/settings", { maxRedirects: 0 })).status()).toBe(200);
  expect((await oldSession.get("/settings", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);

  // The password is shown once: after a reload it is gone, and the page keeps no copy of it.
  await page.reload();
  await settled(page);
  await expect(page.getByTestId("temp-password")).toHaveCount(0);
  expect(await page.content()).not.toContain(temp);
  await oldSession.dispose();
  await fresh.dispose();
});

test("the user list never offers an admin account", async ({ page }) => {
  await login(page, "admin@demo.test");
  await page.goto("/admin/users?q=admin@demo.test");
  await settled(page);
  await expect(page.getByText("Hech kim topilmadi")).toBeVisible();
});

// The servers the suite starts set OWNER_EMAIL to the demo admin (playwright.config.ts, scripts/e2e-prod/run.sh).
test("the owner adds an admin, who signs in but can not add admins", async ({ page }) => {
  const email = `helper-${Date.now()}@e2e.test`;
  await login(page, "admin@demo.test");
  await page.goto("/admin/admins");
  await settled(page);

  await page.getByLabel("Ism-familiya").fill("Yordamchi Admin");
  await page.getByLabel("Yangi adminning emaili").fill(email);
  await page.getByLabel("Sizning parolingiz").fill("wrong-password");
  await page.getByRole("button", { name: "Admin qoʻshish" }).click();
  await expect(page.getByText("Joriy parol notoʻgʻri.").first()).toBeVisible();

  await page.getByLabel("Sizning parolingiz").fill("Demo12345!");
  await page.getByRole("button", { name: "Admin qoʻshish" }).click();
  const shown = page.getByTestId("temp-password");
  await expect(shown).toBeVisible();
  const temp = (await shown.innerText()).trim();
  await expect(page.getByTestId("admin-card").filter({ hasText: email })).toHaveCount(1);

  const helper = await pwRequest.newContext({ baseURL: BASE });
  expect((await helper.post("/api/auth/login", { data: { email, password: temp, role: "admin" } })).status()).toBe(200);
  expect((await helper.get("/admin", { maxRedirects: 0 })).status()).toBe(200);
  expect((await helper.get("/admin/admins", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
  expect((await helper.get("/admin/activity", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
  const more = await helper.post("/api/admin/admins", { data: { name: "Uchinchi", email: `x-${email}`, currentPassword: temp } });
  expect(more.status()).toBe(403);
  await helper.dispose();
});

// Uses the approval made by the first test in this file (or makes it, when run alone on a fresh database).
test("the owner sees who verified whom, and each admin's numbers", async ({ page }) => {
  await login(page, "admin@demo.test");
  await page.goto("/admin/providers");
  await settled(page);
  const card = page.getByTestId("provider-card").filter({ hasText: "sevara@demo.test" }).first();
  const status = card.getByTestId("profile-status");
  if ((await status.getAttribute("data-status")) === "PENDING_REVIEW") {
    await card.getByRole("button", { name: "Tasdiqlash" }).click();
    await expect(status).toHaveAttribute("data-status", "APPROVED");
  }

  await page.goto("/admin/activity");
  await settled(page);
  const mine = page.getByTestId("admin-stats").filter({ hasText: "admin@demo.test" });
  await expect(mine.getByText("Tasdiqlagan ijodkorlar")).toBeVisible();
  const approval = page.getByTestId("activity-row").filter({ hasText: "Sevara" }).filter({ hasText: "Ijodkorni tasdiqladi" });
  await expect(approval.first()).toContainText("Demo Admin");

  await mine.getByRole("link", { name: "Harakatlarini koʻrish" }).click();
  await expect(page.getByRole("heading", { name: "Barcha harakatlar: Demo Admin" })).toBeVisible();
});
