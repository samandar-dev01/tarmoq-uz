import { isVideoType, portfolioUrl } from "@/lib/portfolioPure";

export type PortfolioMediaItem = { id: string; mimeType: string | null; hasPoster: boolean };

/** A creator's uploaded video or photo. Used on the public page and in the creator's own editor. */
export function PortfolioMedia({ item, label }: { item: PortfolioMediaItem; label: string }) {
  const box = "block max-h-[75vh] w-full max-w-xl rounded-card border border-line-strong";
  if (isVideoType(item.mimeType)) {
    return (
      <video
        controls
        playsInline
        // With a cover picture nothing is downloaded until someone presses play: downloads are limited on the free plan.
        preload={item.hasPoster ? "none" : "metadata"}
        poster={item.hasPoster ? portfolioUrl(item.id, true) : undefined}
        src={portfolioUrl(item.id)}
        aria-label={label}
        className={`${box} bg-media`}
      />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={portfolioUrl(item.id)} alt={label} className={`${box} bg-paper-deep object-contain`} />;
}
