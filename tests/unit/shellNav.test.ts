import { describe, expect, it } from "vitest";
import { isCurrentLink, isCurrentPath } from "@/lib/currentPath";
import { accountMenuLinks, footerLinks, headerLinks, ROLE_LABEL } from "@/lib/shellNav";
import type { AppRole } from "@/lib/token";

// What the app shell offers to each kind of visitor: the header's plain links, the account menu, the footer.

const labels = (links: { label: string }[]) => links.map((l) => l.label);
const CLIENT = { role: "CLIENT" as const };
const CREATOR = { role: "PROVIDER" as const };
const ADMIN = { role: "ADMIN" as const };

describe("the account menu", () => {
  it("gives a client the cabinet, messages, the packages and the creators, each to its own place", () => {
    expect(accountMenuLinks(CLIENT)).toEqual([
      { href: "/dashboard/client", label: "Kabinet" },
      { href: "/messages", label: "Xabarlar" },
      { href: "/search", label: "Xizmatlar" },
      { href: "/search?view=creators", label: "Ijodkorlar" },
    ]);
  });

  it("gives a creator the cabinet and messages, never the creator list", () => {
    expect(accountMenuLinks(CREATOR)).toEqual([
      { href: "/dashboard/provider", label: "Kabinet" },
      { href: "/messages", label: "Xabarlar" },
    ]);
  });

  it("gives an admin the admin area, the packages and the creators, and no messages", () => {
    expect(accountMenuLinks(ADMIN)).toEqual([
      { href: "/admin", label: "Admin" },
      { href: "/search", label: "Xizmatlar" },
      { href: "/search?view=creators", label: "Ijodkorlar" },
    ]);
  });
});

describe("the header's plain links", () => {
  it("lets a visitor see the packages and the creators only (signing in and joining are written by the header)", () => {
    expect(headerLinks(null)).toEqual([
      { href: "/search", label: "Xizmatlar" },
      { href: "/search?view=creators", label: "Ijodkorlar" },
    ]);
  });

  it("is both and messages for a client, messages only for a creator, both for an admin", () => {
    expect(labels(headerLinks(CLIENT))).toEqual(["Xizmatlar", "Ijodkorlar", "Xabarlar"]);
    expect(labels(headerLinks(CREATOR))).toEqual(["Xabarlar"]);
    expect(labels(headerLinks(ADMIN))).toEqual(["Xizmatlar", "Ijodkorlar"]);
  });

  it("never links the creator list to a creator, or messages to an admin or a visitor, anywhere in the shell", () => {
    const everywhere = (v: { role: AppRole } | null) => [...headerLinks(v), ...footerLinks(v), ...(v ? accountMenuLinks(v) : [])].map((l) => l.href);
    expect(everywhere(CREATOR).filter((href) => href.startsWith("/search"))).toEqual([]);
    expect(everywhere(ADMIN)).not.toContain("/messages");
    expect(everywhere(null)).not.toContain("/messages");
  });
});

describe("the footer", () => {
  it("offers a visitor the two ways to look and the two ways to join", () => {
    expect(footerLinks(null)).toEqual([
      { href: "/search", label: "Xizmatlar" },
      { href: "/search?view=creators", label: "Ijodkorlar" },
      { href: "/register?role=provider", label: "Ijodkor boʻlib qoʻshilish" },
      { href: "/register?role=client", label: "Buyurtma bermoqchiman" },
    ]);
  });

  it("gives a client Xizmatlar, Ijodkorlar, Kabinet and Xabarlar", () => {
    expect(labels(footerLinks(CLIENT))).toEqual(["Xizmatlar", "Ijodkorlar", "Kabinet", "Xabarlar"]);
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

describe("isCurrentLink", () => {
  it("marks the packages or the creators by the view, in either language, and other links by their path", () => {
    expect(isCurrentLink("/search", null, "/search")).toBe(true);
    expect(isCurrentLink("/search", "creators", "/search")).toBe(false);
    expect(isCurrentLink("/search", "creators", "/search?view=creators")).toBe(true);
    expect(isCurrentLink("/ru/search", null, "/ru/search")).toBe(true);
    expect(isCurrentLink("/", null, "/search")).toBe(false);
    expect(isCurrentLink("/messages/abc", null, "/messages")).toBe(true);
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
});
