// The home page's own photographs, kept in public/images/home as `<name>-<width>.webp`. Pure.
//
// They are stock photographs from Pexels (free for commercial use, no credit required: https://www.pexels.com/license/),
// cropped and compressed here. `source` is the photo's number: https://www.pexels.com/photo/<source>/
// They show the kind of work, never a creator of this site: do not put a creator's name, rating or price on them.
// To replace one, add the new files under a NEW
// name (browsers keep the old ones for a week, see next.config.mjs) and change the entry here.

export type HomePhoto = {
  name: string;
  source: number;
  /** The widths that exist on disk, narrow then wide. */
  widths: readonly [number, number];
  /** Width to height of both files. */
  ratio: "4:3";
};

const photo = (name: string, source: number, widths: readonly [number, number], ratio: HomePhoto["ratio"]): HomePhoto => ({ name, source, widths, ratio });

/** The invitation to creators at the foot of the page. */
export const JOIN_PHOTO = photo("join-camera", 3917682, [480, 960], "4:3"); // behind a cinema camera

export const photoSrc = (p: HomePhoto, width: number) => `/images/home/${p.name}-${width}.webp`;
export const photoSrcSet = (p: HomePhoto) => p.widths.map((w) => `${photoSrc(p, w)} ${w}w`).join(", ");
