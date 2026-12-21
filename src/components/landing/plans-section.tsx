"use client";

import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Reveal } from "@/components/marketing/reveal";
import { PlanBonusBanner, PlanFeatureList } from "@/components/pricing/plan-feature-list";
import { PlanReassurance } from "@/components/pricing/plan-reassurance";
import {
  BillingIntervalProvider,
  BillingIntervalToggle,
  PlanCardPrice,
  intervalFor,
  useBillingInterval,
} from "@/components/pricing/billing-interval";
import { LAUNCH_OFFER_BUTTON_CLASS, LaunchOfferMeter } from "@/components/landing/launch-offer";
import { useLaunchOffer } from "@/hooks/use-launch-offer";
import { useMe } from "@/hooks/use-me";
import { LAUNCH_OFFER, PAID_TIERS, TIER_INFO, type Tier } from "@/lib/constants";
import { COMPETITORS, ENTRY_TIER, formatListPrice } from "@/lib/competitor-pricing";
import { subscribeHref } from "@/lib/hosts";
import { cn, formatCredits } from "@/lib/utils";

const POPULAR_TIER: Tier = "creator";
// The entry plan is the one the hero and the price check sell, so its card
// gets its own flag too. Outlined rather than filled, so it doesn't compete
// with the popular badge for the same glance. While the launch offer runs
// (see launch-offer.tsx) its plan wears the offer instead.
const ENTRY_BADGE = "Best way to start";
// The card shows its monthly grant as its own amber line, so the matching
// bullet is dropped from the list; the rest is capped so three cards of
// different lengths still line up, with the remainder on /pricing.
const FEATURES_SHOWN = 7;
const isGrantBullet = (feature: string) => /credits \/ month$/.test(feature);

const TAGLINES: Record<Tier, string> = {
  free: "",
  starter: "Every model, for your first projects.",
  creator: "The full creator suite, from idea to post.",
  studio: "4K, API access and seats for a team.",
};

const RIVAL_ENTRY_PRICES = COMPETITORS.map(
  (c) => `${c.name} ${formatListPrice(c.entryPriceMonthly)}`,
).join(" · ");

export function PlansSection() {
  return (
    <BillingIntervalProvider initial="annual">
      <Plans />
    </BillingIntervalProvider>
  );
}

function Plans() {
  const { data: user } = useMe();
  const signedIn = Boolean(user);
  const offer = useLaunchOffer();
  const gridInterval = useBillingInterval();

  return (
    <section id="plans" className="relative scroll-mt-16 border-t border-line py-20 sm:py-28">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-brand/40 shadow-glow-md"
        aria-hidden="true"
      />
      <div className="container-page">
        <Reveal className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-ink/25 bg-brand/10 px-3 py-1 text-caption font-semibold tracking-wide text-brand-ink uppercase">
            <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
            Subscribe
          </span>
          <h2 className="mt-5 text-heading text-ink sm:text-5xl">Pick a plan, create today</h2>
          <p className="mt-4 text-body text-muted">
            Every plan opens every model. Pay monthly, or yearly with up to two months free — switch
            or cancel whenever you like.
          </p>
          <BillingIntervalToggle className="mt-8" />
        </Reveal>

        <div className="mt-16 grid items-stretch gap-6 lg:grid-cols-3">
          {PAID_TIERS.map((tier, index) => {
            const info = TIER_INFO[tier];
            const isPopular = tier === POPULAR_TIER;
            const isEntry = tier === ENTRY_TIER;
            const isOffer = tier === LAUNCH_OFFER.tier && !offer.soldOut;
            const bullets = info.features.filter((f) => !isGrantBullet(f));
            const shown = bullets.slice(0, FEATURES_SHOWN);
            const hidden = bullets.length - shown.length;
            return (
              <Reveal key={tier} delayMs={index * 100} className="h-full">
                <div
                  className={cn(
                    "relative flex h-full flex-col rounded-2xl border bg-surface-2 p-6 sm:p-8 transition-[border-color,box-shadow,transform] duration-500 ease-out",
                    isPopular
                      ? "border-brand-ink/50 shadow-glow-md lg:-translate-y-4"
                      : isOffer
                        ? "border-accent-hot-ink/50 shadow-glow-hot-md"
                        : isEntry
                          ? "border-brand-ink/30 shadow-card hover:border-brand-ink/50"
                          : "border-line shadow-card hover:border-border-strong",
                  )}
                >
                  {isOffer && (
                    <span
                      className="pointer-events-none absolute -inset-px rounded-2xl ring-1 ring-accent-hot-ink/70 motion-safe:animate-pulse"
                      aria-hidden="true"
                    />
                  )}
                  {isPopular && (
                    <span className="font-display absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-brand px-3.5 py-1 text-caption font-bold tracking-wide whitespace-nowrap text-on-brand uppercase shadow-glow-sm">
                      Most popular
                    </span>
                  )}
                  {isOffer && !isPopular ? (
                    <span className="font-display absolute -top-3.5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-accent-hot-strong px-3.5 py-1 text-caption font-bold tracking-wide whitespace-nowrap text-white uppercase shadow-glow-hot-sm">
                      <span className="size-1.5 rounded-full bg-white motion-safe:animate-status-pulse" aria-hidden="true" />
                      Launch offer
                      {offer.remaining !== null && ` · ${offer.remaining} left`}
                    </span>
                  ) : (
                    isEntry &&
                    !isPopular && (
                      <span className="font-display absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full border border-brand-ink/50 bg-surface-2 px-3.5 py-1 text-caption font-bold tracking-wide whitespace-nowrap text-brand-ink uppercase">
                        {ENTRY_BADGE}
                      </span>
                    )
                  )}

                  <h3 className="text-feature-title text-ink">{info.label}</h3>
                  <p className="mt-1 text-body-sm text-muted">{TAGLINES[tier]}</p>

                  <PlanCardPrice
                    tier={tier}
                    className="mt-6"
                    priceClassName="font-display text-5xl font-bold tracking-tight text-ink"
                    suffixClassName="text-body-sm text-muted"
                  />
                  {isEntry && (
                    <p className="mt-2 text-caption text-text-tertiary">
                      Entry plans elsewhere: {RIVAL_ENTRY_PRICES}
                    </p>
                  )}
                  {isOffer && <LaunchOfferMeter className="mt-4" />}

                  <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-accent-amber-ink/20 bg-accent-amber/5 px-3.5 py-2.5">
                    <Zap className="size-4 shrink-0 text-accent-amber-ink" aria-hidden="true" />
                    <span className="font-display text-label font-semibold text-accent-amber-ink">
                      {formatCredits(info.monthlyCredits - (info.bonusCredits ?? 0))} credits
                    </span>
                    <span className="text-caption text-muted">every month</span>
                  </div>
                  {info.bonusCredits ? (
                    <PlanBonusBanner
                      credits={info.bonusCredits}
                      baseCredits={info.monthlyCredits - info.bonusCredits}
                      className="mt-3"
                    />
                  ) : null}

                  {/* Creator's is the only yellow button: Starter wears the
                      launch badge's violet outline, Studio the plain grey. */}
                  <Link
                    href={subscribeHref(tier, signedIn, null, intervalFor(tier, gridInterval))}
                    prefetch={false}
                    className={buttonVariants({
                      variant: isPopular ? "accent" : "secondary",
                      className: cn("mt-6 w-full", tier === LAUNCH_OFFER.tier && LAUNCH_OFFER_BUTTON_CLASS),
                    })}
                  >
                    Subscribe to {info.label}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>

                  <PlanFeatureList
                    features={shown}
                    note={info.featuresNote}
                    className="mt-7 flex-1"
                  />
                  {hidden > 0 && (
                    <Link
                      href="/pricing"
                      className="mt-4 w-fit text-caption text-muted transition-colors hover:text-ink"
                    >
                      + {hidden} more on the pricing page
                    </Link>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>

        <PlanReassurance className="mt-8" />

        <Reveal className="mt-10">
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-dashed border-line px-6 py-5 text-center sm:flex-row sm:text-left">
            <p className="text-body-sm text-muted">
              <span className="font-medium text-ink">Not ready to subscribe?</span> See what the
              models make first — the gallery is open, no account needed.
            </p>
            <Link
              href="/gallery"
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Browse the gallery
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
