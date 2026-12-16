// Which pages have the side menu: the ones a signed-in person works in. Everything else (the home page, the search, a creator's
// page, the sign-in and password pages, the privacy text, a missing page) is drawn without it. A new public page therefore
// gets no menu by default; a new workspace section has to be added here.
const WORKSPACE = ["/admin", "/checkout", "/dashboard", "/messages", "/notifications", "/orders", "/settings"];

/** True when the page at this address has the side menu (and, below the wide layout, the "Menyu" button that opens it). */
export function hasSideMenu(pathname: string): boolean {
  return WORKSPACE.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}
