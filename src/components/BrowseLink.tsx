"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { NavLink } from "@/components/ui/NavLink";
import { isCurrentLink } from "@/lib/currentPath";

/** A header link to the packages or the creators: the one for the view you are on is marked. */
export function BrowseLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const view = useSearchParams().get("view");
  return (
    <NavLink href={href} active={isCurrentLink(pathname, view, href)}>
      {label}
    </NavLink>
  );
}
