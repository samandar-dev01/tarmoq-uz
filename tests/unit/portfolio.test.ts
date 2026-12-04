import { describe, expect, it } from "vitest";
import { checkPortfolioFile, PORTFOLIO_MAX_BYTES, POSTER_MAX_BYTES, posterKeyOf, usablePoster } from "@/lib/portfolioPure";

const mp4 = Uint8Array.from([0, 0, 0, 24, ...Buffer.from("ftypmp42"), 0, 0, 0, 0]);
const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Buffer.from("JFIF"), 0, 1]);
const text = Uint8Array.from(Buffer.from("not a video at all"));

describe("the file a creator may put in their portfolio", () => {
  it("takes a video by its name and first bytes, and serves iPhone .mov as MP4", () => {
    expect(checkPortfolioFile("reel.MP4", mp4, false)).toEqual({ ok: true, file: { ext: ".mp4", contentType: "video/mp4" } });
    expect(checkPortfolioFile("IMG_1.MOV", mp4, false)).toEqual({ ok: true, file: { ext: ".mov", contentType: "video/mp4" } });
    expect(checkPortfolioFile("reel.webm", webm, false)).toEqual({ ok: true, file: { ext: ".webm", contentType: "video/webm" } });
  });

  it("refuses a file that only has a video's name", () => {
    expect(checkPortfolioFile("reel.mp4", text, false)).toMatchObject({ ok: false, status: 400 });
    expect(checkPortfolioFile("reel.mp4", text, true)).toMatchObject({ ok: false, status: 400 });
  });

  it("takes a photo only from a photographer", () => {
    expect(checkPortfolioFile("photo.jpg", jpg, true)).toEqual({ ok: true, file: { ext: ".jpg", contentType: "image/jpeg" } });
    expect(checkPortfolioFile("photo.jpg", jpg, false)).toMatchObject({ ok: false, status: 400 });
    expect(checkPortfolioFile("page.html", text, true)).toMatchObject({ ok: false, status: 400 });
  });

  it("refuses an empty file and one over the limit", () => {
    expect(checkPortfolioFile("a.mp4", new Uint8Array(), false)).toMatchObject({ ok: false, status: 400 });
    expect(checkPortfolioFile("a.mp4", new Uint8Array(PORTFOLIO_MAX_BYTES + 1), false)).toMatchObject({ ok: false, status: 413 });
  });

  it("keeps a cover picture only when it is a small JPEG", () => {
    expect(usablePoster(jpg)).toBe(true);
    expect(usablePoster(mp4)).toBe(false);
    const huge = new Uint8Array(POSTER_MAX_BYTES + 1);
    huge.set(jpg);
    expect(usablePoster(huge)).toBe(false);
    expect(posterKeyOf("portfolio/a/b.mp4")).toBe("portfolio/a/b.mp4.poster.jpg");
  });
});
