"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Zap, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UpgradeDialog } from "@/components/upgrade/upgrade-dialog";
import { useMe } from "@/hooks/use-me";
import { useUsage } from "@/hooks/use-credits";
import { formatCredits } from "@/lib/utils";

/** At or under this, the next video may not fit. */
export const LOW_CREDITS = 100;
const DISMISS_KEY = "vixlens:low-credits-dismissed";

/**
 * Warns before the balance runs out instead of at the Generate button, where
 * it used to be the first sign: by then the prompt is written and the idea
 * is stalled. The way out opens the same plans as the composer's
 * (UpgradeDialog). Hidden on the billing page, which is already that, and
 * in a team workspace, where the credits are the owner's to buy. Dismissed
 * for the session.
 */
export function LowCreditsBanner() {
  const pathname = usePathname();
  const { data: me } = useMe();
  const { data: usage } = useUsage();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (!me || !usage || dismissed) return null;
  if (pathname.startsWith("/settings/billing")) return null;
  if (usage.workspace_role && usage.workspace_role !== "owner") return null;
  const balance = usage.credit_balance;
  if (balance > LOW_CREDITS) return null;
  // The generate page has its own "Pick a plan" banner for this one case.
  if (balance <= 0 && me.effectiveTier === "free" && pathname.startsWith("/generate")) return null;

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Blocked storage: dismissed for this page view only.
    }
  }

  const empty = balance <= 0;
  const reason = empty
    ? "You're out of credits. Pick a plan or top up to keep generating."
    : `Only ${formatCredits(balance)} credits left — top up or upgrade so your next generation doesn't stop halfway through an idea.`;

  return (
    <div
      role="status"
      className="mb-6 flex items-center gap-3 rounded-xl border border-accent-amber-ink/40 bg-accent-amber/10 p-3 sm:p-4"
    >
      <Zap className="size-5 shrink-0 text-accent-amber-ink" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-body-sm text-ink">
        <span className="font-semibold">
          {empty ? "You're out of credits." : `Only ${formatCredits(balance)} credits left.`}
        </span>{" "}
        <span className="hidden text-muted sm:inline">
          {empty ? "Pick a plan or top up to keep generating." : "Top up or upgrade before your next video."}
        </span>
      </p>
      <Button size="sm" variant="accent" className="shrink-0" onClick={() => setOpen(true)}>
        Get credits
      </Button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="shrink-0 rounded-full p-1.5 text-muted transition-colors hover:bg-ink/5 hover:text-ink"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <UpgradeDialog open={open} onOpenChange={setOpen} reason={reason} kind="credits" />
    </div>
  );
}
