import { describe, it, expect } from "vitest";
import { cleanTelegramUsername, loginSchema, registerSchema } from "@/lib/validators";

const valid = { name: "Test User", email: "Test@Example.com", phone: "+998 90 123 45 67", password: "Passw0rd!", role: "CLIENT" };

describe("registerSchema", () => {
  it("accepts client and provider and lowercases the email", () => {
    expect(registerSchema.parse(valid).email).toBe("test@example.com");
    expect(registerSchema.parse({ ...valid, role: "PROVIDER" }).role).toBe("PROVIDER");
  });

  it("never allows self-registering as ADMIN", () => {
    expect(registerSchema.safeParse({ ...valid, role: "ADMIN" }).success).toBe(false);
  });

  it("rejects short passwords, bad emails and passwords over bcrypt's 72-byte limit", () => {
    expect(registerSchema.safeParse({ ...valid, password: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: "x".repeat(73) }).success).toBe(false);
  });

  it("treats an empty phone as not provided", () => {
    expect(registerSchema.parse({ ...valid, phone: "", telegramUsername: "tarmoq_uz" }).phone).toBeUndefined();
  });

  describe("a phone or a Telegram username is required", () => {
    const { phone: _phone, ...noContact } = valid;
    const messageOf = (input: unknown) => {
      const r = registerSchema.safeParse(input);
      return r.success ? null : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };

    it("refuses neither, whether the fields are missing or empty", () => {
      const expected = ["telegramUsername: Telefon raqamini yoki Telegram foydalanuvchi nomini kiriting"];
      expect(messageOf(noContact)).toEqual(expected);
      expect(messageOf({ ...noContact, phone: "", telegramUsername: "" })).toEqual(expected);
      expect(messageOf({ ...noContact, telegramUsername: "  " })).toEqual(expected);
      expect(messageOf({ ...noContact, telegramUsername: "@" })).toEqual(expected); // an @ and nothing after it is nothing
    });

    it("accepts a phone alone, a Telegram username alone, or both", () => {
      expect(registerSchema.safeParse(valid).success).toBe(true);
      expect(registerSchema.parse({ ...noContact, telegramUsername: "tarmoq_uz" }).telegramUsername).toBe("tarmoq_uz");
      expect(registerSchema.parse({ ...noContact, telegramUsername: "tarmoq_uz" }).phone).toBeUndefined();
      const both = registerSchema.parse({ ...valid, telegramUsername: "tarmoq_uz" });
      expect([both.phone, both.telegramUsername]).toEqual(["+998 90 123 45 67", "tarmoq_uz"]);
    });

    it("keeps the bare username however it was typed", () => {
      for (const typed of ["tarmoq_uz", "@tarmoq_uz", " @tarmoq_uz ", "t.me/tarmoq_uz", "https://t.me/tarmoq_uz", "https://t.me/tarmoq_uz?start=1"]) {
        expect(registerSchema.parse({ ...noContact, telegramUsername: typed }).telegramUsername).toBe("tarmoq_uz");
      }
    });

    it("refuses a username Telegram would not allow", () => {
      for (const typed of ["abcd", "1abcde", "has space", "dash-ed", "x".repeat(33), "ünicode_ab"]) {
        expect(messageOf({ ...noContact, telegramUsername: typed })).toEqual(["telegramUsername: Telegram foydalanuvchi nomini toʻgʻri kiriting"]);
      }
    });

    it("still reports a bad phone on the phone field when a Telegram username is given", () => {
      expect(messageOf({ ...valid, phone: "abc", telegramUsername: "tarmoq_uz" })).toEqual(["phone: Telefon raqamini toʻgʻri kiriting"]);
    });
  });
});

describe("cleanTelegramUsername", () => {
  it("strips the @ and the t.me link, and nothing else", () => {
    expect(cleanTelegramUsername("@Tarmoq_Uz")).toBe("Tarmoq_Uz");
    expect(cleanTelegramUsername("telegram.me/abcde")).toBe("abcde");
    expect(cleanTelegramUsername("")).toBe("");
  });
});

describe("loginSchema", () => {
  it("requires both fields", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });
});
