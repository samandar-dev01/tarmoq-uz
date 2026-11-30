import { describe, expect, it } from "vitest";
import { professionKey } from "@/lib/profession";
import { addRecent, parseRecent, RECENT_MAX, removeRecent } from "@/lib/recentSearches";
import { phraseSuggestions, POPULAR_SEARCHES, readCity, searchHref } from "@/lib/searchPhrases";
import { understand } from "@/lib/searchWords";

const labels = (list: { label: string }[]) => list.map((x) => x.label);
const params = (href: string) => Object.fromEntries(new URL(href, "https://tarmoq.test").searchParams);

describe("the phrases offered while typing", () => {
  it("answers «foto» with the photographer first, then the narrower ones", () => {
    expect(labels(phraseSuggestions("uz", "foto")).slice(0, 3)).toEqual(["Fotograf", "Toʻy fotografi", "Mahsulot fotografi"]);
  });

  it("reads any apostrophe or none, and any order of words", () => {
    for (const typed of ["toy foto", "to'y foto", "foto toʻy"]) expect(labels(phraseSuggestions("uz", typed)), typed).toContain("Toʻy fotografi");
  });

  it("is empty for nothing typed and for words it has no phrase for", () => {
    expect(phraseSuggestions("uz", "")).toEqual([]);
    expect(phraseSuggestions("uz", "zzqxw")).toEqual([]);
    expect(phraseSuggestions("uz", "", "Toshkent")).toEqual([]);
  });

  it("puts the chosen city on each, and a city typed in the words wins over it", () => {
    const chosen = phraseSuggestions("uz", "foto", "Toshkent")[0]!;
    expect(chosen).toMatchObject({ label: "Fotograf", city: "Toshkent" });
    expect(params(chosen.href)).toEqual({ category: "photography", city: "Toshkent" });
    const typed = phraseSuggestions("uz", "samarqandda video", "Toshkent");
    expect(typed.map((s) => s.city)).toEqual(typed.map(() => "Samarqand"));
    expect(labels(typed)).toContain("Videograf");
  });

  it("offers a few kinds of work for a city alone, even while its name is being typed", () => {
    for (const typed of ["Buxoro", "bux"]) {
      const offered = phraseSuggestions("uz", typed);
      expect(labels(offered), typed).toEqual(["Fotograf", "Videograf", "Mobilograf", "Video montaj", "Dron operatori"]);
      expect(new Set(offered.map((s) => s.city)), typed).toEqual(new Set(["Buxoro"]));
    }
  });

  it("understands Russian words and answers a Russian reader in Russian, with Russian addresses", () => {
    const offered = phraseSuggestions("ru", "фото");
    expect(offered[0]!.label).toBe("Фотограф");
    expect(offered[0]!.href.startsWith("/ru/search?")).toBe(true);
  });

  it("tells a city from the rest of the words", () => {
    expect(readCity("toshkentlik jasur")).toEqual({ text: "jasur", city: "Toshkent", partial: null });
    expect(readCity("video sama")).toEqual({ text: "video sama", city: null, partial: "Samarqand" });
    expect(readCity("toʻy")).toEqual({ text: "toʻy", city: null, partial: null });
  });

  it("builds the search address from what is given, and nothing else", () => {
    expect(searchHref("uz", {})).toBe("/search");
    expect(searchHref("uz", { q: "  reels  ", city: "" })).toBe("/search?q=reels");
    expect(params(searchHref("uz", { category: "drone", city: "Nukus" }))).toEqual({ category: "drone", city: "Nukus" });
  });
});

describe("the popular searches", () => {
  it("are the five the home page promises, in order", () => {
    expect(labels([...POPULAR_SEARCHES])).toEqual(["Toʻy fotografi", "Reels uchun mobilograf", "Samarqand videograf", "Dron orqali tasvirga olish", "Video montaj"]);
  });

  it("leave no word the search cannot read", () => {
    for (const p of POPULAR_SEARCHES) if (p.q) expect(understand(p.q).words, p.label).toEqual([]);
  });
});

describe("recent searches", () => {
  const search = (n: number) => ({ label: `s${n}`, href: `/search?q=s${n}` });

  it("keeps the latest five, newest first, each once", () => {
    let list = [] as ReturnType<typeof search>[];
    for (let i = 1; i <= 7; i++) list = addRecent(list, search(i));
    expect(RECENT_MAX).toBe(5);
    expect(labels(list)).toEqual(["s7", "s6", "s5", "s4", "s3"]);
    expect(labels(addRecent(list, search(5)))).toEqual(["s5", "s7", "s6", "s4", "s3"]);
    // The same words under another address are one search.
    expect(addRecent(list, { label: "S7", href: "/search?q=S7&city=Nukus" })).toHaveLength(5);
  });

  it("takes one away", () => {
    expect(labels(removeRecent([search(1), search(2)], search(1).href))).toEqual(["s2"]);
  });

  it("reads only well-formed entries that lead to a search or a creator, whatever the storage holds", () => {
    for (const raw of [null, "", "not json", "{}", "42", '"x"']) expect(parseRecent(raw), String(raw)).toEqual([]);
    const stored = [
      search(1),
      { label: "creator", href: "/providers/jasur-karimov" },
      { label: "russian", href: "/ru/search?q=x" },
      { label: "away", href: "https://evil.example/search" },
      { label: "slashes", href: "//evil.example/search" },
      { label: "script", href: "javascript:alert(1)" },
      { label: "elsewhere", href: "/api/auth/logout" },
      { label: "", href: "/search" },
      { label: 5, href: "/search" },
      null,
    ];
    expect(labels(parseRecent(JSON.stringify(stored)))).toEqual(["s1", "creator", "russian"]);
  });
});

describe("a creator's profession on their card", () => {
  it("is the narrow one when their packages agree on it", () => {
    expect(professionKey("photography", ["wedding-photo", null, "wedding-photo"])).toBe("Toʻy fotografi");
  });

  it("is the direction's when the packages differ, say nothing, or belong elsewhere", () => {
    expect(professionKey("photography", ["wedding-photo", "portrait"])).toBe("Fotograf");
    expect(professionKey("photography", [null])).toBe("Fotograf");
    expect(professionKey("photography", [])).toBe("Fotograf");
    expect(professionKey("photography", ["reels"])).toBe("Fotograf");
    expect(professionKey("unknown", [])).toBeNull();
  });
});
