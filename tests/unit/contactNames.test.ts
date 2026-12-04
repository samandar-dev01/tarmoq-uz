import { describe, expect, it } from "vitest";
import { profileSchema } from "@/lib/accountSchemas";
import { hasPersonLink } from "@/lib/contacts";
import { registerSchema } from "@/lib/validators";

const signUp = (name: string) => registerSchema.safeParse({ name, email: "a@example.test", password: "Passw0rd!x", phone: "+998 90 000 00 00", role: "PROVIDER" }).success;

describe("a name may not hold a contact", () => {
  it.each(["Jasur +998 90 123 45 67", "Jasur 901234567", "Jasur @jasur_video", "jasur t.me/jasur_video", "jasur@example.com"])("%s is refused", (name) => {
    expect(signUp(name)).toBe(false);
    expect(profileSchema.safeParse({ name }).success).toBe(false);
  });

  it.each(["Jasur Karimov", "Studio 7", "Oʻgʻiloy Toʻxtayeva", "Анна Ким"])("%s is accepted", (name) => {
    expect(signUp(name)).toBe(true);
    expect(profileSchema.safeParse({ name }).success).toBe(true);
  });
});

describe("a portfolio address may not lead to a person", () => {
  it.each([
    "https://t.me/jasur_video",
    "https://t.me/+O-icY2WJEi0zZjAy",
    "https://jasur_video.t.me",
    "https://jasur_video.t.me/12",
    "yozing jasur_video.t.me.",
    "https://wa.me/998901234567",
    "https://www.instagram.com/jasur.video",
    "https://linktr.ee/jasur",
    "https://taplink.cc/jasur",
    "https://www.taplink.at/jasur",
  ])("%s is a way to a person", (url) => {
    expect(hasPersonLink(url)).toBe(true);
  });

  // The long numbers in a video's own address are not contacts.
  it.each([
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.instagram.com/reel/C1a2b3c4d5/",
    "https://www.tiktok.com/@studio/video/7301234567890123456",
    "https://images.unsplash.com/photo-1519741497674-611481863552",
    "https://www.tiktok.com/@studio",
    "https://youtube.com/@studio",
    "https://drive.google.com/file/d/1AbCdEf/view",
    "https://jasur.t.media/video",
    "https://mylinktr.ee.example.com/x",
  ])("%s is a work", (url) => {
    expect(hasPersonLink(url)).toBe(false);
  });
});
