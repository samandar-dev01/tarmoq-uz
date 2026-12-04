import { describe, expect, it } from "vitest";
import { detectChatFlags, hasAlertFlag, type ChatFlag } from "@/lib/chatFlags";

// The chat net: what gets a message marked for the owner to read, and (as important) what must NOT.

const flagsOf = (s: string): ChatFlag[] => detectChatFlags(s);

describe("ordinary chat is left alone", () => {
  it.each([
    "Salom! Ertaga soat 10 da suratga olamizmi?",
    "Rahmat, video juda yoqdi. Yana bir oz tezroq montaj qilib bera olasizmi?",
    "Здравствуйте, нужен ролик на 30 секунд, съёмка в субботу.",
    "Narxi 1 500 000 soʻm, 2 kunda tayyor boʻladi.",
    "Narxi 150 000 000 so'm bo'ladi", // nine digits, but it is a price
    "Uchrashuv 12.12.2026 14:30 da, Chilonzor.",
    "Boshlanish 12.12.2026 10 ta kadr bor",
    "Yozing: ismail@gmail.com ga yuboring", // an e-mail address is not a Telegram name
    "Kartina juda chiroyli chiqibdi", // "картина" is not "карта"
    "Хорошая картина, спасибо",
    "Buyurtma 3 ta video, har biri 45 soniya",
    "",
  ])("%s", (text) => {
    expect(flagsOf(text)).toEqual([]);
  });
});

describe("phone numbers", () => {
  it.each([
    "mening raqamim 901234567",
    "+998 90 123 45 67",
    "+998(90)123-45-67 ga qoʻngʻiroq qiling",
    "90 123 45 67",
    "90-123-45-67",
    "998901234567",
    "yoz 90.123.45.67",
  ])("%s", (text) => {
    expect(flagsOf(text)).toContain("phone");
  });

  it("a price with its currency is not a phone, the same digits without it are", () => {
    expect(flagsOf("narxi 100 000 000 so'm")).toEqual([]);
    expect(flagsOf("narxi 100 000 000 сум")).toEqual([]);
    expect(flagsOf("raqamim 901 234 567")).toContain("phone");
  });
});

describe("card numbers", () => {
  it.each(["8600 1234 5678 9012", "8600123456789012", "9860-1234-5678-9012", "karta: 5614 6812 3456 7890"])("%s", (text) => {
    const f = flagsOf(text);
    expect(f).toContain("card");
    expect(f).not.toContain("phone");
  });
});

describe("Telegram and other contact names", () => {
  it.each(["menga @jasur_video yozing", "t.me/jasur_video", "https://t.me/abc123", "wa.me/998901234567", "jasur_video.t.me", "linktr.ee/jasur", "taplink.cc/jasur"])("%s", (text) => {
    expect(flagsOf(text)).toContain("handle");
  });

  it("a short @ or an e-mail is not a handle", () => {
    expect(flagsOf("@ab")).toEqual([]);
    expect(flagsOf("manzil: jasur@mail.ru")).not.toContain("handle");
  });

  it.each([
    "telegramda yozing",
    "Telegramga o'ting",
    "whatsapp ga yozing",
    "watsapda gaplashamiz",
    "viberga yozaman",
    "instagramdan topasiz",
    "lichkaga yoz",
    "давайте в телеграме",
    "напишите в вотсап",
    "кинь в личку",
    "tg ga yoz",
    "тг пиши",
  ])("%s", (text) => {
    expect(flagsOf(text)).toContain("messenger");
  });

  it("'tg' only counts as a whole word", () => {
    expect(flagsOf("ertaga manzil")).toEqual([]);
  });
});

describe("payment words", () => {
  it.each([
    "naqd to'layman",
    "naqt bersam bo'ladimi",
    "kartaga tashlab beraman",
    "karta raqamingizni bering",
    "click orqali yuboraman",
    "payme ga otkazaman",
    "sayt tashqarisida kelishamiz",
    "saytdan tashqari to'g'ridan-to'g'ri hisoblashamiz",
    "komissiyasiz qilib beraman",
    "o'zaro kelishamiz",
    "наличными отдам",
    "переведу на карту",
    "без комиссии, напрямую",
    "мимо сайта договоримся",
    "накд тўлайман",
    "тўғридан тўғри келишамиз",
  ])("%s", (text) => {
    expect(flagsOf(text)).toContain("payment_words");
  });
});

describe("links", () => {
  it.each(["https://drive.google.com/file/abc", "www.example.com/x", "mana: example.uz/portfolio"])("%s", (text) => {
    expect(flagsOf(text)).toContain("link");
  });

  it("a link alone does not wake the owner, but a phone beside it does", () => {
    expect(hasAlertFlag(flagsOf("mana video: https://drive.google.com/file/abc"))).toBe(false);
    expect(hasAlertFlag(flagsOf("mana video: https://drive.google.com/file/abc, tel 901234567"))).toBe(true);
  });
});

describe("spelling and shape", () => {
  it("every Uzbek apostrophe spelling is the same word", () => {
    for (const w of ["to'g'ridan-to'g'ri", "toʻgʻridan-toʻgʻri", "to‘g‘ridan-to‘g‘ri", "to’g’ridan to’g’ri"]) {
      expect(flagsOf(`${w} kelishamiz`), w).toContain("payment_words");
    }
  });

  it("upper case and a Latin message with several signs give each flag once, in a fixed order", () => {
    expect(flagsOf("TELEGRAM @Jasur_Video, NAQD, 90 123 45 67, https://t.me/jasur")).toEqual(["phone", "handle", "messenger", "payment_words", "link"]);
  });

  it("never throws on odd input", () => {
    expect(() => detectChatFlags("🙂".repeat(2000))).not.toThrow();
    expect(() => detectChatFlags("1".repeat(2000))).not.toThrow();
    expect(() => detectChatFlags("\u0000‮@​")).not.toThrow();
  });
});
