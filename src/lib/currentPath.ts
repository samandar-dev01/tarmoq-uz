import { stripLocalePrefix } from "../i18n/paths";

/**
 * Whether `href` is the page you are on (or a page below it). `exact` asks for the very page. A query string in `href` is ignored.
 * The language prefix of a Russian address is not part of the page's name: `/ru/search` and `/search` are the same page. (The server
 * sees the page's real path after the proxy's rewrite, the browser sees the address bar's `/ru/search`; comparing without the
 * prefix gives both the same answer, so the first render in the browser matches the HTML.)
 */
export function isCurrentPath(pathname: string, href: string, exact = false): boolean {
  const path = stripLocalePrefix(href.split("?")[0]!);
  const here = stripLocalePrefix(pathname);
  return exact ? here === path : here === path || here.startsWith(`${path}/`);
}

/**
 * `isCurrentPath` for the shell's links, two of which lead to the same page seen two ways: the search page lists
 * packages, or, with `?view=creators`, the creators. `view` is the page's own `view` parameter.
 */
export function isCurrentLink(pathname: string, view: string | null | undefined, href: string): boolean {
  const [path, query] = href.split("?");
  if (stripLocalePrefix(path!) !== "/search") return isCurrentPath(pathname, href);
  return stripLocalePrefix(pathname) === "/search" && (new URLSearchParams(query).get("view") ?? "") === (view ?? "");
}
