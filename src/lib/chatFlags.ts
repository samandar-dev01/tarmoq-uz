/**
 * Chat flags: a plain look at one chat message for signs that two people are about to leave the site and pay each other
 * directly (a phone number, a card number, a Telegram name, "naqd", "komissiyasiz", ...).
 *
 * This only MARKS a message. Nothing is blocked and the sender is told nothing. The owner reads the marked chats in
 * /admin/chats and decides. It is a net with big holes, on purpose kept simple: someone who writes a number in words, or
 * splits it over two messages, gets through. It catches the careless ones, which is most people.
 *
 * Pure (no database, no network) so a unit test can run every spelling. The words are written without apostrophes and in
 * lower case, because the text is cleaned the same way first ("so'm", "soʻm" and "som" are one spelling).
 */

export type ChatFlag = "phone" | "card" | "handle" | "messenger" | "payment_words" | "link";

/** What each flag means, in the admin's own language (Uzbek), for the tags on /admin/chats. */
export const FLAG_LABEL: Record<ChatFlag, string> = {
  phone: "telefon raqami",
  card: "karta raqami",
  handle: "@nom / t.me havola",
  messenger: "Telegram, WhatsApp...",
  payment_words: "toʻlov soʻzlari",
  link: "havola",
};

/**
 * The flags worth waking the owner for. A link alone is not: clients often send a Drive link with reference footage, and
 * an alert for each would soon be ignored. A link still marks the message, so it shows on the page.
 */
export const ALERT_FLAGS: ChatFlag[] = ["phone", "card", "handle", "messenger", "payment_words"];

export const hasAlertFlag = (flags: readonly string[]) => flags.some((f) => (ALERT_FLAGS as string[]).includes(f));

/** Lower case, "ё" folded to "е", every apostrophe look-alike removed, width variants folded (NFKC). */
export function normaliseChat(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[ʻʼ'’‘`´]/g, "");
}

// ---- numbers -------------------------------------------------------------------------------------------------------

// Digits with at most two separator characters between them: "90 123 45 67", "+998 (90) 123-45-67", "8600 1234 5678 9012".
const DIGIT_RUN = /\+?\(?\d(?:[\s().–—-]{0,2}\d)+/g;
// Dates ("12.12.2026") would otherwise glue onto a time or number beside them and look like a phone number.
const DATE = /\b\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2})\b/g;
// A price: the digits are followed by the currency ("5 000 000 som"), so a nine-digit sum is not a phone number.
const CURRENCY_AFTER = /^\s*(?:som|sum|uzs|usd|dollar|\$|сум|сом|сўм|доллар)/;

/** "phone" and "card" for the digit runs in the (already normalised) text. */
function numberFlags(t: string): ChatFlag[] {
  const found: ChatFlag[] = [];
  const text = t.replace(DATE, " ");
  for (const m of text.matchAll(DIGIT_RUN)) {
    const digits = m[0].replace(/\D/g, "").length;
    const after = text.slice((m.index ?? 0) + m[0].length);
    if (digits >= 13 && digits <= 19) found.push("card");
    else if (digits >= 9 && digits <= 12 && !CURRENCY_AFTER.test(after)) found.push("phone");
  }
  return found;
}

// ---- words ---------------------------------------------------------------------------------------------------------

/** A word list as one regex. "Starts a word" is checked with lookbehind (JS `\b` does not understand Cyrillic). */
const START = String.raw`(?<![\p{L}\p{N}])`;
const END = String.raw`(?![\p{L}\p{N}])`;
const stems = (list: string[]) => new RegExp(`${START}(?:${list.join("|")})`, "u"); // the word may go on: "telegramda"
const exact = (list: string[]) => new RegExp(`${START}(?:${list.join("|")})${END}`, "u"); // the whole word only

const MESSENGER = [
  stems(["telegram", "whats?app", "whatsap", "watsap", "vatsap", "wotsap", "viber", "vayber", "instagram", "lichk"]),
  exact(["tg", "insta"]),
  stems(["телеграм", "вотсап", "ватсап", "вацап", "вайбер", "вибер", "инстаграм", "личк"]),
  exact(["тг", "инста"]),
];

const PAYMENT_WORDS = [
  // Uzbek, Latin. "karta" and "naqd" are the two a client writes to say "I will pay you directly".
  stems(["karta", "plastik", "naqd", "naqt", "perevod", "otkazma", "otkazib", "click", "payme", "paynet", "uzum", "apelsin"]),
  stems(["tashqarida", "tashqarisida", "sayt tashqari", "saytdan tashqari", "tarmoq tashqari", "tarmoqdan tashqari", "komissiya", "togridan togri", "togridan-togri", "ozaro"]),
  // Uzbek, Cyrillic.
  stems(["нақд", "накд", "тўғридан", "тугридан", "ташқарида", "комиссия"]),
  // Russian. "карт" alone would also catch "картина", so the card words are whole words.
  stems(["налич", "перевод", "перевед", "перевест", "переброш", "скину", "скинь", "клик", "пейме", "пейнет", "узум", "апельсин"]),
  stems(["без комисси", "комисси", "напрямую", "между нами", "мимо сайта", "вне сайта", "вне платформы"]),
  exact(["карта", "карту", "карте", "картой", "карты", "карточк\\p{L}*", "на карту"]),
];

const HANDLE = [
  // "@name" (4 to 32 letters, digits, underscores) that is not the end of an e-mail address.
  /(?<![\p{L}\p{N}_.@])@[a-z][a-z0-9_]{3,31}(?![\p{L}\p{N}_])/u,
  /(?<![\p{L}\p{N}])(?:t\.me|telegram\.me|telegram\.org|wa\.me|instagram\.com|ig\.me|linktr\.ee|taplink\.(?:cc|at|ws))(?![\p{L}\p{N}])/u,
];

const LINK = [
  /https?:\/\//,
  /(?<![\p{L}\p{N}])www\./u,
  /(?<![\p{L}\p{N}@.-])[a-z0-9-]{2,}\.(?:com|uz|ru|me|org|net|io|ly|gl|link|app)(?![\p{L}\p{N}])/u,
];

const anyOf = (list: RegExp[], t: string) => list.some((re) => re.test(t));

/** The kinds of thing found in a chat message, each once, in a fixed order. An ordinary message returns an empty list. */
export function detectChatFlags(text: string): ChatFlag[] {
  const t = normaliseChat(text);
  const flags = new Set<ChatFlag>(numberFlags(t));
  if (anyOf(HANDLE, t)) flags.add("handle");
  if (anyOf(MESSENGER, t)) flags.add("messenger");
  if (anyOf(PAYMENT_WORDS, t)) flags.add("payment_words");
  if (anyOf(LINK, t)) flags.add("link");
  const order: ChatFlag[] = ["phone", "card", "handle", "messenger", "payment_words", "link"];
  return order.filter((f) => flags.has(f));
}
