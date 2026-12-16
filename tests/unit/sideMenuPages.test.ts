import { describe, expect, it } from "vitest";
import { hasSideMenu } from "@/lib/sideMenuPages";

describe("hasSideMenu", () => {
  it("is true in the workspace, on a section and everything under it", () => {
    for (const path of ["/admin", "/admin/chats/1", "/checkout/1", "/dashboard/client", "/dashboard/provider/profile/wizard", "/messages", "/messages/1", "/notifications", "/orders", "/orders/new", "/settings"]) {
      expect(hasSideMenu(path), path).toBe(true);
    }
  });

  it("is false on every public page, in both languages, and on a missing page", () => {
    for (const path of ["/", "/search", "/providers/jasur-karimov", "/ru", "/ru/search", "/ru/providers/jasur-karimov", "/login", "/register", "/forgot", "/reset", "/verify", "/maxfiylik", "/forbidden", "/nothing-here"]) {
      expect(hasSideMenu(path), path).toBe(false);
    }
  });

  it("does not take a longer word for a section", () => {
    expect(hasSideMenu("/ordersomething")).toBe(false);
  });
});
