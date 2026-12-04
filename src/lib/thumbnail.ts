// The pictures on the package and creator cards, taken from the creator's uploaded portfolio. Pure.
import { isVideoType, portfolioUrl } from "./portfolioPure";

export type Thumb = { image: string | null; video: boolean };

type Item = { id: string; mimeType: string | null; hasPoster: boolean };

/** An item's picture: the photo itself, or the video's cover picture when it has one. */
function pictureOf(item: Item): string | null {
  if (isVideoType(item.mimeType)) return item.hasPoster ? portfolioUrl(item.id, true) : null;
  return item.mimeType ? portfolioUrl(item.id) : null;
}

/** The first portfolio item with a picture; `video` when it is a video. */
export function thumbnailOf(items: readonly Item[]): Thumb {
  for (const item of items) {
    const image = pictureOf(item);
    if (image) return { image, video: isVideoType(item.mimeType) };
  }
  return { image: null, video: items.some((i) => isVideoType(i.mimeType)) };
}

/** Up to `max` pictures from a portfolio, in its order: the preview on a creator's card. */
export function previewsOf(items: readonly Item[], max = 3): { image: string; video: boolean }[] {
  const out: { image: string; video: boolean }[] = [];
  for (const item of items) {
    if (out.length === max) break;
    const image = pictureOf(item);
    if (image) out.push({ image, video: isVideoType(item.mimeType) });
  }
  return out;
}
