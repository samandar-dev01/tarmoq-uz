import { z } from "zod";
import { DOORS } from "./authRole";
import { NO_CONTACTS_RULE, noContacts } from "./contacts";

/** What a phone number may look like (sign-up and the settings page both use it): an optional +, then 7 to 20 digits, spaces, brackets and dashes. */
export const PHONE_PATTERN = /^\+?[0-9 ()-]{7,20}$/;

/** A Telegram username: 5 to 32 letters, digits and underscores, starting with a letter (what Telegram itself allows). */
export const TELEGRAM_USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** What was typed, reduced to the bare username: "@name", "t.me/name" and "https://t.me/name" all become "name". */
export function cleanTelegramUsername(raw: string): string {
  return raw.trim().replace(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
}

/** The Telegram username field (sign-up and the settings page): empty is allowed here, the "phone or Telegram" rule is checked by the caller. */
export const telegramUsernameInput = z
  .string()
  .transform(cleanTelegramUsername)
  .refine((v) => v === "" || TELEGRAM_USERNAME_PATTERN.test(v), "Telegram foydalanuvchi nomini toʻgʻri kiriting");

export const registerSchema = z
  .object({
    // Everyone sees a name (a creator's is public), so it may not hold a contact.
    name: z.string().trim().min(2, "Ism-familiyangizni kiriting").max(80).refine(noContacts, NO_CONTACTS_RULE),
    email: z.string().trim().toLowerCase().email("Email manzilini toʻgʻri kiriting"),
    // bcrypt only uses the first 72 bytes, so cap there
    password: z.string().min(8, "Parol kamida 8 ta belgidan iborat boʻlsin").max(72),
    phone: z
      .string()
      .trim()
      .regex(PHONE_PATTERN, "Telefon raqamini toʻgʻri kiriting")
      .optional()
      .or(z.literal("").transform(() => undefined)),
    telegramUsername: telegramUsernameInput.transform((v) => v || undefined).optional(),
    // ADMIN can never be self-registered
    role: z.enum(["CLIENT", "PROVIDER"]),
  })
  // A way to reach the person: a phone, a Telegram username, or both.
  .refine((v) => !!(v.phone || v.telegramUsername), { message: "Telefon raqamini yoki Telegram foydalanuvchi nomini kiriting", path: ["telegramUsername"] });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email manzilini toʻgʻri kiriting"),
  password: z.string().min(1, "Parolni kiriting").max(200),
  // The authenticator app's code, for an account with two-step sign-in.
  code: z.string().max(10).optional(),
  // The sign-in door the form was on. Optional: API clients that send none are not checked against a door.
  role: z.enum(DOORS).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
