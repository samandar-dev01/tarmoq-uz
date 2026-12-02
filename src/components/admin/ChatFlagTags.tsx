import { FLAG_LABEL, type ChatFlag } from "@/lib/chatFlags";
import { tagClasses } from "@/components/ui/Card";

/** A person's role in the admin's own words (Uzbek), for the chat pages. */
export const ROLE_WORD: Record<string, string> = { CLIENT: "mijoz", PROVIDER: "ijodkor", ADMIN: "admin" };

const ORDER = Object.keys(FLAG_LABEL) as ChatFlag[];

/**
 * One small tag for each kind of thing found in a chat or a message (the words come from FLAG_LABEL). A link alone is a
 * quiet grey tag; every other kind is warm, because those are the ones that may mean a payment off the site.
 */
export function FlagTags({ flags }: { flags: readonly string[] }) {
  const shown = ORDER.filter((f) => flags.includes(f));
  if (shown.length === 0) return null;
  return (
    <>
      {shown.map((f) => (
        <span key={f} className={tagClasses(f === "link" ? "paper" : "saffron")}>{FLAG_LABEL[f]}</span>
      ))}
    </>
  );
}
