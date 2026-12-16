"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { hasSideMenu } from "@/lib/sideMenuPages";

// A public page in Russian has its own address (`/ru/search`), which the server sees as `/search`. Neither has the side
// menu, so the server and the browser agree.

/** Draws its children only on the pages that have the side menu. */
export function OnSideMenuPages({ children }: { children: ReactNode }) {
  return hasSideMenu(usePathname()) ? <>{children}</> : null;
}

/** The opposite: draws its children only on the pages without it (the top bar carries the logo there at every width). */
export function OffSideMenuPages({ children }: { children: ReactNode }) {
  return hasSideMenu(usePathname()) ? null : <>{children}</>;
}
