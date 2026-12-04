import { describe, expect, it } from "vitest";
import { thumbnailOf, youtubeId } from "@/lib/thumbnail";
import { parseSaved, toggleSaved } from "@/lib/recentPure";

describe("package card pictures", () => {
  const link = (item: { imageUrl?: string; videoUrl?: string }) => ({ id: "l1", mimeType: null, hasPoster: false, imageUrl: null, videoUrl: null, ...item });
  const upload = (mimeType: string, hasPoster = false) => ({ id: "u1", mimeType, hasPoster, imageUrl: null, videoUrl: null });

  it("reads YouTube addresses in their forms and nothing else", () => {
    for (const url of ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1", "https://m.youtube.com/shorts/dQw4w9WgXcQ"]) {
      expect(youtubeId(url)).toBe("dQw4w9WgXcQ");
    }
    for (const bad of ["https://youtube.evil.com/watch?v=dQw4w9WgXcQ", "https://instagram.com/reel/abc", "not a url", "", null, "https://youtu.be/<x>"]) {
      expect(youtubeId(bad)).toBeNull();
    }
  });

  it("takes the first item with a picture and says whether it is a video", () => {
    expect(thumbnailOf([])).toEqual({ image: null, video: false });
    expect(thumbnailOf([link({ videoUrl: "https://instagram.com/x" })])).toEqual({ image: null, video: true });
    expect(thumbnailOf([link({ imageUrl: "https://a.test/1.jpg" })])).toEqual({ image: "https://a.test/1.jpg", video: false });
    expect(thumbnailOf([link({ videoUrl: "https://youtu.be/dQw4w9WgXcQ" })]).image).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });

  it("shows an uploaded video by its cover picture, and a photo as it is", () => {
    expect(thumbnailOf([upload("video/mp4", true)])).toEqual({ image: "/api/portfolio/u1?poster=1", video: true });
    // A video without a cover picture still says it is a video.
    expect(thumbnailOf([upload("video/mp4")])).toEqual({ image: null, video: true });
    expect(thumbnailOf([upload("image/jpeg")])).toEqual({ image: "/api/portfolio/u1", video: false });
  });

  it("keeps saved packages in the browser, newest first", () => {
    expect(toggleSaved(["a"], "b")).toEqual(["b", "a"]);
    expect(toggleSaved(["b", "a"], "b")).toEqual(["a"]);
    expect(parseSaved("a.<x>.a.B.c2")).toEqual(["a", "c2"]);
  });
});
