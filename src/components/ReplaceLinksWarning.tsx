"use client";
import { usePathname } from "next/navigation";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Container } from "@/components/ui/Container";
import { useT } from "@/i18n/client";
import { PORTFOLIO_MAX_MB } from "@/lib/portfolioPure";

const DASHBOARD = "/dashboard/provider";
const WIZARD = "/dashboard/provider/profile/wizard";

type Props = {
  /** A profile not yet sent for review has one more thing to do after uploading. */
  draft: boolean;
  /** Whether clients can see the profile, so the old links, today. */
  live: boolean;
  /** Photographers may put up a photo instead of a video. */
  allowPhoto: boolean;
};

/**
 * Shown to a creator whose portfolio is still links. The steps are spelled out where the creator lands after signing in
 * and on the editor itself; every other page has the short form with the way there.
 */
export function ReplaceLinksWarning({ draft, live, allowPhoto }: Props) {
  const path = usePathname();
  const t = useT();
  const onEditor = path === WIZARD;
  const full = onEditor || path === DASHBOARD;
  const max = { max: PORTFOLIO_MAX_MB };
  return (
    <section aria-labelledby="replace-links" data-testid="replace-links-warning" className="border-b-4 border-pomegranate bg-pomegranate-tint">
      <Container pad="none" className="py-4">
        <p id="replace-links" className="text-lg font-extrabold text-pomegranate-deep">
          {allowPhoto ? t("Muhim: portfoliongizdagi havolalarni video yoki rasmga almashtiring!") : t("Muhim: portfoliongizdagi havolalarni videoga almashtiring!")}
        </p>
        {full && (
          <>
            <p className="mt-1 font-semibold">
              {t("Tarmoqda portfolio endi havola bilan emas, yuklangan fayl bilan koʻrsatiladi.")}
              {live && ` ${t("Eski havolalaringiz hozircha koʻrinib turibdi.")}`}
            </p>
            <ol className="mt-3 list-decimal space-y-1 pl-5">
              <li>{onEditor ? t("Shu sahifada «Portfolio» qadamini oching.") : t("Pastdagi «Portfolio qadamini ochish» tugmasini bosing.")}</li>
              <li>
                {allowPhoto
                  ? t("«Video yoki rasm yuklash» tugmasini bosib, faylni tanlang. Video: MP4, MOV yoki WebM, eng koʻpi {max} MB.", max)
                  : t("«Video yuklash» tugmasini bosib, videongizni tanlang: MP4, MOV yoki WebM, eng koʻpi {max} MB.", max)}
              </li>
              <li>{t("«Fayl yuklandi.» yozuvi chiqquncha sahifani yopmang.")}</li>
              <li>{draft ? t("Keyin profilingizni tekshiruvga yuboring.") : t("Tayyor: yangi fayl havolalaringiz oʻrnini oladi.")}</li>
            </ol>
            <p className="mt-3 text-sm">{t("Video {max} MB dan katta boʻlsa, qisqaroq video tanlang yoki montaj dasturida 720p sifatda qayta saqlang.", max)}</p>
            <p className="mt-1 text-sm">{t("Unda telefon raqami, Telegram nomi yoki boshqa aloqa maʼlumoti boʻlmasin.")}</p>
          </>
        )}
        {!onEditor && (
          <ButtonLink href={`${WIZARD}?step=4`} variant="danger" size="sm" className="mt-3">
            {t("Portfolio qadamini ochish")}
          </ButtonLink>
        )}
      </Container>
    </section>
  );
}
