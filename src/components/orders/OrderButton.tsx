"use client";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { Button, type ButtonVariant } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { useT } from "@/i18n/client";
import { authHref } from "@/lib/authRole";

type Props = {
  serviceId: string;
  /** No one is signed in: pressing the button asks them to register as a client first. */
  visitor: boolean;
  variant?: ButtonVariant;
  className?: string;
  "aria-label"?: string;
};

/**
 * "Order" on a package. A signed-in client goes to the order form. A visitor gets a pop-up with the client sign-up, and
 * comes back to this package's order form afterwards. Until the page's scripts are ready (or when the link is opened in
 * a new tab) the button is a plain link to the same sign-up page.
 */
export function OrderButton({ serviceId, visitor, variant, className, "aria-label": ariaLabel }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const target = `/orders/new?service=${serviceId}`;
  const register = authHref("/register", "client", target);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  function ask(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setOpen(true);
  }

  return (
    <>
      <ButtonLink
        href={visitor ? register : target}
        variant={variant}
        className={className}
        aria-label={ariaLabel}
        {...(visitor ? { onClick: ask, "aria-haspopup": "dialog" as const } : {})}
      >
        {t("Buyurtma berish")}
      </ButtonLink>
      {open && (
        <dialog
          ref={dialog}
          aria-labelledby={titleId}
          onClose={() => setOpen(false)}
          // A press on the dimmed page around the box lands on the dialog itself.
          onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
          className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card border border-line-strong bg-surface p-0 text-left text-base font-normal text-ink shadow-lift-lg backdrop:bg-media/60"
        >
          <div className="flex flex-col gap-3 p-6">
            <h2 id={titleId} className="text-xl">{t("Buyurtma berish uchun roʻyxatdan oʻting")}</h2>
            <p className="text-ink-soft">{t("Mijoz hisobi bir daqiqada ochiladi. Keyin shu paket buyurtmasiga qaytasiz.")}</p>
            <ButtonLink href={register} size="lg" className="mt-2 w-full !whitespace-normal !px-4 py-2 text-center">{t("Mijoz sifatida roʻyxatdan oʻtish")}</ButtonLink>
            <p className="text-center text-ink-soft">
              {t("Hisobingiz bormi?")} <ButtonLink href={authHref("/login", "client", target)} variant="link" className="inline-flex min-h-11 items-center">{t("Kiring")}</ButtonLink>
            </p>
            <Button variant="ghost" onClick={() => dialog.current?.close()}>{t("Yopish")}</Button>
          </div>
        </dialog>
      )}
    </>
  );
}
