"use client";

import Link from "next/link";
import { Check, Coins, Gift, Lock, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { buttonVariants } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { useUsage } from "@/hooks/use-credits";
import { RECHARGE_PACKS, TIER_INFO, TIERS, type Tier } from "@/lib/constants";
import { formatMoney } from "@/lib/currency";
import { cn, formatCredits } from "@/lib/utils";

/** The plan this dialog leads with: the one most people should pick. */
const RECOMMENDED: Tier = "creator";

/** Straight to Stripe for `tier`, billed monthly like the price shown here. */
function checkoutHref(tier: Tier) {
  return `/settings/billing?plan=${tier}&interval=monthly`;
}

/** Where the one-off credit packs are bought. */
export const RECHARGE_HREF = "/settings/billing#recharge";

function PlanOption({ tier, recommended }: { tier: Tier; recommended: boolean }) {
  const info = TIER_INFO[tier];
  return (
    <div
      className={cn(
        "relative flex flex-col rounded-xl border p-4",
        recommended ? "border-brand-ink/60 bg-brand/10" : "border-border bg-surface-2",
      )}
    >
      {recommended && (
        <span className="absolute -top-2.5 left-4 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold tracking-wide text-on-brand uppercase">
          Most popular
        </span>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-label font-semibold text-ink">{info.label}</p>
        <p className="text-label text-ink">
          <span className="font-semibold">
            {formatMoney(info.priceMonthly, { maximumFractionDigits: Number.isInteger(info.priceMonthly) ? 0 : 2 })}
          </span>
          <span className="text-muted">/mo</span>
        </p>
      </div>
      <ul className="mt-2 space-y-1 text-caption text-muted">
        <li className="flex items-center gap-1.5">
          <Check className="size-3.5 shrink-0 text-brand-ink" aria-hidden="true" />
          {formatCredits(info.monthlyCredits)} credits every month
        </li>
        {info.bonusCredits ? (
          <li className="flex items-center gap-1.5 font-semibold text-accent-hot-ink">
            <Gift className="size-3.5 shrink-0" aria-hidden="true" />
            incl. +{formatCredits(info.bonusCredits)} bonus credits
          </li>
        ) : null}
        <li className="flex items-center gap-1.5">
          <Check className="size-3.5 shrink-0 text-brand-ink" aria-hidden="true" />
          Up to {info.maxResolution}, {info.maxDurationSeconds}s clips
        </li>
      </ul>
      <Link
        href={checkoutHref(tier)}
        prefetch={false}
        className={buttonVariants({
          variant: recommended ? "accent" : "secondary",
          size: "sm",
          className: "mt-3 w-full",
        })}
      >
        Get {info.label}
      </Link>
    </div>
  );
}

/**
 * The composer's way out of a limit: shown when a generation costs more
 * credits than the balance, or asks for something the plan doesn't include.
 * It puts the plans above the current one, and the one-off packs, right
 * where the limit was hit, so paying is one click to Stripe instead of a
 * trip to the billing page to find them.
 */
export function UpgradeDialog({
  open,
  onOpenChange,
  reason,
  kind,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What was blocked, said as it was under the button. */
  reason: string;
  /** "plan": the plan doesn't allow it. "credits": the balance is short. */
  kind: "plan" | "credits";
}) {
  const { data: me } = useMe();
  const { data: usage } = useUsage();

  // A team member spends the owner's pool: buying a plan of their own
  // wouldn't change what they can do here.
  const teamMember = Boolean(usage?.workspace_role && usage.workspace_role !== "owner");
  const current = (me?.effectiveTier ?? "free") as Tier;
  const above = TIERS.filter((t) => t !== "free" && TIERS.indexOf(t) > TIERS.indexOf(current));
  // A plan limit is only lifted by a bigger plan; a short balance also by a pack.
  const showPacks = kind === "credits" && current !== "free";

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={kind === "plan" ? "Unlock this with a bigger plan" : "Get more credits to generate this"}
      description={reason}
      className="max-w-lg"
    >
      {teamMember ? (
        <p className="text-body-sm text-muted">
          You&apos;re creating in a team workspace, which runs on the owner&apos;s credits. Ask them for a
          bigger allowance or plan.
        </p>
      ) : (
        <div className="space-y-4">
          {above.length > 0 && (
            <div className={cn("grid gap-3", above.length > 1 && "sm:grid-cols-2")}>
              {above
                // Two cards fit a phone; Studio follows Creator when there is room.
                .slice(-2)
                .map((tier) => (
                  <PlanOption key={tier} tier={tier} recommended={tier === RECOMMENDED || above.length === 1} />
                ))}
            </div>
          )}

          {showPacks && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-4">
              <div className="flex items-center gap-3">
                <Coins className="size-5 shrink-0 text-accent-amber-ink" aria-hidden="true" />
                <div>
                  <p className="text-label font-semibold text-ink">Or top up once</p>
                  <p className="text-caption text-muted">
                    From {formatCredits(RECHARGE_PACKS[0].credits)} credits for{" "}
                    {formatMoney(RECHARGE_PACKS[0].priceUsd)}. They never expire.
                  </p>
                </div>
              </div>
              <Link
                href={RECHARGE_HREF}
                prefetch={false}
                className={buttonVariants({ variant: above.length ? "secondary" : "accent", size: "sm" })}
              >
                Buy credits
              </Link>
            </div>
          )}

          {above.length === 0 && !showPacks && (
            <p className="flex items-center gap-2 text-body-sm text-muted">
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              You&apos;re on the biggest plan already: pick a shorter length or a lower resolution.
            </p>
          )}

          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-caption text-muted">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="size-3.5 text-brand-ink" aria-hidden="true" />
              Secure payment by Stripe
            </span>
            <span aria-hidden="true">·</span>
            <span>Cancel anytime</span>
            <span aria-hidden="true">·</span>
            <span>Credits added right after payment</span>
          </p>
        </div>
      )}
    </Modal>
  );
}
