import Link from "next/link";

/**
 * The mark (three connected nodes that form a T) and the wordmark, as one link home. Drawn in the side menu, and in the top bar
 * where there is no side menu (the public pages) or it is a drawer (a phone). `wordmarkClassName` lets a place hide the words and keep the mark.
 */
export function Logo({ href, label, className = "", wordmarkClassName = "" }: { href: string; label: string; className?: string; wordmarkClassName?: string }) {
  return (
    <Link href={href} aria-label={label} className={`flex items-center gap-2.5 rounded-ctl ${className}`.trim()}>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
        <rect x="0.5" y="0.5" width="31" height="31" rx="10" fill="rgb(var(--c-cobalt))" stroke="rgb(var(--c-line) / var(--c-line-strong-a))" />
        <path d="M9 11.5h14M16 11.5V23" stroke="rgb(var(--c-cover-ink))" strokeWidth="3" strokeLinecap="round" />
        <circle cx="9" cy="11.5" r="2.8" fill="rgb(var(--c-saffron))" stroke="rgb(var(--c-cover-night))" strokeWidth="1.5" />
        <circle cx="23" cy="11.5" r="2.8" fill="rgb(var(--c-saffron))" stroke="rgb(var(--c-cover-night))" strokeWidth="1.5" />
        <circle cx="16" cy="23" r="2.8" fill="rgb(var(--c-saffron))" stroke="rgb(var(--c-cover-night))" strokeWidth="1.5" />
      </svg>
      <span className={`font-display text-xl font-bold tracking-tight ${wordmarkClassName}`.trim()}>
        tarmoq<span className="text-cobalt-dark">.uz</span>
      </span>
    </Link>
  );
}
