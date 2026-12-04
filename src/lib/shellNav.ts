import type { IconName } from "../components/ui/Icon";
import { tk } from "../i18n/dictionary";
import { canBrowseCreators, ROLE_HOME } from "./authRole";
import type { AppRole } from "./token";

/**
 * One link of the app shell (the side menu, the account menu, the footer). `label` is the Uzbek text, which is also its
 * translation key, and `href` has no language prefix: whoever draws the link writes `t(label)` and `localHref(locale, href)`.
 */
export type NavEntry = { href: string; label: string };
/** `isOwner` is set by whoever knows it on the server (src/lib/owner.ts): only that admin gets the owner's rows. */
type Viewer = { role: AppRole; isOwner?: boolean } | null;

/** The role in words, as the sign-in tabs already say it. */
export const ROLE_LABEL: Record<AppRole, string> = { CLIENT: tk("Mijoz"), PROVIDER: tk("Ijodkor"), ADMIN: tk("Admin") };

/**
 * Help is the support team's Telegram: one press opens it in a new tab. Not a `NavEntry`: it is an outside address with no
 * language prefix, so whoever draws it writes `t(HELP.label)` and opens `HELP.href` with `target="_blank" rel="noopener noreferrer"`.
 * It sits in the side menu (visitors, clients, creators), the account menu (everyone signed in but an admin) and the footer.
 */
export const HELP = { href: "https://t.me/justuzbe", label: tk("Yordam") } as const;

const CREATORS: NavEntry = { href: "/search", label: tk("Ijodkorlar") };
const MESSAGES: NavEntry = { href: "/messages", label: tk("Xabarlar") };
const cabinet = (role: AppRole): NavEntry => ({ href: ROLE_HOME[role], label: role === "ADMIN" ? tk("Admin") : tk("Kabinet") });

/**
 * One row of the side menu. Four kinds:
 *  - `link`: a page of the site (`exact` means only that very page lights it up; `badge` puts the unread count on it),
 *  - `soon`: something that is not built yet. It is shown, marked "Tez orada", and cannot be pressed (no address at all),
 *  - `external`: an address outside the site (Help), opened in a new tab,
 *  - `signout`: the Chiqish button (it is a button, not a link).
 * `label` is the Uzbek text, which is also its translation key, and `href` has no language prefix, as in `NavEntry`.
 */
export type SideEntry =
  | { kind: "link"; href: string; label: string; icon: IconName; exact?: boolean; badge?: "messages" }
  | { kind: "soon"; label: string; icon: IconName }
  | { kind: "external"; href: string; label: string; icon: IconName }
  | { kind: "signout"; label: string; icon: IconName };

const HOME: Extract<SideEntry, { kind: "link" }> = { kind: "link", href: "/", label: tk("Bosh sahifa"), icon: "home", exact: true };
const SIDE_CREATORS: SideEntry = { kind: "link", href: CREATORS.href, label: CREATORS.label, icon: "search" };
const FAVOURITES: SideEntry = { kind: "soon", label: tk("Sevimlilar"), icon: "heart" };
const SIDE_MESSAGES: SideEntry = { kind: "link", href: MESSAGES.href, label: MESSAGES.label, icon: "mail", badge: "messages" };
const SIDE_SETTINGS: SideEntry = { kind: "link", href: "/settings", label: tk("Sozlamalar"), icon: "settings" };
const SIDE_HELP: SideEntry = { kind: "external", href: HELP.href, label: HELP.label, icon: "help" };
const SIGN_OUT: SideEntry = { kind: "signout", label: tk("Chiqish"), icon: "logout" };

// The admin area is Uzbek only (see tests/unit/i18nCompleteness.test.ts), so these labels are plain text, not marked for translation.
const ADMIN_LINKS: SideEntry[] = [
  { kind: "link", href: "/admin", label: "Umumiy koʻrinish", icon: "overview", exact: true },
  { kind: "link", href: "/admin/users", label: "Foydalanuvchilar", icon: "user" },
  { kind: "link", href: "/admin/providers", label: "Ijodkorlar", icon: "camera" },
  { kind: "link", href: "/admin/clients", label: "Mijozlar", icon: "user" },
  { kind: "link", href: "/admin/orders", label: "Buyurtmalar", icon: "orders" },
  { kind: "link", href: "/admin/payments", label: "Toʻlovlar", icon: "transfer" },
  { kind: "link", href: "/admin/payouts", label: "Ijodkorlarga toʻlov", icon: "wallet" },
  { kind: "link", href: "/admin/reviews", label: "Sharhlar", icon: "star" },
  // For an admin the count is the messages they have not seen (src/lib/adminUnread.ts).
  { kind: "link", href: "/admin/chats", label: "Suhbatlar", icon: "mail", badge: "messages" },
];
// For the owner alone: adding admin accounts, and what each admin has done.
const OWNER_LINKS: SideEntry[] = [
  { kind: "link", href: "/admin/admins", label: "Adminlar", icon: "lock" },
  { kind: "link", href: "/admin/activity", label: "Admin statistikasi", icon: "eye" },
];

/**
 * The side menu, by who is looking. The creator rule lives here and nowhere else in the menu: a creator never gets the creator
 * list (or the Sevimlilar next to it), an admin has the admin pages and no inbox or Help, and only a signed-in person gets
 * Chiqish. A visitor's sign-in buttons are not rows: the drawer draws them under the list.
 */
export function sidebarLinks(viewer: Viewer): SideEntry[] {
  if (viewer?.role === "ADMIN") return [...ADMIN_LINKS, ...(viewer.isOwner ? OWNER_LINKS : []), SIDE_SETTINGS, SIGN_OUT];
  if (viewer?.role === "PROVIDER") {
    return [
      { ...HOME, href: ROLE_HOME.PROVIDER },
      { kind: "link", href: "/dashboard/provider/profile/wizard", label: tk("Profil"), icon: "user" },
      SIDE_MESSAGES,
      SIDE_SETTINGS,
      SIDE_HELP,
      SIGN_OUT,
    ];
  }
  const browse = [HOME, SIDE_CREATORS, FAVOURITES];
  if (!viewer) return [...browse, SIDE_HELP];
  return [...browse, { kind: "link", href: ROLE_HOME.CLIENT, label: tk("Buyurtmalar"), icon: "orders" }, SIDE_MESSAGES, SIDE_SETTINGS, SIDE_HELP, SIGN_OUT];
}

/** The destinations in the account menu, in reading order: the cabinet first, then messages, then the creator list. */
export function accountMenuLinks(viewer: { role: AppRole }): NavEntry[] {
  return [cabinet(viewer.role), ...(viewer.role !== "ADMIN" ? [MESSAGES] : []), ...(canBrowseCreators(viewer) ? [CREATORS] : [])];
}

/**
 * The footer's links by who is looking. A visitor is invited to join; a signed-in person is not asked to sign up again and
 * gets their own shortcuts instead (a creator never gets the creator list, an admin only the admin area).
 */
export function footerLinks(viewer: Viewer): NavEntry[] {
  if (!viewer) {
    return [CREATORS, { href: "/register?role=provider", label: tk("Ijodkor boʻlib qoʻshilish") }, { href: "/register?role=client", label: tk("Buyurtma bermoqchiman") }];
  }
  if (viewer.role === "ADMIN") return [cabinet("ADMIN")];
  return [...(canBrowseCreators(viewer) ? [CREATORS] : []), cabinet(viewer.role), MESSAGES];
}
