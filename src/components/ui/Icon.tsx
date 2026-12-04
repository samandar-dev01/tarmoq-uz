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
  // A downward chevron: something folds open here.
  chevron: ["m6 9 6 6 6-6"],
  // The side menu and the top bar (all drawn here, like the ones above).
  // A house.
  home: ["M3 11.5 12 4l9 7.5", "M5.5 10v9.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V10"],
  // A magnifying glass.
  search: ["M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z", "m16 16 5 5"],
  // A shopping bag: orders.
  orders: ["M5 7.5h14l-1 12.5H6Z", "M9 10V6.5a3 3 0 0 1 6 0V10"],
  // An envelope: messages.
  mail: ["M4 5.5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z", "m3.5 7 8.5 6.5L20.5 7"],
  // A head and shoulders: a profile.
  user: ["M12 3.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M4.5 20.5c.5-4 3.5-6 7.5-6s7 2 7.5 6"],
  // Two sliders: settings.
  settings: ["M4 7h10M18 7h2M4 17h2M10 17h10", "M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z", "M8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"],
  // A door with an arrow leaving it: sign out.
  logout: ["M9 4H5.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1H9", "m16 8 4 4-4 4", "M20 12H9.5"],
  // A circle with a question mark: help.
  help: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2-2.4 3.5", "M12 17h.01"],
  // A cut gem.
  gem: ["M6.5 4h11l3.5 5L12 20.5 3 9Z", "M3 9h18M9.5 4 8 9l4 11.5M14.5 4 16 9l-4 11.5"],
  // A map pin.
  pin: ["M12 21s7-6 7-11.5a7 7 0 1 0-14 0C5 15 12 21 12 21Z", "M12 7.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6Z"],
  // An arrow pointing right.
  "arrow-right": ["M5 12h14M13 6l6 6-6 6"],
  // A plus.
  plus: ["M12 5v14M5 12h14"],
  // Three lines: open the menu.
  menu: ["M4 6.5h16M4 12h16M4 17.5h16"],
  // A cross: close.
  close: ["M6 6l12 12M18 6 6 18"],
  // A star.
  star: ["m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8Z"],
  // Four tiles: an overview.
  overview: ["M4 4h7v9H4ZM13 4h7v5h-7ZM13 11h7v9h-7ZM4 15h7v5H4Z"],
  // An eye: show what is hidden (a password).
  eye: ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z", "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"],
  // The same eye with a line through it: hide it again.
  "eye-off": ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z", "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z", "M4 20 20 4"],
  // A wallet: money to creators.
  wallet: ["M4 7.5A2.5 2.5 0 0 1 6.5 5H19v3", "M4 7.5V18a1 1 0 0 0 1 1h14.5a.5.5 0 0 0 .5-.5V8.5a.5.5 0 0 0-.5-.5H6.5A2.5 2.5 0 0 1 4 7.5Z", "M16 13.5h.01"],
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
