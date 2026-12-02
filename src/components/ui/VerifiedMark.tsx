/**
 * The blue seal with a tick that sits beside a creator's name: the team has approved this profile. Only drawn for an approved
 * profile (the same fact the "Tasdiqlangan" tag on a card states). `label` is that word in the reader's language; the seal is
 * a picture with a name, not decoration.
 */
export function VerifiedMark({ label, size = 26, className = "" }: { label: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label} className={`shrink-0 ${className}`.trim()}>
      <title>{label}</title>
      <path
        d="M12 2.8 14.4 4l2.7-.2 1.2 2.4 2.4 1.2-.2 2.7L21.7 12l-1.2 2.4.2 2.7-2.4 1.2-1.2 2.4-2.7-.2L12 21.2 9.6 20l-2.7.2-1.2-2.4-2.4-1.2.2-2.7L2.3 12 3.5 9.6l-.2-2.7 2.4-1.2 1.2-2.4 2.7.2Z"
        fill="rgb(var(--c-cobalt))"
      />
      <path d="m8.8 12.2 2.3 2.3 4.3-4.6" fill="none" stroke="rgb(var(--c-on-accent))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
