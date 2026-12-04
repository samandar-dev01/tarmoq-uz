"use client";
import { useState, type ChangeEvent } from "react";
import { PortfolioMedia, type PortfolioMediaItem } from "@/components/PortfolioMedia";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useHydrated } from "@/components/ui/useHydrated";
import { useT } from "@/i18n/client";
import { PORTFOLIO_MAX_BYTES, PORTFOLIO_MAX_MB, POSTER_MAX_BYTES } from "@/lib/portfolioPure";

/** A JPEG of `source`, its longer side at most `longest` pixels. */
function jpegOf(source: CanvasImageSource, width: number, height: number, longest: number): Promise<Blob | null> {
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
}

/** A frame from the video's first second, as its cover picture. Null when this browser can not read the video. */
function posterOf(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(blob && blob.size <= POSTER_MAX_BYTES ? blob : null);
    };
    const timer = setTimeout(() => finish(null), 10_000); // some phones never answer: upload without a cover
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = () => finish(null);
    video.onloadedmetadata = () => {
      video.currentTime = Math.max(0.1, Math.min(1, (video.duration || 0) / 2));
    };
    video.onseeked = () => {
      if (!video.videoWidth || !video.videoHeight) return finish(null);
      jpegOf(video, video.videoWidth, video.videoHeight, 960).then(finish, () => finish(null));
    };
    video.src = url;
    video.load(); // iPhones do not start reading a video that is not on the page without this
  });
}

/** A photo made small enough to show quickly. When the browser can not do it, the file goes as it is. */
async function shrunk(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file);
    return (await jpegOf(image, image.width, image.height, 1600)) ?? file;
  } catch {
    return file;
  }
}

type Props = {
  item: PortfolioMediaItem | null;
  /** Photographers may show a photo instead of a video. */
  allowPhoto: boolean;
  /** The creator had links from before uploads: they are shown to nobody now. */
  hadLinks: boolean;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onUploaded: (item: PortfolioMediaItem) => void;
};

/** The one file of a portfolio: it is sent as soon as it is chosen. */
export function PortfolioUpload({ item, allowPhoto, hadLinks, busy, onBusy, onUploaded }: Props) {
  const t = useT();
  const ready = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be chosen again
    if (!file) return;
    setError(null);
    setDone(false);
    const photo = allowPhoto && file.type.startsWith("image/");
    // Said before a long upload, not after it.
    if (!photo && file.size > PORTFOLIO_MAX_BYTES) return setError(t("Fayl juda katta (eng koʻpi {max} MB).", { max: PORTFOLIO_MAX_MB }));
    onBusy(true);
    try {
      const form = new FormData();
      if (photo) {
        form.append("file", await shrunk(file), "photo.jpg");
      } else {
        form.append("file", file, file.name);
        const poster = await posterOf(file);
        if (poster) form.append("poster", poster, "poster.jpg");
      }
      const res = await fetch("/api/profile/portfolio", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setError(json.error ?? t("Saqlab boʻlmadi."));
      onUploaded(json.item);
      setDone(true);
    } catch {
      setError(t("Internet aloqasida muammo. Aloqani tekshirib, qayta urinib koʻring."));
    } finally {
      onBusy(false);
    }
  };

  const choice = item
    ? t("Boshqa fayl yuklash")
    : allowPhoto
      ? t("Video yoki rasm yuklash")
      : t("Video yuklash");

  return (
    <div className="space-y-4">
      <p className="text-ink-soft">
        {allowPhoto
          ? t("Eng yaxshi bitta videongiz yoki rasmingizni yuklang. Video: MP4, MOV yoki WebM, eng koʻpi {max} MB.", { max: PORTFOLIO_MAX_MB })
          : t("Eng yaxshi bitta videongizni yuklang: MP4, MOV yoki WebM, eng koʻpi {max} MB.", { max: PORTFOLIO_MAX_MB })}
      </p>
      <p className="text-sm text-ink-soft">{t("Unda telefon raqami, Telegram nomi yoki boshqa aloqa maʼlumoti boʻlmasin.")}</p>
      {hadLinks && !item && <Alert variant="info">{t("Portfoliodagi havolalar endi mijozlarga koʻrinmaydi. Ularning oʻrniga fayl yuklang.")}</Alert>}
      {item && <PortfolioMedia item={item} label={t("Portfolio")} />}
      {/* The real file input is visually hidden; its label is the button, and focus shows on it. */}
      <label className={buttonClasses({ variant: "secondary", className: `cursor-pointer focus-within:outline focus-within:outline-2 ${busy || !ready ? "opacity-50" : ""}` })}>
        {choice}
        <input
          type="file"
          accept={`video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm${allowPhoto ? ",image/jpeg,image/png,image/webp" : ""}`}
          className="sr-only"
          disabled={busy || !ready}
          onChange={choose}
        />
      </label>
      {busy && (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          <Spinner size={16} />
          {t("Yuklanmoqda. Bu bir necha daqiqa olishi mumkin, sahifani yopmang.")}
        </p>
      )}
      {error ? <Alert variant="error">{error}</Alert> : done ? <Alert variant="success">{t("Fayl yuklandi.")}</Alert> : null}
    </div>
  );
}
