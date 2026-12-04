import { statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG } from "@/lib/catalog";
import { CATEGORY_PHOTOS, HERO_PHOTOS, JOIN_PHOTO, photoSrc, photoSrcSet } from "@/lib/homeImages";
import { previewsOf } from "@/lib/thumbnail";

const PUBLIC = join(__dirname, "..", "..", "public");
const all = [...Object.values(CATEGORY_PHOTOS), ...Object.values(HERO_PHOTOS), JOIN_PHOTO];

describe("home page photographs", () => {
  it("has one for every direction, and no other", () => {
    expect(Object.keys(CATEGORY_PHOTOS).sort()).toEqual(CATALOG.map((c) => c.slug).sort());
  });

  it("never uses the same picture twice", () => {
    expect(new Set(all.map((p) => p.name)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.source)).size).toBe(all.length);
  });

  it("has every file on disk, small enough for a phone connection", () => {
    for (const p of all) {
      for (const width of p.widths) {
        const bytes = statSync(join(PUBLIC, photoSrc(p, width))).size;
        expect(bytes, photoSrc(p, width)).toBeGreaterThan(1000);
        expect(bytes, photoSrc(p, width)).toBeLessThan(120_000);
      }
    }
  });

  it("offers the browser both widths", () => {
    expect(photoSrcSet(CATEGORY_PHOTOS.drone!)).toBe("/images/home/cat-drone-400.webp 400w, /images/home/cat-drone-800.webp 800w");
  });
});

describe("the preview of work on a creator's card", () => {
  const photo = (n: number) => ({ id: `p${n}`, mimeType: "image/jpeg", hasPoster: false });
  const bare = { id: "v", mimeType: "video/mp4", hasPoster: false };

  it("takes up to three pictures in the portfolio's order, skipping items with none", () => {
    const items = [photo(1), bare, photo(2), photo(3), photo(4)];
    expect(previewsOf(items).map((p) => p.image)).toEqual(["/api/portfolio/p1", "/api/portfolio/p2", "/api/portfolio/p3"]);
  });

  it("uses a video's cover picture, marked as a video", () => {
    expect(previewsOf([{ ...bare, hasPoster: true }])).toEqual([{ image: "/api/portfolio/v?poster=1", video: true }]);
  });

  it("is empty when there is nothing to show: no stand-in picture is made up", () => {
    expect(previewsOf([])).toEqual([]);
    expect(previewsOf([bare])).toEqual([]);
  });
});
