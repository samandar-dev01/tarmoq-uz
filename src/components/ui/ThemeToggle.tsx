"use client";
import { useSyncExternalStore } from "react";
import { buttonClasses } from "./Button";
import { Icon } from "./Icon";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/dictionary";
import { otherTheme, parseTheme, themeCookie, type Theme } from "@/lib/themePure";

// The name says what a press will do. Sun in the dark scheme (go light), moon in the light one (go dark).
const LABEL: Record<Theme, string> = { dark: tk("Yorugʻ rejimga oʻtish"), light: tk("Qorongʻi rejimga oʻtish") };

/** The page is the truth: another of these buttons, or another tab and a refresh, may have changed it. */
const watchTheme = (changed: () => void) => {
  const watch = new MutationObserver(changed);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => watch.disconnect();
};

/**
 * The colour-scheme button (in the header, and in the phone menu). `initial` is what the server already painted (from the
 * `theme` cookie), so the first render matches the HTML and nothing is guessed in an effect. A press flips `data-theme`
 * on <html> and remembers it in the cookie at once: no navigation, no refresh.
 */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const theme = useSyncExternalStore(watchTheme, () => parseTheme(document.documentElement.dataset.theme), () => initial);
  const t = useT();
  const label = t(LABEL[theme]);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = otherTheme(parseTheme(document.documentElement.dataset.theme));
        document.documentElement.dataset.theme = next;
        document.cookie = themeCookie(next);
      }}
      className={buttonClasses({ variant: "ghost", size: "icon" })}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}
