import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

// WithRail is a server component: call it as a function with the viewer, the language and the featured list stood in for.
const viewer: { current: { role: "CLIENT" | "PROVIDER" | "ADMIN" } | null } = { current: null };
const row = (id: string, slug: string, name: string) => ({ id, slug, category: { name: "Videografiya", nameRu: null }, ratingAvg: 0, ratingCount: 0, user: { id: `u-${id}`, name, avatarUpdatedAt: null } });
const featured = [row("1", "a-one", "A One"), row("2", "b-two", "B Two"), row("3", "c-three", "C Three"), row("4", "d-four", "D Four")];

vi.mock("@/lib/auth", async () => {
  const role = await import("@/lib/authRole");
  return { getCurrentUser: async () => viewer.current, canBrowseCreators: role.canBrowseCreators };
});
vi.mock("@/i18n/server", () => ({ getLocale: async () => "uz" }));
vi.mock("@/lib/publicCache", () => ({ getFeaturedProviders: async () => featured }));

const { WithRail } = await import("@/components/shell/WithRail");

const PAGE = "the page itself";

/** Every string and link address found in what the component returned. */
function collect(node: unknown, out: { text: string[]; hrefs: string[] } = { text: [], hrefs: [] }) {
  if (typeof node === "string") out.text.push(node);
  else if (Array.isArray(node)) node.forEach((n) => collect(n, out));
  else if (node && typeof node === "object" && "props" in node) {
    const props = (node as ReactElement<{ children?: unknown; href?: string }>).props;
    if (typeof props.href === "string") out.hrefs.push(props.href);
    collect(props.children, out);
  }
  return out;
}

describe("WithRail (the panel on the right of a page)", () => {
  beforeEach(() => {
    viewer.current = null;
  });

  it("gives a creator the page itself, with no wrapper and no panel", async () => {
    viewer.current = { role: "PROVIDER" };
    const out = (await WithRail({ children: PAGE })) as ReactElement<{ children: unknown }>;
    expect(out.props.children).toBe(PAGE); // a bare fragment around the children: no grid, no empty column
    expect(collect(out).hrefs).toEqual([]);
  });

  it("gives an admin the page itself too", async () => {
    viewer.current = { role: "ADMIN" };
    const out = (await WithRail({ children: PAGE })) as ReactElement<{ children: unknown }>;
    expect(out.props.children).toBe(PAGE);
    expect(collect(out).hrefs).toEqual([]);
  });

  it.each([null, { role: "CLIENT" as const }])("gives %j the page and the panel, which starts an order and lists the top creators", async (who) => {
    viewer.current = who;
    const out = await WithRail({ children: PAGE });
    const { text, hrefs } = collect(out);
    expect(text).toContain(PAGE);
    expect(text).toContain("Tez buyurtma");
    expect(text).toContain("Top ijodkorlar");
    expect(hrefs).toContain("/search"); // the order button and "Barchasi" both go to the creator list
    expect(hrefs.filter((h) => h.startsWith("/providers/"))).toHaveLength(3); // three rows, not all four
  });

  it("can leave out the quick-order card (a creator's page) and still lists the top creators", async () => {
    viewer.current = { role: "CLIENT" };
    const { text, hrefs } = collect(await WithRail({ children: PAGE, quickOrder: false }));
    expect(text).not.toContain("Tez buyurtma");
    expect(text).toContain("Top ijodkorlar");
    expect(hrefs.filter((h) => h.startsWith("/providers/"))).toHaveLength(3);
  });

  it("leaves out the creator whose page it is", async () => {
    viewer.current = { role: "CLIENT" };
    const out = await WithRail({ children: PAGE, exclude: "a-one" });
    const hrefs = collect(out).hrefs.filter((h) => h.startsWith("/providers/"));
    expect(hrefs).toHaveLength(3);
    expect(hrefs.some((h) => h.includes("a-one"))).toBe(false);
  });
});
