// DUPLIQUÉ dans aiVideo-backend/src/lib/constants.ts (et son miroir Deno
// supabase/functions/api/lib/constants.ts) — garder synchronisé.
import { MOTION_COMPOSER_MODELS } from "@/lib/motion-models";
import { CLOUDFLARE_MODELS } from "@/lib/cloudflare-models";

// The selling price of one credit, and the figure shown next to a credit
// amount (e.g. "this generation costs ~$2.31"). The packs charge exactly
// this. The plans no longer do since the 2026-10-15 repricing: Starter is
// $0.01 at its $10 list price ($0.006 during the launch offer), Creator
// $0.0096, Studio $0.0089. The rule kept from then on: a dearer plan never
// sells a credit for more than a cheaper one.
//
// It is ALSO the base credit-estimate.ts prices generations from: a credit
// may buy CREDIT_VALUE_USD × (1 - TARGET_GROSS_MARGIN) = $0.006 of provider
// compute on video, or $0.0035 on images (they carry a steeper 65% margin).
// The margin therefore rides on every generation. Until 2026-08-30 it
// worked the other way round — generations were priced at cost (1 credit =
// $0.01 of compute) and the margin came from tiers granting fewer credits
// than their price would buy. Flat 1,000/2,500/5,000 grants inverted that
// (they'd hand out more compute than they cost), so the markup moved to the
// generation side, where it also scales with how much a user actually
// generates. See the "Plan Tarifaire Créateur" pricing artifact for the
// underlying provider cost table.
export const CREDIT_VALUE_USD = 0.01;

export const TIERS = ["free", "starter", "creator", "studio"] as const;
export type Tier = (typeof TIERS)[number];

/**
 * The Free plan was retired on 2026-10-15: Starter is the way in, and
 * generating needs a paid plan. "free" stays a tier because it is still what
 * an account without a subscription is, and accounts that signed up before
 * this date keep their one-time Free credits (watermarked) until they run
 * out. Twin of the API's constant, which is the one that decides.
 */
export const FREE_PLAN_RETIRED_AT = "2026-10-16T00:00:00Z";

/** Plans the pricing page sells. Free is no longer one of them. */
export const PAID_TIERS = ["starter", "creator", "studio"] as const satisfies readonly Tier[];
export type PaidTier = (typeof PAID_TIERS)[number];

export const BILLING_INTERVALS = ["monthly", "annual"] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

// One disclosure per plan card. Every "~N" figure in a card is computed at the
// cheapest settings the credits can be spent on, because that is the most the
// plan can produce. That caveat used to sit inline in the bullets themselves
// ("(720p)", "(fast models)"), where it read as a cap on the plan rather than
// as the floor price the number was computed at. It now lives in a single info
// bubble under the list (PlanFeatureList, frontend side), so a bullet carries
// its number and nothing else.
const ESTIMATES_NOTE =
  "Estimates. Unless a line says otherwise, every figure above is what these " +
  "credits buy at each model's cheapest settings — 480p for video, and the " +
  "fast image models. Higher resolutions and the quality image models cost " +
  "more per generation, so the same credits stretch proportionally less far.";

/**
 * AI influencer generations each plan gets free every calendar month (UTC).
 * Twin of the API's FREE_INFLUENCER_PORTRAITS, which is the one that
 * decides; this copy only writes the plan cards. Free (legacy accounts only)
 * has a single free one, once ever, and its card doesn't advertise it.
 */
export const FREE_INFLUENCER_PORTRAITS: Record<Tier, number> = {
  free: 1,
  starter: 4,
  creator: 8,
  studio: 16,
};
const influencerFeature = (tier: Tier) =>
  `${FREE_INFLUENCER_PORTRAITS[tier]} free AI influencer generations / month`;

/**
 * Bonus credits on Creator and Studio (2026-12-19), every month, on top of
 * the plan's base grant. Counted in their monthlyCredits; bonusCredits and
 * BONUS_FEATURE are how the cards show it.
 */
export const PLAN_BONUS_CREDITS = 300;
export const BONUS_FEATURE = `+${PLAN_BONUS_CREDITS} bonus credits / month`;

// The 7-day Wan 3.0 Unlimited line on the Creator and Studio cards, and the
// tooltip on its badge. UNLIMITED_PROMO below describes the terms; the API's
// copy is what enforces them.
export const UNLIMITED_FEATURE = "Wan 3.0 — 7-day unlimited";
export const UNLIMITED_TOOLTIP =
  "Generate unlimited Wan 3.0 videos for your first 7 days in Relax mode. " +
  "Creator: up to 5 videos a day at 720p or 10 at 480p, 5s each. " +
  "Studio: up to 4 videos a day at 1080p, 8 at 720p or 16 at 480p (5s each), clips up to 15s.";

/**
 * Grok is switched off on the Free plan for now (2026-10-12). Twin of
 * GROK_OFF_ON_FREE in the API's lib/constants.ts, which is the one that
 * matters: it refuses the models, and the composer's lock follows the
 * tier_info the API sends (isModelLocked in lib/tier-limits.ts). This copy
 * only decides the Free card's copy and where the Free composer opens. Flip
 * both back to false together.
 */
export const GROK_OFF_ON_FREE = true;

const GROK_MODELS = [
  "xai/grok-imagine-image",
  "xai/grok-imagine-image-quality",
  "xai/grok-imagine-video",
  "xai/grok-imagine-video-1.5-preview",
] as const;

// Apart from blockedModels, what the Free grant can make is decided by its
// credits, inside Free's 480p / 5s caps. What Free makes carries the Vixlens
// watermark (TIER_INFO.watermark).
const ESTIMATES_NOTE_FREE = GROK_OFF_ON_FREE
  ? "Estimates. Images are counted with the fast image models. Every model " +
    "but Grok is open; the credits are the only limit."
  : "Estimates. Images are counted with the fast image models, videos with " +
    "the cheapest video model at this plan's 480p cap. Every model is open; " +
    "the credits are the only limit.";

export const TIER_INFO: Record<
  Tier,
  {
    label: string;
    priceMonthly: number;
    /** The size of a plan grant. Granted every calendar month when
     *  renewsMonthly is true, once ever when it isn't. */
    monthlyCredits: number;
    /** The part of monthlyCredits sold as a bonus on the plan cards
     *  ("2,500 credits + 300 bonus"). Already counted in monthlyCredits,
     *  which is what every grant pays out. */
    bonusCredits?: number;
    /**
     * Whether monthlyCredits is granted again every calendar month.
     *
     * Free is a one-time welcome grant, not an allowance: 10 credits when
     * the account is created, never refilled. rolloverMonths is not
     * consulted at all when this is false — credits that never come back
     * must not be taken away either, so the grant simply never expires.
     * See ensurePlanGrant in the API's lib/credits.ts.
     */
    renewsMonthly: boolean;
    maxResolution: string;
    maxDurationSeconds: number;
    concurrentGenerations: number;
    // Extra months a monthly grant stays spendable after the month it was
    // granted in — 0 = expires at month end, 1 = "1-month rollover".
    rolloverMonths: number;
    commercialLicense: boolean;
    seats: number;
    priorityQueue: boolean;
    apiAccess: boolean;
    /**
     * Marketing studio, editing studio, and publishing to linked social
     * accounts - the three tools the Creator card sells as one step up the
     * ladder.
     *
     * One flag rather than three because they are priced as one step; split
     * it the day they stop being. Every gate reads this and nothing else:
     * the /studio and /editor routes and the publish button on the frontend,
     * and the connect/publish endpoints in routes/social.ts on the API side.
     * Before it existed the three were advertised on two plans and open to
     * all four.
     */
    creatorSuite: boolean;
    /** Models this plan can't run at all, whatever its credits. The API's
     *  copy is what counts: lib/generations.ts there refuses them, and the
     *  composer locks the list the API sends in tier_info. */
    blockedModels: readonly string[];
    /**
     * Whether this plan's results carry the Vixlens watermark, centered, on
     * screen and in the downloaded file (Free only, since 2026-09-27).
     *
     * Frontend-only, and so is the watermark: the API stores and serves every
     * result clean, and lib/watermark.ts draws the mark in the browser — see
     * the header there for what that does and doesn't protect. That is why
     * the API's copy of TIER_INFO has no such field.
     */
    watermark: boolean;
    features: string[];
    /** One disclosure for the whole card, see ESTIMATES_NOTE. */
    featuresNote: string;
  }
> = {
  // Credits recalibrated 2026-08-30: every plan sells credits at a flat
  // CREDIT_VALUE_USD ($0.01) — $5.99 → 600, $24 → 2,500, $49 → 5,000 — and
  // the margin now comes from generation pricing instead (credit-estimate.ts
  // bills video at a 55% gross margin over real provider cost (Seedance 2.5
  // at 50%), images at
  // 65% — video was 50% until 2026-09-14, 60% until 2026-10-08 and 40%
  // until 2026-10-24, images 55% until 2026-09-14).
  // Spending a plan's credits in full on video therefore costs us 45% of its
  // price: ~55% gross, ~44-47% net of the ~2.9%+$0.30 Stripe fee and the ~5%
  // storage/support/hosting overhead — above the 40% net floor the v2
  // pricing was built around (Wan 3.0 sells at its own fixed rate, 60% gross). That is the video-only worst
  // case: images bill at a 65% gross margin (~54-56% net), so an image-heavy
  // user is the comfortable one. maxResolution/maxDurationSeconds/
  // concurrentGenerations/priorityQueue/apiAccess are enforced
  // server-side (see aiVideo-backend's generations.ts).
  free: {
    label: "Free",
    priceMonthly: 0,
    // 10 since 2026-09-27 (was 50, then 20 and 30 on 2026-09-13, then 20
    // from 2026-09-14). Existing accounts keep the grant they were issued: it
    // is a one-time row, written when the account first reads its balance,
    // and nothing re-issues it. 10 no longer buys a clip at Free's 5s cap on
    // any model (the cheapest, Grok 1.5 at 480p, is 15 credits for 5s), so
    // the video line below is a 3s clip (9 credits). With Grok off (see
    // GROK_OFF_ON_FREE) no video fits at all: the cheapest left is Seedance
    // 2.0 Mini at 13 credits for 4s, so the line goes.
    monthlyCredits: 10,
    renewsMonthly: false,
    maxResolution: "480p",
    maxDurationSeconds: 5,
    concurrentGenerations: 1,
    // Unused on this plan: renewsMonthly is false, so the grant is issued
    // with no expiry at all and there is nothing to roll over.
    rolloverMonths: 0,
    commercialLicense: false,
    seats: 1,
    priorityQueue: false,
    creatorSuite: false,
    watermark: true,
    apiAccess: false,
    blockedModels: GROK_OFF_ON_FREE ? GROK_MODELS : [],
    features: [
      "10 one-time credits, no monthly refill",
      "1 image",
      ...(GROK_OFF_ON_FREE ? [] : ["or 1 Grok video (3s, 480p)"]),
      "Credits never expire",
      "Vixlens watermark on results",
      "Standard queue",
    ],
    featuresNote: ESTIMATES_NOTE_FREE,
  },
  starter: {
    label: "Starter",
    // $10 / 1,000 since 2026-10-15 (was $5.99 / 600). The first
    // LAUNCH_OFFER.places subscribers pay LAUNCH_OFFER.priceMonthly instead,
    // for as long as they stay subscribed.
    priceMonthly: 10,
    monthlyCredits: 1000,
    renewsMonthly: true,
    maxResolution: "1080p",
    maxDurationSeconds: 20,
    concurrentGenerations: 2,
    rolloverMonths: 0,
    commercialLicense: true,
    seats: 1,
    priorityQueue: false,
    creatorSuite: false,
    watermark: false,
    apiAccess: false,
    blockedModels: [],
    features: [
      "1,000 credits / month",
      influencerFeature("starter"),
      "~333 images",
      "~47s Seedance 2.0 video",
      "~35s Seedance 2.5 video",
      "~50s Wan 3.0 video (720p)",
      "Add credits as needed",
      "Up to 1080p",
      "No watermark",
      "Commercial license",
      "Standard queue",
    ],
    featuresNote: ESTIMATES_NOTE,
  },
  creator: {
    label: "Creator",
    priceMonthly: 24,
    // 2,500 + PLAN_BONUS_CREDITS since 2026-12-19.
    monthlyCredits: 2500 + PLAN_BONUS_CREDITS,
    bonusCredits: PLAN_BONUS_CREDITS,
    renewsMonthly: true,
    maxResolution: "1080p",
    // 60s since 2026-12-19 (was 30), for the long-take models (PixVerse V7,
    // Kling 4.5, HappyWan). Credits are billed per second, so a longer clip
    // only costs more credits; each model keeps its own max.
    maxDurationSeconds: 60,
    concurrentGenerations: 3,
    rolloverMonths: 1,
    commercialLicense: true,
    seats: 1,
    priorityQueue: true,
    creatorSuite: true,
    watermark: false,
    apiAccess: false,
    blockedModels: [],
    features: [
      "2,500 credits / month",
      BONUS_FEATURE,
      influencerFeature("creator"),
      UNLIMITED_FEATURE,
      "~833 images",
      "~118s Seedance 2.0 video",
      "~89s Seedance 2.5 video",
      "~125s Wan 3.0 video (720p)",
      "Marketing studio for ad-ready campaigns",
      "Editing studio: trim, caption, export",
      "Publish to TikTok, Instagram, YouTube & Facebook",
      "Up to 1080p, no watermark",
      "Commercial license",
      "Priority queue",
      "Unused credits roll over 1 month",
      "Add credits as needed",
    ],
    featuresNote: ESTIMATES_NOTE,
  },
  studio: {
    label: "Studio",
    priceMonthly: 49,
    // 5,500 since 2026-10-15 (was 5,000).
    // 5,500 + PLAN_BONUS_CREDITS since 2026-12-19.
    monthlyCredits: 5500 + PLAN_BONUS_CREDITS,
    bonusCredits: PLAN_BONUS_CREDITS,
    renewsMonthly: true,
    // Only tier allowed to spend credits on 4K (Seedance 2.0) generations.
    maxResolution: "4k",
    // 60s since 2026-12-19 (was 30), for the long-take models (PixVerse V7,
    // Kling 4.5, HappyWan). Credits are billed per second, so a longer clip
    // only costs more credits; each model keeps its own max.
    maxDurationSeconds: 60,
    concurrentGenerations: 5,
    rolloverMonths: 1,
    commercialLicense: true,
    // Total seats INCLUDING the owner: "you plus 3 teammates". The backend's
    // seat checks count the owner as one, so this must stay in step with
    // TIER_INFO in aivioback's supabase/functions/api/lib/constants.ts.
    seats: 4,
    priorityQueue: true,
    creatorSuite: true,
    watermark: false,
    apiAccess: true,
    blockedModels: [],
    features: [
      "5,500 credits / month",
      BONUS_FEATURE,
      influencerFeature("studio"),
      UNLIMITED_FEATURE,
      "~1,833 images",
      "~260s Seedance 2.0 video",
      "~196s Seedance 2.5 video",
      "~275s Wan 3.0 video (720p)",
      "~23s Seedance 2.0 video (4K, exclusive)",
      "Marketing studio for ad-ready campaigns",
      "Editing studio: trim, caption, export",
      "Publish to TikTok, Instagram, YouTube & Facebook",
      "Commercial license",
      "API access",
      "You + 3 teammates",
      "Priority queue",
      "Unused credits roll over 1 month",
      "Add credits as needed",
    ],
    featuresNote: ESTIMATES_NOTE,
  },
};
export type TierInfo = (typeof TIER_INFO)[Tier];

/**
 * Annual billing (since 2026-10-15): Creator $240 a year (two months free),
 * Studio $504 ($42 a month), charged once a year with the credits still granted monthly.
 * Creator and Studio only. Twin of the API's ANNUAL_PRICE.
 */
export const ANNUAL_PRICE: Partial<Record<Tier, number>> = {
  creator: 240,
  studio: 504,
};

/** The annual price as a monthly figure, for "$20 /month, billed annually". */
export const ANNUAL_PRICE_MONTHLY: Partial<Record<Tier, number>> = Object.fromEntries(
  Object.entries(ANNUAL_PRICE).map(([tier, yearly]) => [tier, Math.round(((yearly ?? 0) / 12) * 100) / 100]),
);

/** How much less a year costs than twelve monthly payments ("Save $48"). */
export function annualSavings(tier: Tier): number {
  const yearly = ANNUAL_PRICE[tier];
  return yearly === undefined ? 0 : Math.round((TIER_INFO[tier].priceMonthly * 12 - yearly) * 100) / 100;
}

/**
 * Starter's launch offer (since 2026-09-26): the first `places` accounts to
 * pay for Starter from `startsAt` on keep today's Starter price for as long
 * as they stay subscribed, whatever Starter costs later. That promise is what
 * makes the places scarce — the public price itself doesn't change when the
 * last one goes.
 *
 * A place is taken by a paid Starter invoice (a `Payment` row), never by a
 * click, and is not handed back on cancellation. GET /api/subscription/offer
 * serves the live count to the marketing site, which drops every trace of
 * the offer once it reads zero.
 *
 * Honouring it later: Stripe already leaves an existing subscription on its
 * old Price when `stripe:setup` reprices a plan, but credits follow the tier
 * (grantInvoiceCredits), not the Price. So before Starter's price or credits
 * change, these accounts — the first `places` distinct users by their first
 * such Payment — need their own grant, or they'd get the new allowance at
 * the old price.
 */
//
// The card shows the list price struck through next to `priceMonthly` while
// places remain, and the list price alone after. Never reset the count to
// make places reappear: false scarcity is an unfair commercial practice in
// the EU.
export const LAUNCH_OFFER = {
  tier: "starter",
  places: 20,
  priceMonthly: 6,
  startsAt: "2026-09-26T00:00:00Z",
} as const satisfies { tier: Tier; places: number; priceMonthly: number; startsAt: string };

/**
 * Wan 3.0 Unlimited: 7 days of unlimited Wan 3.0 in Relax mode from the
 * first Creator or Studio payment, once per account. Twin of the API's
 * UNLIMITED_PROMO, which enforces it; this copy drives the composer's
 * Unlimited toggle and what it offers.
 */
export const UNLIMITED_PROMO = {
  days: 7,
  videoModel: "alibaba/wan-3.0",
  imageModel: "google/nano-banana-2-lite",
} as const;

/** Per-second credit price of Wan 3.0 outside Unlimited, for the copy. */
export const WAN3_CREDITS_PER_SECOND_FROM = 10;

// Pay-per-use top-ups — priced at exactly CREDIT_VALUE_USD, same as the
// plans (2026-08-30): a credit costs a cent wherever you buy it. They used
// to carry a ~70% premium ($0.017/credit), which stopped making sense once
// plan credits were repriced to $0.01. Since 2026-10-15 every plan but
// Starter at list price sells a credit for less than a pack does. These
// credits never
// expire (see grantRecharge in aiVideo-backend's credits.ts), unlike the
// monthly plan grants above.
export const RECHARGE_PACKS = [
  { id: "pack_500", credits: 500, priceUsd: 4.99 },
  { id: "pack_2000", credits: 2000, priceUsd: 19.99 },
  { id: "pack_5000", credits: 5000, priceUsd: 49 },
] as const;
export type RechargePackId = (typeof RECHARGE_PACKS)[number]["id"];

export const GENERATION_TYPES = [
  "text-to-video",
  "image-to-video",
  "text-to-image",
] as const;
export type GenerationType = (typeof GENERATION_TYPES)[number];

export const GENERATION_STATUSES = [
  "pending",
  "queued",
  "processing",
  "completed",
  "failed",
] as const;
export type GenerationStatus = (typeof GENERATION_STATUSES)[number];

// Entries derived from the generic model registry (cloudflare-models.ts)
// instead of hand-duplicated here, so the catalog and the actual Cloudflare
// wiring can't drift out of sync.
const DYNAMIC_VIDEO_ENTRIES = CLOUDFLARE_MODELS.filter(
  (m) => m.category === "text-to-video" || m.category === "image-to-video",
).map((m) => ({
  id: m.id,
  label: m.label,
  provider: m.provider,
  description: m.description,
}));

const DYNAMIC_IMAGE_ENTRIES = CLOUDFLARE_MODELS.filter((m) => m.category === "text-to-image").map(
  (m) => ({
    id: m.id,
    label: m.label,
    provider: m.provider,
    description: m.description,
  }),
);

// Picker order, most used first. The top of each list is what users actually
// ran (Generation counts per model, 2026-09-14); the rest follows by how
// in-demand the model is. A model not listed here keeps its registry order
// after every listed one. The picker groups by provider in first-appearance
// order, so this also decides which provider opens the list.
export const MODEL_POPULARITY: readonly string[] = [
  // video
  "bytedance/seedance-2.5",
  "bytedance/seedance-2.0-mini",
  // New on 2026-12-19 (kie.ai trending): each heads its provider group.
  "kling/4.5",
  // New on 2026-10-23: heads the Kling group, where Kling already sat.
  "kling/4.0",
  "kling/2.6",
  "google/veo-3.1",
  "kling/3.0",
  "bytedance/seedance-2.0",
  "google/veo-3.1-fast",
  "xai/grok-imagine-video",
  "kling/3.0-turbo",
  "kling/2.6-image",
  // New on 2026-09-18, so no usage yet: placed at the head of MiniMax's
  // group rather than ranked by counts it doesn't have.
  "minimax/h3-max",
  "minimax/hailuo-2.3",
  // New on 2026-10-10: heads the Alibaba group, ahead of Wan 2.7.
  "alibaba/happywan",
  "alibaba/wan-3.0",
  "alibaba/wan-2.7-i2v",
  "kling/3.0-omni",
  "kling/2.1-pro",
  "xai/grok-imagine-video-1.5-preview",
  "vidu/q3-pro",
  "vidu/q3-turbo",
  "black-forest-labs/flux-3-video",
  "alibaba/hh1.1-i2v",
  "pruna/p-video",
  "pixverse/v7",
  // image
  "google/nano-banana-2-lite",
  "google/nano-banana-pro",
  // New on 2026-10-17: beside Pro, below 2 Lite so the composer default stays.
  "google/nano-banana-2-1",
  // New on 2026-12-19, below 2 Lite so the image composer default stays.
  "google/nano-banana-3",
  "bytedance/seedream-5.5",
  "bytedance/seedream-4.5",
  "@cf/leonardo/lucid-origin",
  "recraft/recraftv4-1",
  "bytedance/seedream-5-pro",
  "openai/gpt-image-2.6",
  "openai/gpt-image-2",
  "xai/grok-imagine-image",
  "bytedance/seedream-5-lite",
  "xai/grok-imagine-image-quality",
  "recraft/recraftv4-1-pro",
  "recraft/recraftv4-1-vector",
];

export function byPopularity<T extends { id: string }>(models: readonly T[]): T[] {
  const rank = (id: string) => {
    const i = MODEL_POPULARITY.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...models].sort((a, b) => rank(a.id) - rank(b.id));
}

export const VIDEO_MODELS = byPopularity([
  {
    id: "bytedance/seedance-2.5",
    label: "Seedance 2.5",
    provider: "ByteDance",
    description: "Up to 30s, reference control & audio",
  },
  {
    id: "bytedance/seedance-2.0",
    label: "Seedance 2.0",
    provider: "ByteDance",
    description: "Up to 1080p, character & clip references, native audio",
  },
  ...DYNAMIC_VIDEO_ENTRIES,
  // Motion transfer — an image plus a reference clip. Hand-written like
  // Seedance, see lib/motion-models.ts.
  ...MOTION_COMPOSER_MODELS.map((m) => ({
    id: m.id,
    label: m.label,
    provider: m.provider,
    description: m.description,
  })),
] as const);
export type VideoModelId = (typeof VIDEO_MODELS)[number]["id"];

export const IMAGE_MODELS = byPopularity(DYNAMIC_IMAGE_ENTRIES);
export type ImageModelId = (typeof IMAGE_MODELS)[number]["id"];

export const VIDEO_DURATIONS = [3, 5, 10, 15, 20] as const;
export const VIDEO_RESOLUTIONS = ["720p", "1080p"] as const;
export type VideoResolution = (typeof VIDEO_RESOLUTIONS)[number];
export const VIDEO_FPS = [24, 48] as const;
export const VIDEO_ASPECT_RATIOS = ["16:9", "9:16", "1:1", "21:9"] as const;

export const IMAGE_RESOLUTIONS = [
  "512x512",
  "768x768",
  "1024x1024",
  "1536x1536",
] as const;
export type ImageResolution = (typeof IMAGE_RESOLUTIONS)[number];
export const IMAGE_ASPECT_RATIOS = ["1:1", "4:3", "16:9", "21:9"] as const;
// Prompt-side style presets offered by the image composer. They are not
// model parameters (the backend builds those strictly from the registry) —
// each one appends a medium/treatment fragment to the prompt, which is the
// only notion of "style" all nine image models read the same way. The
// per-preset wording lives frontend-side in image-styles.ts; this list is the
// shared vocabulary, and the legacy text-to-image schema validates against it.
export const IMAGE_STYLE_PRESETS = [
  "Photorealistic",
  "Cinematic",
  "Product Photo",
  "Oil Painting",
  "Watercolor",
  "Anime",
  "Comic Book",
  "Cartoon",
  "3D Render",
  "Isometric",
  "Pixel Art",
  "Line Art",
  "Sketch",
  "Concept Art",
] as const;

export const MOTION_INTENSITIES = ["low", "medium", "high"] as const;
export const CAMERA_MOVEMENTS = ["none", "subtle", "dynamic"] as const;

// Seedance 2.5's own parameter set (confirmed via Cloudflare's input JSON
// schema, 2026-08-14) — deliberately separate from the generic
// VIDEO_DURATIONS/VIDEO_RESOLUTIONS/VIDEO_ASPECT_RATIOS above rather than
// merged, since the allowed values genuinely differ per model (e.g. 480p/
// 720p only, no 1080p; duration is a continuous 4-30 range plus -1 "auto").

// Longest prompt the composer accepts, enforced by every generation schema
// that takes free-form prompt text (the two Seedance schemas and
// buildDynamicSchema, i.e. the whole model catalog) and by the preset
// editor's composed-recipe check in routes/admin-presets.ts.
//
// 2000 is the PROVIDER's ceiling, not a round number of ours. Confirmed live:
// raising this to 4000 made Cloudflare reject the run outright with
//
//   Cloudflare AI request failed (400): Model execution failed (User Input
//   Error): Invalid value at prompt: Too big: expected string to have <=2000
//   characters
//
// — and by then the generation had already been created and billed (the
// refund in failGeneration is what gets the credits back). So this cap is
// what keeps an over-long prompt a free validation error at submit time
// instead of a failed job. Don't raise it without a provider change to point
// at.
export const PROMPT_MAX_LENGTH = 2000;

export const SEEDANCE_MODEL_ID = "bytedance/seedance-2.5";
export const SEEDANCE_DURATION_MIN = 4;
export const SEEDANCE_DURATION_MAX = 30;
export const SEEDANCE_DURATION_AUTO = -1;
// All three resolutions run on kie.ai since 2026-09-21 — Cloudflare never
// offered 1080p here, and couldn't hold a reference-image render inside one
// Edge Function invocation either (see usesKieAi in aiVideo-backend's
// generation-runner.ts). kie.ai takes the reference lists below at every
// resolution, but not alongside a first/last frame: those are separate input
// modes, which is what validation.ts now refuses instead of the old 1080p
// rule.
export const SEEDANCE_RESOLUTIONS = ["480p", "720p", "1080p"] as const;
export const SEEDANCE_ASPECT_RATIOS = [
  "adaptive",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "21:9",
] as const;
export const SEEDANCE_OUTPUT_FORMATS = ["mp4", "mov"] as const;

// Seedance 2.5's multimodal reference slots — the three lists it accepts
// alongside (or instead of) the single image/last_frame_image pair. Ceilings
// straight off the provider's own input schema:
//
//   reference_images   0-30, guide multimodal generation, editing, extension
//   reference_videos   0-10, style/motion guidance, video editing/extension
//   reference_audios   0-10, and the one input that needs no visual at all —
//                      2.5 takes audio with no image and no video
//
// Both timed lists carry the same 30s total-duration ceiling (per list, not
// across the two). The API cannot verify that — it has no video toolchain
// (see aiVideo-backend/AGENTS.md) — so this composer measures each file as it
// is picked and the provider is the backstop. The per-list COUNTS are
// re-checked server-side for the same reason 2.0's are: a request written by
// anything but this composer must not be able to hand the model a longer list
// than it accepts.
export const SEEDANCE_REFERENCE_IMAGES_MAX = 30;
export const SEEDANCE_REFERENCE_VIDEOS_MAX = 10;
export const SEEDANCE_REFERENCE_AUDIOS_MAX = 10;
export const SEEDANCE_REFERENCE_MEDIA_MAX_SECONDS = 30;

// Seedance 2.0's own parameter set — kept separate from the 2.5 constants
// above since the two models genuinely differ. Served by kie.ai since
// 2026-10-08 (bytedance/seedance-2, docs.kie.ai/market/bytedance/seedance-2),
// which dropped three values the Cloudflare integration had:
//   - 4K: kie encodes it as H.265/HEVC, which Chrome and Edge can't play
//     (see mp4-codec.ts) — it would sell a black tile.
//   - 9:21, which kie's aspect_ratio doesn't list.
//   - camera_fixed, watermark, seed and use_virtual_avatar, which kie has no
//     field for (validation.ts refuses the first three).
// kie takes 4-15s; the composer keeps its 4-12.
export const SEEDANCE2_MODEL_ID = "bytedance/seedance-2.0";

export const SEEDANCE2_DURATION_MIN = 4;
export const SEEDANCE2_DURATION_MAX = 12;
export const SEEDANCE2_RESOLUTIONS = ["480p", "720p", "1080p"] as const;
export const SEEDANCE2_ASPECT_RATIOS = [
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "21:9",
] as const;

// Seedance 2.0's subject-reference slots: up to four stills of the people or
// objects that must stay recognisable across the clip (`reference_images` on
// the wire). Distinct from the single `image`, which is a whole-frame
// reference the model composes from — these say "this is who/what appears",
// not "this is what the shot looks like".
export const SEEDANCE2_REFERENCE_IMAGES_MAX = 4;

// kie.ai refuses a Seedance 2.0 prompt shorter than this, in every mode.
export const SEEDANCE2_PROMPT_MIN_LENGTH = 3;

// kie.ai's bounds on Seedance 2.0's reference video: 2-15s, and 409,600 to
// 927,408 pixels a frame (480p to 720p). The composer resizes a larger clip
// before uploading it; the route checks the length.
export const SEEDANCE2_REFERENCE_VIDEO_MIN_SECONDS = 2;
export const SEEDANCE2_REFERENCE_VIDEO_MAX_SECONDS = 15;
export const SEEDANCE2_REFERENCE_VIDEO_PIXELS = { min: 409_600, max: 927_408 } as const;
