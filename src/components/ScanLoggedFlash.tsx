"use client";

// Compact "Logged" confirmation in the centre of the screen after every scan the server accepted.
// Mounted once in the screens layout; any screen calls flashLogged() after a successful scan.
// - Company theme: the app's card surface and text colours, with a green border and green check.
// - In fast: fully shown (pill in, check drawn, text in) within 0.3 s.
// - How long it stays follows the pace of scanning: a single scan shows for 1.2 s; scans coming back to back
//   shorten it to match the gap between them (never under 0.45 s), so it never lags behind a fast scanner.
//   Every animation step is a percentage of --logged-duration (globals.css), so they all scale together.
// - A new scan while it is showing restarts it (new key); never blocks clicks or the scanner (pointer-events: none).
// - Visual only: each screen already announces the result to screen readers (scan log / live region).

import { useEffect, useRef, useState, type CSSProperties } from "react";

const EVENT = "velza:scan-logged";
/** Display time for a single scan, and the shortest it gets when scanning fast. */
const SLOW_MS = 1200;
const FAST_MS = 450;
/** Fraction of the gap between two scans the popup stays up when scanning fast. */
const PACE = 0.75;

/** Show the "Logged" popup. Call only after the server confirmed the scan was recorded. */
export function flashLogged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** How long to show the popup, given the time since the previous one (null = first scan). */
export function loggedDuration(gapMs: number | null): number {
  if (gapMs === null) return SLOW_MS;
  return Math.round(Math.min(SLOW_MS, Math.max(FAST_MS, gapMs * PACE)));
}

export function ScanLoggedFlash() {
  const [shown, setShown] = useState<{ key: number; ms: number } | null>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      const now = performance.now();
      const ms = loggedDuration(last.current === null ? null : now - last.current);
      last.current = now;
      setShown((s) => ({ key: (s?.key ?? 0) + 1, ms }));
      clearTimeout(timer);
      timer = setTimeout(() => setShown(null), ms);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      clearTimeout(timer);
    };
  }, []);

  if (!shown) return null;
  return (
    <div
      key={shown.key}
      aria-hidden="true"
      data-testid="scan-logged"
      data-duration={shown.ms}
      style={{ "--logged-duration": `${shown.ms}ms` } as CSSProperties}
      className="logged-root pointer-events-none fixed inset-0 z-[80] flex items-center justify-center p-4 print:hidden"
    >
      {/* Dark dim + light blur behind the popup so it stands out. */}
      <div className="animate-logged-backdrop absolute inset-0 bg-black/60 backdrop-blur-[3px]" />

      <div className="relative">
        {/* Green ripple ring behind the pill. */}
        <span className="animate-logged-ripple absolute inset-0 rounded-full border-2 border-success" />

        {/* Fixed 120 × 40 px on every screen size. */}
        <div className="animate-logged relative flex h-10 w-[120px] items-center justify-center gap-2 overflow-hidden rounded-full border-2 border-success bg-surface text-foreground shadow-[0_8px_28px_-6px_rgba(34,197,94,0.55)]">
          {/* Subtle shine sweeping across the pill. */}
          <span className="animate-logged-shine absolute inset-y-0 -left-1/2 w-1/2 skew-x-[-20deg] bg-gradient-to-r from-transparent via-success/20 to-transparent" />

          <svg viewBox="0 0 52 52" className="relative size-5 shrink-0 text-success" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
            <circle className="animate-logged-circle" cx="26" cy="26" r="23" strokeWidth="5" pathLength={1} transform="rotate(-90 26 26)" />
            <path className="animate-logged-tick" d="M15 27 L23 35 L38 18" strokeWidth="6" pathLength={1} />
          </svg>
          <span className="animate-logged-text relative text-[15px] font-bold leading-none tracking-tight">Logged</span>
        </div>
      </div>
    </div>
  );
}
