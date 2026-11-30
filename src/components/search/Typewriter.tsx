"use client";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";

const START_MS = 2400; // the field's own placeholder, before the first example
const TYPE_MS = 70;
const HOLD_MS = 1600;
const ERASE_MS = 35;
const GAP_MS = 350;

type Step = { phrase: number; length: number; erasing: boolean };

/**
 * Example searches typed over the empty search field: type, pause, erase, next. Drawn on top of the field (it takes no
 * click and no keystroke, and screen readers hear only the field's own placeholder). It is mounted only while the field
 * is idle, so each time it starts again from the placeholder.
 */
export function Typewriter({ still, phrases }: { still: string; phrases: readonly string[] }) {
  const t = useT();
  // Null while the placeholder itself is showing.
  const [step, setStep] = useState<Step | null>(null);
  const phrase = step ? (phrases[step.phrase % phrases.length] ?? "") : "";

  useEffect(() => {
    let wait = START_MS;
    let next: Step = { phrase: 0, length: 1, erasing: false };
    if (step) {
      const full = step.length >= phrase.length;
      if (!step.erasing) {
        wait = full ? HOLD_MS : TYPE_MS;
        next = full ? { ...step, length: step.length - 1, erasing: true } : { ...step, length: step.length + 1 };
      } else {
        wait = step.length === 0 ? GAP_MS : ERASE_MS;
        next = step.length === 0 ? { phrase: step.phrase + 1, length: 1, erasing: false } : { ...step, length: step.length - 1 };
      }
    }
    const timer = setTimeout(() => setStep(next), wait);
    return () => clearTimeout(timer);
  }, [step, phrase]);

  return (
    <span aria-hidden="true" data-typewriter className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-3 text-base text-ink-mute sm:text-lg">
      {step ? (
        <span className="truncate">
          <span data-typed>{t("Masalan, {example}", { example: phrase.slice(0, step.length) })}</span>
          <span className="ml-px inline-block h-[1.15em] w-0.5 translate-y-[0.2em] animate-caret bg-cobalt" />
        </span>
      ) : (
        <span className="truncate">{still}</span>
      )}
    </span>
  );
}
