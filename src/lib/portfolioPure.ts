// Pure rules for the one video (for a photographer: video or photo) in a creator's portfolio. No I/O, safe in the browser.
import { tk } from "../i18n/dictionary";
import { detectAvatarType } from "./avatarPure";
import { videoMatchesExtension } from "./deliveryPure";

export const PORTFOLIO_MAX_BYTES = 25 * 1024 * 1024;
export const PORTFOLIO_MAX_MB = PORTFOLIO_MAX_BYTES / 1024 / 1024;
/** The cover picture the browser takes from a video. */
export const POSTER_MAX_BYTES = 1024 * 1024;
/** The one direction whose creators may show a photo instead of a video. */
export const PHOTO_CATEGORY = "photography";

/**
 * Extension -> the content type the file is SERVED as. A .mov or .m4v is served as MP4: it is the same kind of
 * container, and browsers that refuse "video/quicktime" play it.
 */
const VIDEO_TYPES: Record<string, string> = { ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/mp4", ".webm": "video/webm" };

export const isVideoType = (mimeType: string | null | undefined) => !!mimeType?.startsWith("video/");

export const portfolioUrl = (itemId: string, poster = false) => `/api/portfolio/${encodeURIComponent(itemId)}${poster ? "?poster=1" : ""}`;

export const posterKeyOf = (fileKey: string) => `${fileKey}.poster.jpg`;

export type PortfolioFile = { ext: string; contentType: string };
export type PortfolioCheck = { ok: true; file: PortfolioFile } | { ok: false; status: 400 | 413; message: string; max?: number };

/**
 * Size first (cheap), then what the file really is, from its first bytes. `message` is Uzbek, as every server sentence;
 * the route fills its `{max}` with `max`.
 */
export function checkPortfolioFile(name: string, bytes: Uint8Array, allowPhoto: boolean): PortfolioCheck {
  if (bytes.length === 0) return { ok: false, status: 400, message: tk("Fayl boʻsh.") };
  if (bytes.length > PORTFOLIO_MAX_BYTES) return { ok: false, status: 413, message: tk("Fayl juda katta (eng koʻpi {max} MB)."), max: PORTFOLIO_MAX_MB };
  const dot = name.lastIndexOf(".");
  const ext = dot < 0 ? "" : name.slice(dot).toLowerCase();
  const videoType = VIDEO_TYPES[ext];
  if (videoType) {
    if (!videoMatchesExtension(ext, bytes)) return { ok: false, status: 400, message: tk("Bu fayl videoga oʻxshamaydi.") };
    return { ok: true, file: { ext, contentType: videoType } };
  }
  if (!allowPhoto) return { ok: false, status: 400, message: tk("MP4, MOV, M4V yoki WebM formatidagi video yuklang.") };
  const photo = detectAvatarType(bytes);
  if (!photo) return { ok: false, status: 400, message: tk("Video yoki JPG, PNG, WebP rasm yuklang.") };
  return { ok: true, file: { ext: `.${photo.ext}`, contentType: photo.contentType } };
}

/** True when the bytes can serve as a video's cover picture: a JPEG within the size limit. */
export const usablePoster = (bytes: Uint8Array) => bytes.length <= POSTER_MAX_BYTES && detectAvatarType(bytes)?.ext === "jpg";
