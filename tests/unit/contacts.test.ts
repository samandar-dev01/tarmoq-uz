import { describe, expect, it } from "vitest";
import { HIDDEN, hasContacts, maskContacts, shownMessage } from "@/lib/contacts";

describe("what is hidden", () => {
  const phones = [
    "+998 90 123 45 67", "+998901234567", "998901234567", "90 123 45 67", "(90) 123-45-67", "90.123.45.67", "901234567",
    "901 234 567", "93 765-43-21", "+998 (33) 123 45 67", "8 912 345 67 89", "+7 999 123-45-67", "9 0 1 2 3 4 5 6 7",
  ];
  for (const phone of phones) {
    it(`a phone number: ${phone}`, () => {
      expect(maskContacts(`Menga ${phone} raqamiga yozing`)).toBe(`Menga ${HIDDEN} raqamiga yozing`);
    });
  }

  it("a phone number at the end of a sentence, before another number, or beside a date", () => {
    expect(maskContacts("Raqamim 901234567. 2 kunda javob beraman")).toBe(`Raqamim ${HIDDEN}. 2 kunda javob beraman`);
    expect(maskContacts("Sana 20.12.2026 90 123 45 67")).toBe(`Sana 20.12.2026 ${HIDDEN}`);
    expect(maskContacts("tel:90 123 45 67 yoki 91 765 43 21")).toBe(`tel:${HIDDEN} yoki ${HIDDEN}`);
  });

  it("a card number", () => {
    for (const card of ["8600123456789012", "8600 1234 5678 9012", "9860-1234-5678-9012", "4111 1111 1111 1111"]) {
      expect(maskContacts(`Karta: ${card}`)).toBe(`Karta: ${HIDDEN}`);
    }
  });

  it("Telegram, WhatsApp, Instagram and email", () => {
    expect(maskContacts("Telegramda @jasur_video deb yozing")).toBe(`Telegramda ${HIDDEN} deb yozing`);
    expect(maskContacts("https://t.me/jasur_video")).toBe(HIDDEN);
    expect(maskContacts("t.me/+AbCdEf123")).toBe(HIDDEN);
    expect(maskContacts("wa.me/998901234567 ga yozing")).toBe(`${HIDDEN} ga yozing`);
    expect(maskContacts("instagram.com/jasur.video")).toBe(HIDDEN);
    expect(maskContacts("pochta: jasur.k@gmail.com.")).toBe(`pochta: ${HIDDEN}.`);
  });
});

describe("what is left alone", () => {
  const ordinary = [
    "Salom, ertaga soat 15:00 da boʻsh vaqtingiz bormi?",
    "Byudjet 500 000 - 900 000 soʻm",
    "Byudjet 500 000-900 000",
    "1 000 000 – 2 000 000 atrofida",
    "10 000 000-15 000 000 soʻm",
    "Narxi 200.000.000 emas, 2.000.000",
    "900 000 000 soʻm",
    "Byudjet 200 000 000",
    "Toʻy 12.12.2026 kuni, 09:00-18:00",
    "2026-12-12 dan 2026-12-20 gacha",
    "iPhone 15 Pro, 4K 60fps, 3 ta kamera",
    "Namuna: https://www.instagram.com/reel/C8abcDEF123/",
    "Namuna: https://www.instagram.com/p/C8abcDEF123/",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://drive.google.com/file/d/1AbC/view",
    "Kafe nomi Chinor, Navoiy koʻchasi 45-uy",
    "Телеграм orqali emas, shu yerda yozing",
  ];
  for (const text of ordinary) {
    it(text, () => {
      expect(maskContacts(text)).toBe(text);
      expect(hasContacts(text)).toBe(false);
    });
  }
});

describe("one message as each side is shown it", () => {
  const message = { id: "m1", senderId: "client", body: "Raqamim 90 123 45 67" };

  it("keeps the writer's words and hides them from the other person, telling both", () => {
    expect(shownMessage(message, "client", false)).toEqual({ ...message, hidden: true });
    expect(shownMessage(message, "creator", false)).toEqual({ ...message, body: `Raqamim ${HIDDEN}`, hidden: true });
  });

  it("shows everything once the two have a paid order", () => {
    expect(shownMessage(message, "creator", true)).toBe(message);
  });

  it("leaves an ordinary message untouched", () => {
    const plain = { ...message, body: "Salom" };
    expect(shownMessage(plain, "creator", false)).toBe(plain);
  });
});

describe("a huge input", () => {
  // The check also runs on text a form is about to refuse as too long, so it must stay quick on any size.
  it("is read quickly", () => {
    const started = performance.now();
    for (const text of ["a".repeat(100_000), "a.".repeat(50_000), `a@${"a.".repeat(50_000)}`, "1 ".repeat(50_000)]) hasContacts(text);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
