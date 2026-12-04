/**
 * The two people of a chat or an order are never shown each other's contacts, before or after payment: a phone number, a
 * card number, a Telegram or WhatsApp name or link, an Instagram profile and an email address read as "•••" to the other
 * person. The text is stored as written; only what is SHOWN changes, so the admin still reads the original.
 *
 * This is not ./chatFlags. That one only marks a message for the owner and may guess widely. This one changes what a
 * person reads, so it takes only shapes that are hard to mistake: a price range, a date or a reference video link must
 * come through untouched. A number written in words, or split over two messages, gets through.
 *
 * Pure (no database), and safe in the browser.
 */

export const HIDDEN = "•••";

/** The words for a text that may not hold contacts at all (profiles, offers, terms, public reviews). */
export const NO_CONTACTS_RULE = { message: "Bu yerga telefon raqami, karta raqami, Telegram nomi yoki email yozib boʻlmaydi." };

type Range = [start: number, end: number];

// Every repeat here and below is bounded: a form's length limit does not stop the check running on a huge string.
const EMAIL = /[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,8}\.[a-z]{2,24}/gi;
// "@name", but not the middle of an email address.
const HANDLE = /(?<![\p{L}\p{N}_.@])@[a-z][a-z0-9_]{3,31}(?![\p{L}\p{N}_])/giu;
// Links that lead to a person, or to a page of their contacts (Linktree, Taplink). "name.t.me" is Telegram's other way of
// writing "t.me/name". An Instagram post or reel is left alone: clients send them as examples of what they want.
const PERSON_LINK =
  /(?<![\p{L}\p{N}.-])(?:https?:\/\/)?(?:www\.)?(?:(?:t\.me|telegram\.me|telegram\.dog|wa\.me|ig\.me|api\.whatsapp\.com|chat\.whatsapp\.com|linktr\.ee|taplink\.(?:cc|at|ws))\/[^\s<>"]+|[a-z][a-z0-9_]{3,31}\.t\.me(?![\p{L}\p{N}_-]|\.[\p{L}\p{N}])(?:\/[^\s<>"]*)?|instagram\.com\/(?!(?:p|reel|reels|tv|explore)\/)[^\s<>"]+)/giu;

// 16 to 19 digits in a row, or four groups of four.
const CARD = /(?<!\d)(?:\d{16,19}|\d{4}(?:[ .-]{1,2}\d{4}){3})(?!\d)/g;

// The first two digits of an Uzbek mobile or city number.
const CODES = "20|33|50|55|61|62|65|66|67|69|70|71|72|73|74|75|76|77|78|79|88|90|91|93|94|95|97|98|99";
// A phone written the usual way anywhere in the text: "90 123 45 67", "+998 (90) 123-45-67", "901234567".
const UZ_PHONE = new RegExp(String.raw`(?<!\d)(?:\+?998[ .-]{0,2})?\(?(?:${CODES})\)?[ .-]{0,2}\d{3}[ .-]{0,2}\d{2}[ .-]{0,2}\d{2}(?!\d)`, "g");
// "+" and a country code, however the digits are grouped.
const PLUS_PHONE = /\+\d(?:[ ().-]{0,2}\d){9,14}(?!\d)/g;
// A whole run of digits, for other groupings ("901 234 567"). A single dot may join digits; a dot and a space ends the run.
const DIGIT_RUN = /(?<!\d)\(?\d(?:(?:[ ()–—-]{0,2}|\.)\d)+/g;
// Blanked before reading runs, so a date does not join a number beside it.
const DATE = /(?<!\d)\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2})(?!\d)/g;
// Digits followed by a currency are a price.
const CURRENCY_AFTER = /^\s*(?:so[ʻʼ'’‘`]?m|sum|uzs|usd|dollar|\$|сум|сом|сўм|доллар)/i;

const nineWithCode = new RegExp(`^(?:${CODES})\\d{7}$`);
// Thousands grouping that ends in "000" ("200 000 000", "200.000.000") is a sum of money, not a number to ring.
const ROUND_SUM = /^\d{1,3}(?:[ .]\d{3})*[ .]000$/;

function matches(re: RegExp, text: string): Range[] {
  return [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
}

function contactRanges(text: string): Range[] {
  const found: Range[] = [EMAIL, HANDLE, PERSON_LINK, CARD, PLUS_PHONE].flatMap((re) => matches(re, text));
  const price = (end: number) => CURRENCY_AFTER.test(text.slice(end));
  found.push(...matches(UZ_PHONE, text).filter(([, end]) => !price(end)));
  const undated = text.replace(DATE, (d) => "#".repeat(d.length));
  for (const m of undated.matchAll(DIGIT_RUN)) {
    const digits = m[0].replace(/\D/g, "");
    const end = m.index + m[0].length;
    // Nine digits with an Uzbek code, or a Russian mobile written without "+".
    if ((nineWithCode.test(digits) || /^[78]9\d{9}$/.test(digits)) && !ROUND_SUM.test(m[0]) && !price(end)) found.push([m.index, end]);
  }
  return found.sort((a, b) => a[0] - b[0]);
}

export const hasContacts = (text: string) => contactRanges(text).length > 0;

/**
 * For an address field (a portfolio's video or picture): only a link that leads to a person counts. The number rules are
 * left out on purpose, because a video's own address often holds a long run of digits.
 */
export const hasPersonLink = (url: string) => matches(PERSON_LINK, url).length > 0;

/** The portfolio addresses (video or picture) that are such links. */
export const personLinks = (works: { videoUrl?: string | null; imageUrl?: string | null }[]) =>
  works.flatMap((work) => [work.videoUrl, work.imageUrl]).filter((url): url is string => !!url && hasPersonLink(url));

/** What a creator with a public profile is told under a new address of this kind: what may not be there, and what may. */
export const LINK_RULE = { message: "Bu havolani qoʻyib boʻlmaydi: Telegram, WhatsApp, Instagram profili, Linktree va Taplink mumkin emas. YouTube, TikTok, Instagram reel yoki Google Drive havolasini qoʻying." };

/** For zod: `.refine(noContacts, NO_CONTACTS_RULE)`. */
export const noContacts = (text: string) => !hasContacts(text);

/** The text with every contact replaced by "•••". */
export function maskContacts(text: string): string {
  let out = "";
  let done = 0;
  for (const [start, end] of contactRanges(text)) {
    if (end <= done) continue;
    // Overlapping finds (a link that holds a number) become one mark.
    if (start >= done) out += text.slice(done, start) + HIDDEN;
    done = end;
  }
  return out + text.slice(done);
}

/**
 * One chat message as `viewerId` is shown it. The writer keeps their own words; the other person gets the marks. Both
 * are told (`hidden`), so the chat can say why.
 */
export function shownMessage<T extends { senderId: string; body: string }>(message: T, viewerId: string): T & { hidden?: true } {
  if (!hasContacts(message.body)) return message;
  return { ...message, body: message.senderId === viewerId ? message.body : maskContacts(message.body), hidden: true };
}
