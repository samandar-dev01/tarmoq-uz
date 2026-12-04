import { describe, expect, it } from "vitest";
import { thumbnailOf } from "@/lib/thumbnail";
import { parseSaved, toggleSaved } from "@/lib/recentPure";

describe("package card pictures", () => {
  const video = (hasPoster: boolean) => ({ id: "v1", mimeType: "video/mp4", hasPoster });

  it("takes the first item with a picture and says whether it is a video", () => {
    expect(thumbnailOf([])).toEqual({ image: null, video: false });
    expect(thumbnailOf([video(true)])).toEqual({ image: "/api/portfolio/v1?poster=1", video: true });
    // A video without a cover picture still says it is a video.
    expect(thumbnailOf([video(false)])).toEqual({ image: null, video: true });
    expect(thumbnailOf([{ id: "p1", mimeType: "image/jpeg", hasPoster: false }])).toEqual({ image: "/api/portfolio/p1", video: false });
  });

  it("keeps saved packages in the browser, newest first", () => {
    expect(toggleSaved(["a"], "b")).toEqual(["b", "a"]);
    expect(toggleSaved(["b", "a"], "b")).toEqual(["a"]);
    expect(parseSaved("a.<x>.a.B.c2")).toEqual(["a", "c2"]);
  });
});
