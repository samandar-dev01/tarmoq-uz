import { describe, expect, it } from "vitest";
import { isCurrentPath } from "@/lib/currentPath";
import { accountMenuLinks, footerLinks, ROLE_LABEL, sidebarLinks } from "@/lib/shellNav";
import type { AppRole } from "@/lib/token";

// What the app shell offers to each kind of visitor: the side menu, the account menu, the footer.

const labels = (links: { label: string }[]) => links.map((l) => l.label);
const CLIENT = { role: "CLIENT" as const };
const CREATOR = { role: "PROVIDER" as const };
const ADMIN = { role: "ADMIN" as const };

describe("the account menu", () => {
  it("gives a client the cabinet, messages and the creator list, each to its own place", () => {
    expect(accountMenuLinks(CLIENT)).toEqual([
      { href: "/dashboard/client", label: "Kabinet" },
      { href: "/messages", label: "Xabarlar" },
      { href: "/search", label: "Ijodkorlar" },
    ]);
  });

  it("gives a creator the cabinet and messages, never the creator list", () => {
    expect(accountMenuLinks(CREATOR)).toEqual([
      { href: "/dashboard/provider", label: "Kabinet" },
      { href: "/messages", label: "Xabarlar" },
    ]);
  });

  it("gives an admin the admin area and the creator list, and no messages", () => {
    expect(accountMenuLinks(ADMIN)).toEqual([
      { href: "/admin", label: "Admin" },
      { href: "/search", label: "Ijodkorlar" },
    ]);
  });
});

describe("the side menu", () => {
  const rows = (v: { role: AppRole } | null) => sidebarLinks(v).map((e) => `${e.kind}:${e.label}`);

  it("shows a visitor Bosh sahifa, Ijodkorlar, Sevimlilar (coming soon) and Yordam, and no way out", () => {
    expect(rows(null)).toEqual(["link:Bosh sahifa", "link:Ijodkorlar", "soon:Sevimlilar", "external:Yordam"]);
  });

  it("shows a client the same, then Buyurtmalar, Xabarlar, Sozlamalar, Yordam and Chiqish", () => {
    expect(rows(CLIENT)).toEqual([
      "link:Bosh sahifa",
      "link:Ijodkorlar",
      "soon:Sevimlilar",
      "link:Buyurtmalar",
      "link:Xabarlar",
      "link:Sozlamalar",
      "external:Yordam",
      "signout:Chiqish",
    ]);
    expect(sidebarLinks(CLIENT).find((e) => e.kind === "link" && e.label === "Buyurtmalar")).toMatchObject({ href: "/dashboard/client" });
  });

  it("sends a creator's Bosh sahifa to their own cabinet and gives them no creator list and no Sevimlilar", () => {
    expect(rows(CREATOR)).toEqual(["link:Bosh sahifa", "link:Profil", "link:Xabarlar", "link:Sozlamalar", "external:Yordam", "signout:Chiqish"]);
    expect(sidebarLinks(CREATOR)[0]).toMatchObject({ href: "/dashboard/provider", exact: true });
    expect(sidebarLinks(CREATOR)).not.toContainEqual(expect.objectContaining({ href: "/search" }));
    expect(sidebarLinks(CREATOR).some((e) => e.kind === "soon")).toBe(false);
  });

  it("gives an admin the nine admin pages, Sozlamalar and Chiqish, and no inbox, Help or Premium-style extras", () => {
    const hrefs = sidebarLinks(ADMIN).flatMap((e) => (e.kind === "link" ? [e.href] : []));
    expect(hrefs).toEqual(["/admin", "/admin/users", "/admin/providers", "/admin/clients", "/admin/orders", "/admin/payments", "/admin/payouts", "/admin/reviews", "/admin/chats", "/settings"]);
    expect(rows(ADMIN).slice(-1)).toEqual(["signout:Chiqish"]);
    expect(sidebarLinks(ADMIN).some((e) => e.kind === "external" || e.kind === "soon")).toBe(false);
  });

  it("adds Adminlar and the admin statistics for the owner alone", () => {
    const hrefs = (v: { role: AppRole; isOwner?: boolean }) => sidebarLinks(v).flatMap((e) => (e.kind === "link" ? [e.href] : []));
    for (const page of ["/admin/admins", "/admin/activity"]) {
      expect(hrefs({ role: "ADMIN", isOwner: true })).toContain(page);
      expect(hrefs({ role: "ADMIN", isOwner: false })).not.toContain(page);
      expect(hrefs(ADMIN)).not.toContain(page);
      expect(hrefs({ role: "CLIENT", isOwner: true })).not.toContain(page);
    }
  });

  it("lights up only the very home page for Bosh sahifa and the admin overview", () => {
    expect(sidebarLinks(null)[0]).toMatchObject({ href: "/", exact: true });
    expect(sidebarLinks(ADMIN)[0]).toMatchObject({ href: "/admin", exact: true });
  });

  it("puts the unread count on Xabarlar only", () => {
    for (const v of [CLIENT, CREATOR]) {
      expect(sidebarLinks(v).filter((e) => e.kind === "link" && e.badge)).toEqual([expect.objectContaining({ href: "/messages", badge: "messages" })]);
    }
  });

  it("gives a row that is not built yet no address at all, so it cannot lead anywhere", () => {
    for (const v of [null, CLIENT]) {
      for (const e of sidebarLinks(v).filter((x) => x.kind === "soon")) expect(e).not.toHaveProperty("href");
    }
  });

  it("never links the creator list to a creator, or messages to an admin or a visitor, anywhere in the shell", () => {
    const side = (v: { role: AppRole } | null) => sidebarLinks(v).flatMap((e) => (e.kind === "link" ? [e.href] : []));
    const everywhere = (v: { role: AppRole } | null) => [...side(v), ...footerLinks(v).map((l) => l.href), ...(v ? accountMenuLinks(v).map((l) => l.href) : [])];
    expect(everywhere(CREATOR)).not.toContain("/search");
    expect(everywhere(ADMIN)).not.toContain("/messages");
    expect(everywhere(null)).not.toContain("/messages");
  });
});

describe("the footer", () => {
  it("keeps today's three links for a visitor, in today's order", () => {
    expect(footerLinks(null)).toEqual([
      { href: "/search", label: "Ijodkorlar" },
      { href: "/register?role=provider", label: "Ijodkor boʻlib qoʻshilish" },
      { href: "/register?role=client", label: "Buyurtma bermoqchiman" },
    ]);
  });

  it("gives a client Ijodkorlar, Kabinet and Xabarlar", () => {
    expect(labels(footerLinks(CLIENT))).toEqual(["Ijodkorlar", "Kabinet", "Xabarlar"]);
  });

  it("gives a creator Kabinet and Xabarlar", () => {
    expect(labels(footerLinks(CREATOR))).toEqual(["Kabinet", "Xabarlar"]);
  });

  it("gives an admin the admin area only", () => {
    expect(footerLinks(ADMIN)).toEqual([{ href: "/admin", label: "Admin" }]);
  });

  it("asks nobody who is signed in to sign up", () => {
    for (const viewer of [CLIENT, CREATOR, ADMIN]) {
      expect(footerLinks(viewer).filter((l) => l.href.startsWith("/register"))).toEqual([]);
    }
  });
});

describe("the role in words", () => {
  it("says it the way the sign-in tabs do", () => {
    expect(ROLE_LABEL).toEqual({ CLIENT: "Mijoz", PROVIDER: "Ijodkor", ADMIN: "Admin" });
  });
});

describe("isCurrentPath", () => {
  it("matches the page itself and the pages below it, not a longer name that merely starts the same", () => {
    expect(isCurrentPath("/dashboard/client", "/dashboard/client")).toBe(true);
    expect(isCurrentPath("/dashboard/client/orders", "/dashboard/client")).toBe(true);
    expect(isCurrentPath("/dashboard/clients", "/dashboard/client")).toBe(false);
    expect(isCurrentPath("/", "/messages")).toBe(false);
  });

  it("ignores a query string in the link, and asks for the very page with `exact`", () => {
    expect(isCurrentPath("/login", "/login?role=client")).toBe(true);
    expect(isCurrentPath("/admin/orders", "/admin", true)).toBe(false);
    expect(isCurrentPath("/admin", "/admin", true)).toBe(true);
  });

  it("keeps Suhbatlar lit on one chat's page, and not on a page that only starts the same", () => {
    expect(isCurrentPath("/admin/chats/abc123", "/admin/chats")).toBe(true);
    expect(isCurrentPath("/admin/chatsx", "/admin/chats")).toBe(false);
  });
});
