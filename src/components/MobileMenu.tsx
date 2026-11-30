"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useT } from "@/i18n/client";
import { isCurrentLink } from "@/lib/currentPath";
import type { NavEntry } from "@/lib/shellNav";

type Props = {
  /** Where a visitor can look: already in the reader's language. */
  links: (NavEntry & { icon: IconName })[];
  help: NavEntry;
  joinHref: string;
  signInHref: string;
  /** The language (while Russian is on) and colour-scheme rows. */
  children: ReactNode;
};

const ROW = "flex min-h-12 items-center gap-3 rounded-ctl px-3 font-semibold transition-colors duration-150 hover:bg-ink/5";

/**
 * The visitor's menu on a phone: a button, and a panel that slides in from the right. A native modal <dialog>, so the
 * focus stays inside, Escape closes it and the focus goes back to the button.
 */
export function MobileMenu({ links, help, joinHref, signInHref, children }: Props) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const search = useSearchParams();
  const view = search.get("view");

  const close = () => dialog.current?.close();
  // Wherever the visitor ends up (a link here, or the browser's Back button), the menu does not follow them.
  useEffect(() => close(), [pathname, search]);
  // The page under an open menu stays still.
  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
        className={buttonClasses({ variant: "ghost", size: "icon" })}
      >
        <Icon name="menu" size={26} />
        <span className="sr-only">{t("Menyu")}</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={t("Menyu")}
        onClose={() => setOpen(false)}
        // A press on the dimmed page beside the panel lands on the dialog itself.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="fixed inset-y-0 left-auto right-0 m-0 h-[100dvh] max-h-none w-[min(22rem,88vw)] max-w-none border-0 bg-paper p-0 text-left text-ink shadow-lift-lg backdrop:bg-media/50 open:flex open:animate-drawer-in"
      >
        <div className="flex w-full flex-col overflow-y-auto overscroll-contain p-4">
          <div className="flex justify-end">
            <button type="button" onClick={close} aria-label={t("Yopish")} className={buttonClasses({ variant: "ghost", size: "icon" })}>
              <Icon name="close" size={24} />
            </button>
          </div>
          <nav aria-label={t("Asosiy menyu")} className="mt-2 flex flex-col gap-1">
            {links.map((link) => (
              <Link key={link.href} href={link.href} onClick={close} aria-current={isCurrentLink(pathname, view, link.href) ? "page" : undefined} className={`${ROW} text-lg aria-[current=page]:bg-cobalt-tint aria-[current=page]:text-cobalt-dark`}>
                <Icon name={link.icon} size={22} className="text-cobalt-dark" />
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-1 border-t border-line pt-3">{children}</div>
          <div className="mt-auto flex flex-col gap-3 pt-6">
            <ButtonLink href={joinHref} onClick={close} size="lg">{t("Qoʻshilish")}</ButtonLink>
            <ButtonLink href={signInHref} onClick={close} size="lg" variant="secondary">{t("Kirish")}</ButtonLink>
            {/* Help is Telegram, outside the site: it opens in a new tab. */}
            <Link href={help.href} target="_blank" rel="noopener noreferrer" onClick={close} className="flex min-h-11 items-center justify-center rounded-ctl text-sm font-semibold text-ink-soft underline-offset-4 hover:underline">
              {help.label}
            </Link>
          </div>
        </div>
      </dialog>
    </div>
  );
}
