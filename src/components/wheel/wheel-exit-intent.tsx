"use client";

import { useEffect, useState } from "react";
import { GiftWheelDialog } from "@/components/wheel/gift-wheel";
import { useWheel } from "@/hooks/use-wheel";

const SHOWN_KEY = "vixlens:wheel-exit-shown";
/** Asked at most once in this long, however often they come back. */
const QUIET_MS = 3 * 24 * 3600_000;
/** Not before they have had a look: leaving in the first seconds is a bounce. */
const ARM_AFTER_MS = 8000;

function recentlyShown() {
  try {
    const at = Number(localStorage.getItem(SHOWN_KEY));
    return Number.isFinite(at) && Date.now() - at < QUIET_MS;
  } catch {
    return false;
  }
}

function markShown() {
  try {
    localStorage.setItem(SHOWN_KEY, String(Date.now()));
  } catch {
    // Blocked storage: it may be offered again on the next visit.
  }
}

/**
 * Offers the gift wheel once to someone about to leave the landing page who
 * hasn't spun yet — a visitor is asked to sign up to spin, which is the
 * point. "About to leave" is the pointer heading out of the top of the
 * window on desktop, and a fast scroll back up to the address bar on a
 * phone after reading a good way down. Never over another dialog, never
 * twice in three days.
 */
export function WheelExitIntent() {
  const { data: wheel } = useWheel();
  const [open, setOpen] = useState(false);
  const eligible = Boolean(wheel && !wheel.spin);

  useEffect(() => {
    if (!eligible || recentlyShown()) return;
    const armedAt = Date.now() + ARM_AFTER_MS;
    let fired = false;

    const fire = () => {
      if (fired || Date.now() < armedAt) return;
      if (document.querySelector('[role="dialog"]')) return;
      fired = true;
      markShown();
      setOpen(true);
    };

    const onMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget && e.clientY <= 0) fire();
    };

    // Touch: a quick flick back toward the top after reading past the hero.
    let deepest = 0;
    let last = { y: window.scrollY, t: performance.now() };
    const onScroll = () => {
      const y = window.scrollY;
      const t = performance.now();
      deepest = Math.max(deepest, y);
      const fastUp = last.y - y > window.innerHeight * 0.8 && t - last.t < 600;
      if (fastUp && deepest > window.innerHeight * 1.5 && y < window.innerHeight) fire();
      if (t - last.t > 600 || y > last.y) last = { y, t };
    };

    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch) window.addEventListener("scroll", onScroll, { passive: true });
    else document.addEventListener("mouseout", onMouseOut);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onMouseOut);
    };
  }, [eligible]);

  if (!wheel) return null;
  return <GiftWheelDialog open={open} onOpenChange={setOpen} title="Before you go — spin for a gift" />;
}
