import { randomInt } from "node:crypto";

// The password is read off a screen and typed by hand, so characters that look alike are left out: 0 O o, 1 l I, 2 Z z, 5 S.
// 51 characters are left, so twelve of them are about 68 bits.
const ALPHABET = "ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrstuvwxy346789";
const GROUPS = 3;
const GROUP_SIZE = 4;

/**
 * A new password an admin gives to a person who forgot theirs: three groups of four characters ("Kd7m-Qx9a-Pw4t", 14 characters,
 * about 68 bits). It follows the sign-up rule (8 to 72 characters) and is drawn with the crypto random generator, never
 * Math.random. The caller shows it once and stores only its hash.
 */
export function makeTempPassword(): string {
  const groups: string[] = [];
  for (let g = 0; g < GROUPS; g++) {
    let part = "";
    for (let i = 0; i < GROUP_SIZE; i++) part += ALPHABET[randomInt(ALPHABET.length)];
    groups.push(part);
  }
  return groups.join("-");
}
