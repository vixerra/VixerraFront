import Link from "next/link";
import { ArrowRight, Volume2 } from "lucide-react";
import { getCloudflareModel } from "@/lib/cloudflare-models";
import { CREDIT_VALUE_USD, TIER_INFO, TIERS } from "@/lib/constants";
import { estimateImageCredits, estimateVideoCredits } from "@/lib/credit-estimate";
import { appHref } from "@/lib/hosts";
import { RESOLUTION_RANK, minTierForDuration } from "@/lib/tier-limits";
import { cn, formatCredits } from "@/lib/utils";

// The kie.ai trending models added 2026-12-19 (cloudflare-models.ts).
const VIDEO_IDS = ["pixverse/v7", "kling/4.5", "alibaba/happywan"] as const;
const IMAGE_IDS = ["google/nano-banana-3", "openai/gpt-image-2.6", "bytedance/seedream-5.5"] as const;

// The longest clip any plan can submit (TIER_INFO.maxDurationSeconds,
// enforced by the API too). Each card shows the shorter of that and the
// model's own max, so the slide never advertises a length nobody can buy.
const PLAN_CAP_SECONDS = Math.max(...TIERS.map((t) => TIER_INFO[t].maxDurationSeconds));
const CAP_TIER = minTierForDuration(PLAN_CAP_SECONDS);
// The plan whose monthly credits the "minutes a month" line is measured in.
const REFERENCE_TIER = "creator" as const;

function fieldOptions(id: string, key: string) {
  return getCloudflareModel(id)?.fields.find((f) => f.key === key);
}

function lowestResolution(id: string): string {
  const options = fieldOptions(id, "resolution")?.options ?? ["720p"];
  return [...options].sort((a, b) => (RESOLUTION_RANK[a] ?? 99) - (RESOLUTION_RANK[b] ?? 99))[0];
}

function topResolution(id: string): string {
  const options = fieldOptions(id, "resolution")?.options ?? ["720p"];
  return [...options].sort((a, b) => (RESOLUTION_RANK[b] ?? 0) - (RESOLUTION_RANK[a] ?? 0))[0];
}

const usd = (credits: number) => `$${(credits * CREDIT_VALUE_USD).toFixed(2)}`;

// Every figure comes from the same estimate the composer bills with, at the
// model's cheapest resolution, so the banner and the charge always agree.
const VIDEO_CARDS = VIDEO_IDS.map((id) => {
  const model = getCloudflareModel(id);
  const seconds = Math.min(fieldOptions(id, "duration")?.max ?? PLAN_CAP_SECONDS, PLAN_CAP_SECONDS);
  const resolution = lowestResolution(id);
  const credits = estimateVideoCredits(id, seconds, resolution, { hasAudio: true });
  const monthlyCredits = TIER_INFO[REFERENCE_TIER].monthlyCredits;
  const minutesPerMonth = Math.floor(monthlyCredits / credits) * seconds / 60;
  return {
    id,
    label: model?.label ?? id,
    provider: model?.provider ?? "",
    seconds,
    resolution,
    top: topResolution(id),
    credits,
    perSecond: credits / seconds,
    minutesPerMonth,
  };
  // Cheapest second first: the cards run different lengths, so the total
  // alone would crown the shortest clip rather than the best deal.
}).sort((a, b) => a.perSecond - b.perSecond);

const IMAGE_CARDS = IMAGE_IDS.map((id) => {
  const size = fieldOptions(id, "imageSize")?.options?.[0] ?? fieldOptions(id, "size")?.options?.[0];
  return {
    id,
    label: getCloudflareModel(id)?.label ?? id,
    credits: estimateImageCredits(id, { size }),
  };
});

const BEST = VIDEO_CARDS[0];

/**
 * The trending-models slide in the landing launch carousel: the three new
 * long-clip video models, sold on length for the money — a full plan-length
 * clip with sound and what it costs — plus the three new image models.
 */
export function TrendingModelsSlide() {
  return (
    <div className="relative isolate h-full overflow-hidden rounded-[28px] border border-line bg-surface-2 p-5 sm:p-10 lg:p-14">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 55% 60% at 85% 0%, rgb(168 148 239 / 0.16), transparent 70%), radial-gradient(ellipse 45% 50% at 0% 100%, rgb(200 255 80 / 0.08), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-brand px-2.5 py-1 text-caption font-black tracking-wide text-on-brand uppercase">
          Trending models
        </span>
        <span className="rounded-md border border-accent-hot-ink/40 px-2.5 py-1 text-caption font-black tracking-wide text-accent-hot-ink uppercase">
          Up to {PLAN_CAP_SECONDS}s · sound included
        </span>
      </div>

      <h3 className="mt-5 max-w-3xl text-[32px] leading-[0.98] font-black tracking-tight text-ink sm:text-5xl">
        More seconds.
        <span className="mt-1 block">
          <span className="mark-lime">Fewer credits.</span>
        </span>
      </h3>

      <p className="mt-4 max-w-2xl text-body text-muted">
        A full {BEST.seconds}-second clip with sound from {formatCredits(BEST.credits)} credits, about{" "}
        {usd(BEST.credits)}. That&apos;s ~{Math.round(BEST.minutesPerMonth)} minutes of video a month on
        the {TIER_INFO[REFERENCE_TIER].label} plan.
      </p>

      {/* Compact on phones, where the three stack: the big number shrinks and
          the per-second line goes, so the slide isn't two screens tall. */}
      <ul className="mt-6 grid gap-3 md:mt-8 md:grid-cols-3 md:gap-4">
        {VIDEO_CARDS.map((card) => (
          <li key={card.id}>
            <Link
              href={appHref(`/generate?model=${encodeURIComponent(card.id)}`)}
              prefetch={false}
              className={cn(
                "group flex h-full flex-col rounded-2xl border bg-surface-3/40 p-4 transition-[transform,border-color] md:p-5 hover:-translate-y-0.5",
                card === BEST ? "border-brand-ink/60" : "border-line hover:border-border-strong",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-ink">{card.label}</p>
                  <p className="text-caption text-muted">{card.provider}</p>
                </div>
                {card === BEST && (
                  <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-black tracking-wider text-on-brand uppercase">
                    Best value
                  </span>
                )}
              </div>

              <p className="mt-3 flex items-baseline gap-2 md:mt-5">
                <span className="text-[44px] leading-none md:text-[56px] font-black tracking-tight text-ink">
                  {card.seconds}s
                </span>
                <span className="inline-flex items-center gap-1 text-caption text-muted">
                  <Volume2 className="size-3.5" aria-hidden="true" />
                  with sound
                </span>
              </p>

              <p className="mt-2 text-body text-ink-soft md:mt-3">
                for <span className="font-black text-brand-ink">{formatCredits(card.credits)} credits</span>{" "}
                <span className="text-muted">≈ {usd(card.credits)}</span>
              </p>
              <p className="mt-1 hidden font-mono text-caption text-text-tertiary md:block">
                ~{card.perSecond.toFixed(1)} credits/sec · {card.resolution} · up to {card.top.replace(/k$/, "K")}
              </p>

              <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-caption md:pt-5 font-bold tracking-wide text-brand-ink uppercase">
                Try {card.label}
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-caption text-muted">
        <span className="font-mono tracking-wider text-text-tertiary uppercase">Also new · images</span>
        {IMAGE_CARDS.map((card) => (
          <Link
            key={card.id}
            href={appHref(`/generate?model=${encodeURIComponent(card.id)}`)}
            prefetch={false}
            className="rounded-full border border-line px-3 py-1 transition-colors hover:border-border-strong hover:text-ink"
          >
            {card.label} <span className="text-brand-ink">· {card.credits} credits</span>
          </Link>
        ))}
      </div>

      {CAP_TIER && (
        <p className="mt-5 text-[11px] text-text-tertiary">
          Clips over {TIER_INFO.starter.maxDurationSeconds}s on {TIER_INFO[CAP_TIER].label} and above; shorter clips cost less. Prices at
          each model&apos;s lowest resolution, {usd(1)} a credit.
        </p>
      )}
    </div>
  );
}
