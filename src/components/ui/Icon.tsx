// A tiny icon set: hand-drawn strokes on a 24x24 grid, drawn in the text colour (`currentColor`), so an icon follows its
// button's colour in both schemes. Add an icon by adding a name and its path(s) here. If you borrow path data from an
// icon library, note its licence next to it (Lucide is ISC); the ones below are drawn here and need none.
const PATHS = {
  // A disc with eight short rays.
  sun: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"],
  // A bell.
  bell: ["M6 10a6 6 0 1 1 12 0c0 4.5 1.5 6 2 7H4c.5-1 2-2.5 2-7Z", "M10 20.5a2.2 2.2 0 0 0 4 0"],
  // Three dots joined by two lines: send this on to someone.
  share: ["M18 3a2.8 2.8 0 1 0 0 5.6A2.8 2.8 0 0 0 18 3ZM6 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6ZM18 15.4a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z", "m8.5 10.6 7-3.4M8.5 13.4l7 3.4"],
  // A heart.
  heart: ["M12 20.5 4.2 12.9a4.9 4.9 0 0 1 6.9-6.9l.9.9.9-.9a4.9 4.9 0 0 1 6.9 6.9Z"],
  // A crescent.
  moon: ["M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2Z"],
  // A camera: the body with its hump, and the lens.
  camera: ["M4 8h3l1.8-2.5h6.4L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z", "M12 9.8a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z"],
  // A lightning bolt: it happens on its own.
  bolt: ["M13 2.5 4.5 13.5H11l-.5 8 9-11.5H13Z"],
  // A closed padlock.
  lock: ["M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z", "M8 10.5V7.5a4 4 0 0 1 8 0v3"],
  // Two arrows passing each other: money sent from one card to another.
  transfer: ["M4 8.5h15M15.5 5 19 8.5 15.5 12", "M20 15.5H5M8.5 12 5 15.5 8.5 19"],
  // Three lines: the menu.
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  // A downward chevron: something folds open here.
  chevron: ["m6 9 6 6 6-6"],
  // A magnifying glass: search.
  search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z", "m20 20-4-4"],
  // A cross: close, or take away.
  close: ["m6 6 12 12M18 6 6 18"],
  // An arrow to the left: back.
  back: ["M20 12H4.5M11 5.5 4.5 12l6.5 6.5"],
  // A clock: something looked for before.
  clock: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z", "M12 7.5V12l3 2"],
  // A rising line: what others look for.
  trending: ["m3.5 16.5 5.5-6 4 3.5 7-7.5", "M14.5 6.5H20V12"],
  // A map pin: a place.
  pin: ["M12 21.5s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z", "M12 8.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6Z"],
  // A tick: checked and approved.
  check: ["m5 12.5 4.5 4.5L19 7.5"],
  // A person: the one who orders.
  person: ["M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M4.5 20.5c.8-3.8 3.8-5.8 7.5-5.8s6.7 2 7.5 5.8"],
} as const;

export type IconName = keyof typeof PATHS;

/** Decorative: the control or the text beside it carries the name, so the icon is hidden from assistive technology. */
export function Icon({ name, size = 20, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className || undefined}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
