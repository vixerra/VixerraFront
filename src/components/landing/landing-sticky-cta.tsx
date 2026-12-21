"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gift, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { LaunchOfferStickyBar } from "@/components/landing/launch-offer";
import { useLaunchOffer } from "@/hooks/use-launch-offer";
import { PLAN_BONUS_CREDITS } from "@/lib/constants";
import { formatCredits } from "@/lib/utils";

const DISMISS_KEY = "vixlens:plans-bar-dismissed";

/**
 * The landing page's call to action once the hero has scrolled away — on a
 * phone the header's "Get started" is hidden below 400px, so without this
 * the page had no visible way to the plans for most of its length.
 *
 * While Starter's launch offer has places left it is that offer's bar
 * (LaunchOfferStickyBar); after, this plainer bar pointing at the plans and
 * the Creator/Studio bonus. Same rules as the offer's: hidden over the plans
 * section, gone for the session once dismissed.
 */
export function LandingStickyCta() {
  const { soldOut } = useLaunchOffer();
  return soldOut ? <PlansStickyBar /> : <LaunchOfferStickyBar />;
}

function PlansStickyBar() {
  const [pastHero, setPastHero] = useState(false);
  const [covered, setCovered] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const plans = document.getElementById("plans");
    if (!plans) return;
    const observer = new IntersectionObserver(([entry]) => setCovered(entry.isIntersecting), {
      threshold: 0,
      rootMargin: "0px 0px -30% 0px",
    });
    observer.observe(plans);
    return () => observer.disconnect();
  }, []);

  if (dismissed || !pastHero || covered) return null;

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Blocked storage: dismissed for this page view only.
    }
  }

  return (
    <div className="animate-fade-up fixed right-20 bottom-5 left-4 z-40 sm:right-auto sm:left-1/2 sm:w-max sm:-translate-x-1/2">
      <div className="flex items-center gap-3 rounded-full border border-brand-ink/40 bg-surface-2/95 py-2 pr-2 pl-4 shadow-floating">
        <Gift className="size-4 shrink-0 text-accent-hot-ink" aria-hidden="true" />
        <p className="min-w-0 truncate text-caption text-muted sm:text-body-sm">
          <span className="font-semibold text-ink">+{formatCredits(PLAN_BONUS_CREDITS)} bonus credits</span>
          <span className="hidden sm:inline"> every month on Creator and Studio</span>
        </p>
        <Link
          href="#plans"
          className={buttonVariants({ variant: "accent", size: "sm", className: "shrink-0" })}
        >
          See plans
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded-full p-1.5 text-muted transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
