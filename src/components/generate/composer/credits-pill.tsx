"use client";

import { useState } from "react";
import { Loader2, Sparkles, Zap } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { UpgradeDialog } from "@/components/upgrade/upgrade-dialog";
import { cn } from "@/lib/utils";

/**
 * Doubles as the form's submit control — the credit cost IS the call to
 * action.
 *
 * The button itself only has room for the number, which on its own reads as
 * a mystery figure, so the unit, the money equivalent and the resulting
 * balance live in a tooltip. It's the app's own Tooltip rather than a native
 * `title` for the same reason DisabledPillHint uses one (see pill.tsx):
 * everything else floating in this composer is styled UI, and a browser
 * tooltip in the middle of it isn't.
 */
export function CreditsSubmitPill({
  credits,
  loading,
  disabled,
  balance,
  blockedReason,
  incompleteReason,
  fullWidth,
  hideTooltip,
  hideCost,
  className,
}: {
  credits: number;
  loading?: boolean;
  disabled?: boolean;
  /** Current credit balance, when known — used to refuse a generation the
   * user can't pay for before it costs them a round-trip and a 402 toast. */
  balance?: number;
  /** Why this generation can't be submitted as configured (e.g. a resolution
   * above the plan's cap). Shown in place of the cost and blocks submit. */
  blockedReason?: string;
  /** Why the form isn't ready yet (no prompt, no image, conflicting inputs) —
   * something the user fixes on this screen, not by paying. Disables submit
   * with the reason as its hint, and never turns into the "Upgrade plan" link:
   * routing a Studio subscriber with an empty prompt to billing told them
   * their plan was the problem. */
  incompleteReason?: string;
  /** Panel-footer variant: spans its container as a big labeled "Generate"
   * button instead of the compact number-only pill. */
  fullWidth?: boolean;
  /** Drop the hover tooltip, leaving just the button. For surfaces that
   * already state the cost on the button face and don't want the money
   * breakdown on top of it — the preset studio, where the whole point is
   * one uncluttered action. The caller then owns surfacing `blockedReason`
   * itself, since the tooltip was the only place it appeared; `aria-label`
   * still carries the full hint either way. */
  hideTooltip?: boolean;
  /** Show "Generate" with no figure, for a form whose price isn't known
   *  until something is added (the influencer Motion tab, before its clip). */
  hideCost?: boolean;
  className?: string;
}) {
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const unaffordable = balance !== undefined && credits > balance;
  const unit = `credit${credits === 1 ? "" : "s"}`;
  // A promotional run (the first AI influencer portrait) — said as "Free",
  // not "0 credits".
  const free = credits === 0;

  const hint = blockedReason
    ? blockedReason
    : unaffordable
      ? `Not enough credits — this costs ~${credits} ${unit} and you have ${balance}. Top up or upgrade to continue.`
      : incompleteReason
        ? incompleteReason
        : free
          ? "Generate — free, no credits used."
          : balance !== undefined
          ? `Generate — costs ~${credits} ${unit}, leaving ${balance - credits}.`
          : `Generate — costs ~${credits} ${unit}.`;

  const blocked = Boolean(blockedReason) || unaffordable;

  const shape = cn(
    "inline-flex shrink-0 items-center gap-2 bg-brand text-label font-semibold text-on-brand shadow-glow-sm",
    fullWidth ? "w-full justify-center rounded-xl px-4 py-3" : "rounded-full px-3.5 py-2",
    "transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-px hover:scale-[1.02] hover:shadow-glow-md active:translate-y-0 active:scale-[0.98]",
  );

  // Hitting a limit mid-idea is the moment someone is readiest to pay, and a
  // greyed-out button sold nothing: the way out lived in a hover tooltip,
  // which a phone never shows. So a blocked control becomes the way out —
  // billing — with the reason spelled out under it rather than on hover.
  // It opens the plans right here (UpgradeDialog), one click from Stripe,
  // instead of leaving the idea behind for the billing page.
  if (blocked && !loading) {
    return (
      <div className={cn("flex flex-col gap-2", fullWidth ? "w-full" : "items-center")}>
        <button
          type="button"
          onClick={() => setUpgradeOpen(true)}
          aria-label={hint}
          className={cn(shape, className)}
        >
          <Zap className="size-4" aria-hidden="true" />
          {blockedReason ? "Upgrade plan" : "Get more credits"}
        </button>
        {/* hideTooltip callers already print blockedReason themselves. */}
        {!hideTooltip && <p className="text-center text-caption text-muted">{hint}</p>}
        <UpgradeDialog
          open={upgradeOpen}
          onOpenChange={setUpgradeOpen}
          reason={hint}
          kind={blockedReason ? "plan" : "credits"}
        />
      </div>
    );
  }

  const control = (
    // A disabled button fires no pointer events, so the tooltip's hover
    // target has to be the wrapper — same pattern as DisabledPillHint. With
    // no tooltip to hover there's nothing to focus either, so the span drops
    // out of the tab order rather than sitting there as a dead stop.
    <span
      className={cn("inline-flex shrink-0", fullWidth && "w-full")}
      tabIndex={hideTooltip ? undefined : 0}
    >
        <button
          type="submit"
          disabled={disabled || loading || blocked || Boolean(incompleteReason)}
          aria-label={hint}
          className={cn(
            shape,
            "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none disabled:hover:scale-100",
            className,
          )}
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="size-4" aria-hidden="true" />
          )}
          {fullWidth ? (
            <>
              Generate
              {!hideCost && (
                <span className="font-normal text-on-brand/70">
                  · {free ? "Free" : `${credits} ${unit}`}
                </span>
              )}
            </>
          ) : hideCost ? (
            "Generate"
          ) : free ? (
            "Free"
          ) : (
            credits
          )}
        </button>
    </span>
  );

  if (hideTooltip) return control;
  const withTooltip = <Tooltip content={hint}>{control}</Tooltip>;
  // Spelled out under the button like a blocked reason, since a phone never
  // shows the tooltip and a dead Generate needs its explanation visible.
  if (!incompleteReason || loading) return withTooltip;
  return (
    <div className={cn("flex flex-col gap-2", fullWidth ? "w-full" : "items-center")}>
      {withTooltip}
      <p className="text-center text-caption text-muted">{incompleteReason}</p>
    </div>
  );
}
