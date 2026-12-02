"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

// The side menu is always on the page. From the `xl` width it is a column on the left; below that it is a drawer that slides in
// over the page. These pieces share one "is the drawer open" switch: the button in the top bar opens it, and the frame, the
// close button and the dimmed page behind it read it. Server components draw what is inside (Sidebar.tsx); they are passed
// in as children, so nothing inside the drawer is drawn in the browser just because the drawer is.

const DESKTOP = "(min-width: 1280px)";

type Drawer = { open: boolean; setOpen: (open: boolean) => void; opener: React.RefObject<HTMLButtonElement | null> };
const DrawerContext = createContext<Drawer | null>(null);
function useDrawer(): Drawer {
  const drawer = useContext(DrawerContext);
  if (!drawer) throw new Error("The drawer pieces must sit inside <DrawerProvider>.");
  return drawer;
}

export function DrawerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const pathname = usePathname();
  const wasOpen = useRef(false);

  // A new page closes the drawer.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) {
      // Closing hands the keyboard back to the button that opened it (not on first load, and not when it was never open).
      if (wasOpen.current) opener.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // Growing the window to the wide layout turns the drawer into the plain column: nothing is left to close or to lock.
    const wide = window.matchMedia(DESKTOP);
    const onWide = () => wide.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    // The page behind does not scroll while the drawer is over it.
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      document.documentElement.style.overflow = before;
    };
  }, [open]);

  return <DrawerContext.Provider value={{ open, setOpen, opener }}>{children}</DrawerContext.Provider>;
}

/** The button in the top bar that opens the drawer. Only drawn below the `xl` width. */
export function DrawerButton({ label }: { label: string }) {
  const { open, setOpen, opener } = useDrawer();
  return (
    <button
      ref={opener}
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls="app-sidebar"
      onClick={() => setOpen(true)}
      className={buttonClasses({ variant: "ghost", size: "icon", className: "shrink-0 xl:hidden" })}
    >
      <Icon name="menu" />
    </button>
  );
}

/** The cross inside the drawer. Only drawn below the `xl` width. */
export function DrawerClose({ label }: { label: string }) {
  const { setOpen } = useDrawer();
  return (
    <button type="button" data-drawer-close="" aria-label={label} onClick={() => setOpen(false)} className={buttonClasses({ variant: "ghost", size: "icon", className: "shrink-0 xl:hidden" })}>
      <Icon name="close" />
    </button>
  );
}

/**
 * The side menu's frame: a fixed drawer below `xl` (out of sight, and out of the tab order, until opened), a sticky column from
 * `xl` up. Pressing any link inside it closes the drawer, even a link to the page you are already on.
 */
export function SidebarFrame({ label, children }: { label: string; children: ReactNode }) {
  const { open, setOpen } = useDrawer();
  const frame = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // Opening puts the keyboard on the cross, so Tab stays inside the drawer (the page behind is inert, see ShellColumn).
    // This works because the open drawer is visible at once (see the classes below): a hidden thing cannot take focus.
    if (open) frame.current?.querySelector<HTMLElement>("[data-drawer-close]")?.focus();
  }, [open]);
  return (
    <>
      <div aria-hidden="true" onClick={() => setOpen(false)} className={`fixed inset-0 z-[45] bg-media/60 transition-opacity duration-200 xl:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside
        ref={frame}
        id="app-sidebar"
        aria-label={label}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setOpen(false);
        }}
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-surface duration-200 ease-snap xl:visible xl:sticky xl:top-0 xl:h-screen xl:w-64 xl:max-w-none xl:shrink-0 xl:translate-x-0 ${
          // The transition used is the one of the state being moved INTO: opening slides only (so the drawer is visible, and can
          // take focus, from the first moment); closing keeps it visible until it has slid out, then hides it from Tab and readers.
          open
            ? "visible translate-x-0 shadow-lift-lg [transition-property:transform]"
            : "invisible -translate-x-full [transition-property:transform,visibility]"
        }`}
      >
        {children}
      </aside>
    </>
  );
}

/** Everything to the right of the side menu. While the drawer is open the page behind it cannot be reached with Tab or a screen reader. */
export function ShellColumn({ children }: { children: ReactNode }) {
  const { open } = useDrawer();
  return (
    <div inert={open} className="flex min-h-screen min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}
