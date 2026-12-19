// DUPLIQUÉ dans aiVideo-backend/supabase/functions/api/lib/credit-estimate.ts
// — garder synchronisé.
// Pure cost-estimation logic — imported client-side too (e.g. for a live
// "estimated cost" readout in the generate forms), no network round-trip.

import {
  CREDIT_VALUE_USD,
  SEEDANCE_MODEL_ID,
  SEEDANCE2_MODEL_ID,
  SEEDANCE2_DURATION_MIN,
  SEEDANCE2_REFERENCE_VIDEO_MIN_SECONDS,
  SEEDANCE2_REFERENCE_VIDEO_MAX_SECONDS,
  SEEDANCE_DURATION_MIN,
  SEEDANCE_REFERENCE_MEDIA_MAX_SECONDS,
  type GenerationType,
  type VideoResolution,
} from "@/lib/constants";

// ── The pricing rule, stated once ────────────────────────────────────────
// Everything below is a table of *real provider cost in USD*. Credit prices
// are derived from it, never hand-written, so the margin can be retuned in
// one place instead of by re-multiplying every model.
//
// A credit SELLS for CREDIT_VALUE_USD ($0.01 — see constants.ts, where
// every plan and pack is priced at that rate). TARGET_GROSS_MARGIN is the
// cut of that we keep, so a credit may only buy COST_USD_PER_CREDIT =
// $0.0045 of provider compute on video. Images use their own, steeper
// IMAGE_GROSS_MARGIN (65%, so IMAGE_COST_USD_PER_CREDIT = $0.0035):
//
//   credits = ceil(seconds × usdPerSecond / COST_USD_PER_CREDIT)
//
// Both margins are measured against the provider's price, before Stripe's
// fee: after it, ~47-52% survives on video and ~59-62% on images, depending
// on which plan or pack the credits were bought through.
//
// Before 2026-08-30 credits were sold and spent at par ($0.01 of compute
// per $0.01 credit) and the margin came entirely from tiers granting fewer
// credits than their price would buy. That stopped working once the plans
// were repriced to a flat 1000/2500/5000 credits — at par those grant more
// compute than they cost — so the markup now lives on the generation side,
// where it scales with actual usage instead of with the grant.
// 50% until 2026-09-14, then 60% until 2026-10-08, then 40% until
// 2026-10-24, when it was raised to 55%: at 40%, a credit bought on the
// Starter launch offer (~$0.006) sold video at cost. Wan 3.0 keeps its own
// fixed rate (FIXED_CREDITS_PER_SECOND). See TIER_INFO in constants.ts for
// the net figures.
const TARGET_GROSS_MARGIN = 0.55;
const COST_USD_PER_CREDIT = CREDIT_VALUE_USD * (1 - TARGET_GROSS_MARGIN);

// Images carry a steeper margin than video. A single image is cheap enough in
// absolute terms that the extra points barely register next to a
// multi-dollar clip, so they are taken here instead of on video where the
// same percentage would cost a user real money per generation. 65% until
// 2026-09-12, when image costs moved from two estimated buckets to kie.ai's
// real per-model table and the margin was set to 55%; back to 65% on
// 2026-09-14, when video went from 50% to 60%.
const IMAGE_GROSS_MARGIN = 0.65;
const IMAGE_COST_USD_PER_CREDIT = CREDIT_VALUE_USD * (1 - IMAGE_GROSS_MARGIN);

// Always rounds UP. A credit is too coarse to land on a margin exactly, and
// rounding to nearest sold some clips under target (a 22.5-credit Grok clip
// went for 22). The epsilon stops float noise from charging a whole extra
// credit on a price that is already exact: 5 × 0.07 / 0.005 evaluates to
// 70.00000000000001, which a bare ceil would bill as 71.
const ROUNDING_EPSILON = 1e-9;

function creditsForUsd(costUsd: number, usdPerCredit: number): number {
  return Math.ceil(costUsd / usdPerCredit - ROUNDING_EPSILON);
}


function creditsFor(seconds: number, usdPerSecond: number, usdPerCredit = COST_USD_PER_CREDIT): number {
  return creditsForUsd(seconds * usdPerSecond, usdPerCredit);
}

// Seedance 2.5 in the composer sells at 50% instead of TARGET_GROSS_MARGIN
// (2026-10-24). Its influencer "Replace" keeps INFLUENCER_REPLACE_GROSS_MARGIN.
const SEEDANCE25_GROSS_MARGIN = 0.5;
const SEEDANCE25_USD_PER_CREDIT = CREDIT_VALUE_USD * (1 - SEEDANCE25_GROSS_MARGIN);

// The AI influencer studio's "Replace in the clip" — a Seedance 2.5 run
// whose one reference video is the measured clip — has a margin of its own
// (2026-10-08): kie bills the clip as reference AND as output, so at 60% a
// 20s swap cost users well over a thousand credits. It covers that run, its
// Wan 3.0 "Low" sibling (2026-10-10) and Vixlens Genjutsu. 30% until
// 2026-10-22, 40% until 2026-10-24, then 55%, level with the standard video
// margin; kept apart so the two can be tuned separately again.
const INFLUENCER_REPLACE_GROSS_MARGIN = 0.55;
const INFLUENCER_REPLACE_USD_PER_CREDIT = CREDIT_VALUE_USD * (1 - INFLUENCER_REPLACE_GROSS_MARGIN);

function imageCreditsFor(costUsd: number): number {
  return creditsForUsd(costUsd, IMAGE_COST_USD_PER_CREDIT);
}

// Real provider cost per second of output, keyed by resolution since the
// tiers genuinely differ per model (Seedance 2.5 offers 480p/720p, not
// 720p/1080p).
//
// Wherever kie.ai sells the model, `perSecond` is kie.ai's own published
// rate (kie.ai/fr/pricing, read 2026-09-12). That table is also taken as the
// cost of the Cloudflare-served models: both providers bill them at the same
// price. It replaced the "Plan Tarifaire Créateur" artifact's Seedance table
// and the multipliers derived from it, which undershot Seedance 2.0 and 2.5
// by about a third and overshot Grok, Mini, Wan and HappyHorse several times
// over.
//
// `withReferenceVideo` applies when a reference video is attached, and was
// deliberately NOT moved to kie.ai's table: kie lists that mode as cheaper
// than a plain run, which has not been confirmed on a bill, so it keeps its
// older, higher derivation rather than being cut on the strength of a
// price page.
//
// Flux 3 Video, Vidu Q3 and P-Video are not on kie.ai: their rates are the
// per-second prices on Cloudflare's own model pages (2026-09-13).
//
// Wan 2.7 is priced off the real Cloudflare bill (2026-09-13), which came in
// above kie.ai's table. Seedance 2.0 Mini, both Grok video models and both
// Veo 3.1 models were too — by 2x to 6.5x — so they moved to kie.ai the same
// day and are back on its table.
//
// `minSeconds` is the shortest clip the model accepts — the floor cost is
// that many seconds at the model's cheapest resolution, so a request can
// never be quoted below what the provider will actually bill us for.
const VIDEO_COST_USD: Record<
  string,
  {
    perSecond: Record<string, number>;
    withReferenceVideo?: Record<string, number>;
    /** Rates when the model is asked for a soundtrack. Kling sells audio as
     *  a separate line — 2.6 doubles, 3.0 adds 40-50% — so quoting the silent
     *  rate for a run with sound would sell it below cost. Absent means audio
     *  changes nothing, which is true of every Cloudflare entry here. */
    withAudio?: Record<string, number>;
    /** Rates in draft mode, for the models that sell a cheaper, faster
     *  preview (the `draft` switch in cloudflare-models.ts). A resolution
     *  missing here has no draft price and bills at its full rate. */
    withDraft?: Record<string, number>;
    minSeconds: number;
    /** Floor for the withReferenceVideo table, when it differs. */
    minSecondsWithReferenceVideo?: number;
  }
> = {
  // withReferenceVideo is derived, not measured, and predates the move to
  // kie.ai's rates (see above for why it stayed): the pricing artifact
  // measured 2.0's reference-video mode at a flat ~2.46x its old text->video
  // rate (0.07->0.172, 0.15->0.372, 0.37->0.914, 0.78->1.866), and the same
  // multiplier was applied to 2.5's old base rates. It matters because 2.5
  // accepts up to ten reference videos and a 30s output.
  "bytedance/seedance-2.5": {
    perSecond: { "480p": 0.14, "720p": 0.315 },
    withReferenceVideo: { "480p": 0.253, "720p": 0.573 },
    minSeconds: 4,
    minSecondsWithReferenceVideo: 4,
  },
  // perSecond matches kie.ai's own table for bytedance/seedance-2 (screenshot
  // of its pricing page, 2026-10-08: $0.205 at 720p, $0.51 at 1080p, $1.04
  // at 4K). withReferenceVideo no longer prices 2.0 itself — a 2.0 run with a
  // clip is quoted off SEEDANCE20_WITH_VIDEO_COST_USD in estimateVideoCredits
  // — and stays only as the fallback table for a model missing from here.
  "bytedance/seedance-2.0": {
    perSecond: { "480p": 0.095, "720p": 0.205, "1080p": 0.51, "4k": 1.04 },
    withReferenceVideo: { "480p": 0.172, "720p": 0.372, "1080p": 0.914, "4k": 1.866 },
    minSeconds: 4,
    minSecondsWithReferenceVideo: 4,
  },
  // On kie.ai (2026-09-13), at its own rates: 480p/720p, which is all the
  // model accepts. Cloudflare billed $0.04/$0.09. kie also lists a cheaper
  // with-video rate, unused: the registry entry takes no reference video.
  // The floor is 4s, the model's minimum duration.
  "bytedance/seedance-2.0-mini": {
    perSecond: { "480p": 0.019, "720p": 0.041 },
    minSeconds: 4,
  },
  // Cloudflare lists Flux 3 as "hd" / "fhd" (our 720p / 1080p) and a draft
  // price at hd only, so a draft 1080p run bills at the full fhd rate. Its
  // separate video-to-video prices don't apply: this entry only runs text or
  // keyframes to video.
  "black-forest-labs/flux-3-video": {
    perSecond: { "720p": 0.17, "1080p": 0.29 },
    withDraft: { "720p": 0.06 },
    minSeconds: 5,
  },
  // Both Grok video models, on kie.ai (2026-09-13), which prices them alike,
  // text or image input. Cloudflare billed three to seven times that. The
  // base model takes 1080p there ($0.04/s; kie's image-to-video row prints
  // $0.004, a typo against its own 8 credits) and starts at 6s. 1.5 Preview
  // has no 1080p price, so it isn't offered, and goes down to 1s.
  "xai/grok-imagine-video": {
    perSecond: { "480p": 0.012, "720p": 0.0225, "1080p": 0.04 },
    minSeconds: 6,
  },
  "xai/grok-imagine-video-1.5-preview": {
    perSecond: { "480p": 0.012, "720p": 0.0225 },
    minSeconds: 1,
  },
  // ---------- Kling, on kie.ai ----------
  // Read off kie.ai's own pricing table (kie.ai/fr/pricing, 2026-09-12),
  // which quotes Kling per second and sells the soundtrack separately —
  // hence withAudio. 2.6 exposes no resolution at all, so its table carries
  // the single rate under "default": rates[resolution] falls through to the
  // highest entry when the key is missing, which is that same number.
  "kling/3.0": {
    perSecond: { "720p": 0.07, "1080p": 0.09, "4k": 0.335 },
    withAudio: { "720p": 0.1, "1080p": 0.135, "4k": 0.335 },
    minSeconds: 3,
  },
  // Omni has no line of its own on kie.ai's table; it bills as Kling 3.0.
  "kling/3.0-omni": {
    perSecond: { "720p": 0.07, "1080p": 0.09, "4k": 0.335 },
    withAudio: { "720p": 0.1, "1080p": 0.135, "4k": 0.335 },
    minSeconds: 3,
  },
  "kling/3.0-turbo": {
    perSecond: { "720p": 0.09, "1080p": 0.1125 },
    minSeconds: 3,
  },
  // Kling 4.0 (kie.ai/pricing, 2026-10-23): 28.5 / 42.5 kie credits a second
  // at 720p / 1080p, audio included, the same on Reference To Video without
  // a video input and on Keyframe To Video. With reference videos, 17 / 25.5
  // a second, on a different basis — see KLING4_MODEL_ID below.
  "kling/4.0": {
    perSecond: { "720p": 0.1425, "1080p": 0.2125 },
    withReferenceVideo: { "720p": 0.085, "1080p": 0.1275 },
    minSeconds: 3,
  },
  // Added 2026-12-19, kie.ai's model pages read that day, audio included in
  // all three. Kling 4.5 Preview: 8.8 / 35.4 kie credits a second, which kie
  // calls a limited-time promotion — re-read the page when it ends.
  "kling/4.5": {
    perSecond: { "480p": 0.044, "1080p": 0.177 },
    minSeconds: 3,
  },
  // HappyWan Video: 10 / 20 / 40 kie credits a second. Input clips would be
  // billed too; the entry takes none.
  "alibaba/happywan": {
    perSecond: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    minSeconds: 2,
  },
  // PixVerse V7, text and image alike: 7.2 / 14.2 / 28.4 / 53.4 kie credits
  // a second. Generated audio adds nothing.
  "pixverse/v7": {
    perSecond: { "480p": 0.036, "720p": 0.071, "1080p": 0.142, "2k": 0.267 },
    minSeconds: 3,
  },
  // $0.275 for a silent 5s clip, $0.55 with sound — exactly double.
  "kling/2.6": {
    perSecond: { default: 0.055 },
    withAudio: { default: 0.11 },
    minSeconds: 5,
  },
  "kling/2.6-image": {
    perSecond: { default: 0.055 },
    withAudio: { default: 0.11 },
    minSeconds: 5,
  },
  // Pro tier: $0.25 for 5s, $0.50 for 10s. The Standard and Master tiers
  // kie.ai also lists are different models, not options on this one.
  "kling/2.1-pro": {
    perSecond: { default: 0.05 },
    minSeconds: 5,
  },
  // Wan 2.2 Animate Move and Replace, motion models on the generate
  // composer (lib/influencer-motion.ts in aiVideo-backend). Billed per second
  // of output, which is the reference clip's length, like Kling below. The
  // rates are what production billed these at on 2026-10-08 (480p $0.06/s,
  // 720p $0.10/s, from two influencer runs), not yet checked against kie's
  // pricing page — confirm them there. No minimum documented; 1s.
  "wan/2.2-animate-move": {
    perSecond: { "480p": 0.06, "720p": 0.1 },
    minSeconds: 1,
  },
  "wan/2.2-animate-replace": {
    perSecond: { "480p": 0.06, "720p": 0.1 },
    minSeconds: 1,
  },
  // Kling Motion Control, the AI influencer Motion tab and the generate composer (lib/influencer-
  // motion.ts in aiVideo-backend). Billed per second of OUTPUT, which is the
  // reference clip's length, so the route measures the clip and passes that
  // as the duration. No reference-video table: the clip is not an extra on
  // these models, it is the whole input.
  //
  // kie.ai's own rates, read off its pricing table 2026-10-07 (kie credits
  // per second in brackets): 2.6 is $0.055 (11) at 720p and $0.09 (18) at
  // 1080p; 3.0 is $0.10 (20) at 720p and $0.135 (27) at 1080p.
  "kling/2.6-motion-control": {
    perSecond: { "720p": 0.055, "1080p": 0.09 },
    minSeconds: 3,
  },
  "kling/3.0-motion-control": {
    perSecond: { "720p": 0.1, "1080p": 0.135 },
    minSeconds: 3,
  },
  // Wan 3.0 on kie.ai (wan/3-0-video), its own pricing table read
  // 2026-10-10: $0.04/s at 480p, $0.08 at 720p, $0.16 at 1080p, with or
  // without sound, on output seconds plus any reference clips' seconds (see
  // FIXED_CREDITS_PER_SECOND for the composer, WAN3_REPLACE_MODEL_ID for the
  // influencer "Replace"). Its shortest clip is 2s.
  "alibaba/wan-3.0": {
    perSecond: { "480p": 0.04, "720p": 0.08, "1080p": 0.16 },
    minSeconds: 2,
  },
  // The Editing Studio's AI edit, Wan 2.7 Video Edit on kie.ai
  // (wan/2-7-videoedit, see VIDEO_EDIT_MODEL_ID below for how it bills). kie's
  // Wan 2.7 table, read 2026-10-11: 16 kie credits ($0.08) a second at 720p,
  // 24 ($0.12) at 1080p. The provider's shortest input is 2s.
  "wan/2.7-videoedit": {
    perSecond: { "720p": 0.08, "1080p": 0.12 },
    minSeconds: 2,
  },
  // kie.ai's HappyHorse-1.1 image-to-video line.
  "alibaba/hh1.1-i2v": {
    perSecond: { "720p": 0.1125, "1080p": 0.145 },
    minSeconds: 3,
  },
  // Wan 2.7 image-to-video, off the provider bill (2026-09-13). kie.ai's
  // line for it was $0.08/$0.12.
  "alibaba/wan-2.7-i2v": {
    perSecond: { "720p": 0.1, "1080p": 0.15 },
    minSeconds: 3,
  },
  // Google Veo 3.1 is priced per clip, not per second — see
  // VIDEO_CLIP_COST_USD below.
  //
  // Vidu Q3. Cloudflare publishes one Q3 table, applied to both variants:
  // Turbo is probably cheaper, so it is overcharged until its own rate is
  // known, rather than guessed low. Audio doesn't change the price. Both
  // allow 1s clips.
  "vidu/q3-pro": {
    perSecond: { "540p": 0.05, "720p": 0.125, "1080p": 0.15 },
    minSeconds: 1,
  },
  "vidu/q3-turbo": {
    perSecond: { "540p": 0.05, "720p": 0.125, "1080p": 0.15 },
    minSeconds: 1,
  },
  // Pruna P-Video. It allows durations down to 1s. Cloudflare's price does
  // not vary with fps, so a 48fps clip bills the same as 24fps.
  "pruna/p-video": {
    perSecond: { "720p": 0.02, "1080p": 0.04 },
    withDraft: { "720p": 0.005, "1080p": 0.01 },
    minSeconds: 1,
  },
  // MiniMax Hailuo 2.3. kie.ai sells it per clip — Pro tier, the dearer of
  // its two: $0.225 for 6s and $0.45 for 10s at 768p, $0.40 for 6s at 1080p.
  // Folded into one per-second rate each, taken from the most expensive
  // clip at that resolution ($0.045/s at 768p, from the 10s clip), so no
  // duration sells under target — a 6s 768p clip lands above it. The old
  // table charged $0.40 per SECOND at 1080p, six times the real clip price.
  // Its shortest clip is 6s (there is no 3s option).
  "minimax/hailuo-2.3": {
    perSecond: { "768p": 0.045, "1080p": 0.4 / 6 },
    minSeconds: 6,
  },
  // MiniMax H3 Max, at the per-second rates Cloudflare's dashboard lists for
  // it (2026-09-18): $0.05 at 480p, $0.08 at 768p. The registry entry sends
  // text and at most a first frame, never the reference media MiniMax meters
  // as input seconds, so no other line of its price applies. Its shortest
  // clip is 5s.
  "minimax/h3-max": {
    perSecond: { "480p": 0.05, "768p": 0.08 },
    minSeconds: 5,
  },
};

// Models billed a flat price per clip, whatever its length — kie.ai sells
// Veo per video, and Veo only offers 4/6/8s, so a per-second table would
// either overcharge the 8s clip or undercharge the 4s one. Keyed by
// resolution like VIDEO_COST_USD. None of these accept a reference video,
// and every clip carries its soundtrack at no extra charge. veo-3.1 is
// kie.ai's "Quality" line, veo-3.1-fast its "Fast" line, as the model page
// (kie.ai/veo-3-1) prices them on 2026-09-13. Quality 4K is $1.85 there; the
// pricing API's text-to-video row says 380 credits, but the page's 370 is the
// figure the user confirmed.
//
// On Cloudflare, until the move to kie.ai that day, both were billed per
// second with audio as a surcharge — $3.20 for an 8s Quality clip with sound.
const VIDEO_CLIP_COST_USD: Record<string, Record<string, number>> = {
  "google/veo-3.1": { "720p": 1.25, "1080p": 1.275, "4k": 1.85 },
  "google/veo-3.1-fast": { "720p": 0.3, "1080p": 0.325, "4k": 0.9 },
};

// duration=-1 ("automatic") doesn't tell us the real output length ahead of
// time, so cost estimation assumes this many seconds for that case. Only
// Seedance 2.5 supports auto duration — 2.0 always sends a real 4-12s value.
const LIVE_VIDEO_AUTO_DURATION_ESTIMATE = 8;

/**
 * How many seconds of output to price and gate a request on.
 *
 * A real 4-30 value answers itself. -1 has to be assumed, and the right
 * assumption depends on what the request carries: with a timed reference
 * attached, the provider keeps the output "close to the input", and that
 * input may be the full 30s the reference lists allow — so an 8s guess would
 * under-bill a 30s clip by nearly 4x, in the one mode whose per-second rate
 * is also the highest. The ceiling over-quotes a short reference; billing
 * above what the provider charges is the only direction that costs the user
 * rather than us, and it is the reason the composer defaults to an explicit
 * duration and offers Auto rather than the reverse.
 *
 * Exported because the API's tier duration cap gates on the same number it
 * bills on (see aiVideo-backend's generations.ts) — two independent -1
 * assumptions is how a plan limit and a price quietly disagree.
 */
export function effectiveVideoSeconds(
  durationSeconds: number,
  options: { hasTimedReference?: boolean } = {},
): number {
  if (durationSeconds !== -1) return durationSeconds;
  return options.hasTimedReference
    ? SEEDANCE_REFERENCE_MEDIA_MAX_SECONDS
    : LIVE_VIDEO_AUTO_DURATION_ESTIMATE;
}

// ── Image cost ───────────────────────────────────────────────────────────
// Real provider cost of ONE image, per model. Where kie.ai sells the model
// this is kie.ai's published price (kie.ai/fr/pricing, read 2026-09-12),
// taken as the Cloudflare cost too — both bill these models the same.
//
// A number is a flat price at any size. A table is a price per size, keyed by
// the spelling the model's own registry field uses (ByteDance writes "2K",
// OpenAI "1024x1024" — see cloudflare-models.ts); a size the table does not
// list, "auto", or no size at all prices at the model's default size.
//
// Quality is not priced here: none of these providers charge by it on kie.ai's
// table. The one model that does, gpt-image-2, lives in IMAGE_QUALITY_COST_USD
// below instead.
//
// This replaced a two-bucket estimate ($0.01 "fast" / $0.05 "quality") scaled
// by size, which the real prices showed to be wrong both ways: Seedream 4.5 and
// Nano Banana Pro at 1K were selling below cost, Grok Imagine Quality at six
// times it.
//
// Not on kie.ai, so priced off Cloudflare's own model pages (2026-09-13):
//   - Recraft: a flat price per image whatever the size — $0.04 for v4.1,
//     $0.25 for Pro. Vector has no price of its own there; Recraft's API has
//     sold vector output at twice its raster price, so it is held at $0.08
//     until the real figure is known rather than assumed to match raster;
//   - Lucid Origin: $0.007 per 512x512 tile + $0.00013 per step. Its default
//     1120x1120 is ~4.8 tiles, which at the 40-step ceiling is ~$0.039,
//     rounded up to $0.04.
const IMAGE_COST_USD: Record<string, number | Record<string, number>> = {
  "recraft/recraftv4-1": 0.04,
  "recraft/recraftv4-1-vector": 0.08,
  "recraft/recraftv4-1-pro": 0.25,
  "@cf/leonardo/lucid-origin": 0.04,
  "google/nano-banana-2-lite": 0.02,
  // Billed per token, off the provider bill (2026-09-13): $120 per 1M output
  // tokens, and Google's token counts for the model — 1,120 per image at 1K
  // or 2K, 2,000 at 4K (ai.google.dev/gemini-api/docs/pricing). That is
  // $0.1344 and $0.24, against the $0.09/$0.12 kie.ai lists. Input tokens are
  // added on top, see IMAGE_PROMPT_COST_USD.
  "google/nano-banana-pro": { "1K": 0.1344, "2K": 0.1344, "4K": 0.24 },
  // kie.ai only, flat per image whatever the references
  // (kie.ai/nano-banana-2-1, read 2026-10-17).
  "google/nano-banana-2-1": { "1K": 0.02, "2K": 0.03, "4K": 0.045 },
  // kie.ai only, its model pages read 2026-12-19. Nano Banana 3 and GPT
  // Image 2.6 Economy are flat per image whatever the inputs; Seedream 5.5
  // bills each input image on top, see IMAGE_PROMPT_COST_USD.
  "google/nano-banana-3": { "1K": 0.02, "2K": 0.03, "4K": 0.045, "8K": 0.09 },
  "openai/gpt-image-2.6": 0.025,
  "bytedance/seedream-5.5": { "1K": 0.018, "1.5K": 0.018, "2K": 0.0315, "3K": 0.071 },
  // kie.ai quotes Grok Imagine at $0.02 — per call for two images on one
  // line, per image on its 2.0 line. The per-image reading is the dearer one.
  // Both resolutions cost the same.
  "xai/grok-imagine-image": 0.02,
  "xai/grok-imagine-image-quality": 0.025,
  "bytedance/seedream-5-pro": { "1K": 0.035, "2K": 0.07 },
  "bytedance/seedream-4.5": 0.0325,
  "bytedance/seedream-5-lite": 0.0275,
};

// Models the provider bills per TOKEN, so the cost moves with quality as much
// as with size — keyed quality -> size.
//
// gpt-image-2: $30 per 1M output image tokens, the rate Cloudflare's model
// page shows (2026-09-13). The per-image figures are that rate applied to
// OpenAI's token counts, as tabulated on fal.ai/models/openai/gpt-image-2.
// Portrait and landscape carry the same token count, and both genuinely
// cost less than the square size. The spread is steep: "high" is ~35x "low",
// which is why the flat $0.03 kie.ai lists for its own, fixed-quality run
// sold a high-quality square image at a seventh of its cost.
const IMAGE_QUALITY_COST_USD: Record<string, Record<string, Record<string, number>>> = {
  "openai/gpt-image-2": {
    low: { "1024x1024": 0.006, "1024x1536": 0.005, "1536x1024": 0.005 },
    medium: { "1024x1024": 0.053, "1024x1536": 0.042, "1536x1024": 0.042 },
    high: { "1024x1024": 0.211, "1024x1536": 0.165, "1536x1024": 0.165 },
  },
};

// The quality an unset quality prices at — the model's `defaultValue` in
// cloudflare-models.ts. "auto" is different: it hands the choice to the model,
// which may well pick the top tier, so it prices as the dearest quality (and
// an "auto" size as the dearest size) rather than guessing low.
const IMAGE_DEFAULT_QUALITY: Record<string, string> = {
  "openai/gpt-image-2": "medium",
};

// Input tokens, billed on top of the image for the models priced per token.
// The prompt, at the 2000-character cap, is ~500 tokens in English and up to
// ~1000 in scripts that tokenize worse, so each allowance is the worst case:
//   - gpt-image-2: 1000 prompt tokens at $5 per 1M = $0.005. It takes no
//     input image, so its $8 per 1M image-input rate never applies.
//     Negligible on a high image, but it doubles the cost of a low one;
//   - nano-banana-pro: 1000 prompt tokens plus three input images of 560
//     tokens each (the most its image_input takes: the upload and two
//     references), at $2 per 1M = $0.00536. It was one image, $0.00312,
//     until references were exposed (2026-09-18).
const IMAGE_PROMPT_COST_USD: Record<string, number> = {
  "openai/gpt-image-2": 0.005,
  "google/nano-banana-pro": 0.00536,
  // Not tokens: $0.0072 per input image, at most three (the upload and two
  // references, its registry cap).
  "bytedance/seedream-5.5": 0.0216,
};

// For a model missing from the table above. Priced high on purpose: the old
// fallback was the cheapest bucket, so a new model that nobody priced went on
// sale at a loss the day it was added.
const UNKNOWN_IMAGE_COST_USD = 0.05;

// Each table model's default size, i.e. its `defaultValue` in
// cloudflare-models.ts — what an unlisted or missing size prices at.
const IMAGE_DEFAULT_SIZE: Record<string, string> = {
  "google/nano-banana-pro": "2K",
  "google/nano-banana-2-1": "2K",
  "google/nano-banana-3": "2K",
  "bytedance/seedream-5.5": "2K",
  "openai/gpt-image-2": "1024x1024",
  "bytedance/seedream-5-pro": "2K",
};

function dearest(table: Record<string, number>): number {
  return Math.max(...Object.values(table));
}

/** A listed key prices as itself, a missing one as the default, and "auto" or
 *  an unknown spelling as the dearest entry — never cheaper than it might be. */
function quotedCost(table: Record<string, number>, key: string | undefined, fallback: string | undefined): number {
  if (key === "auto") return dearest(table);
  return table[key ?? fallback ?? ""] ?? dearest(table);
}

function imageCostUsd(model: string, size: string | undefined, quality: string | undefined): number {
  const byQuality = IMAGE_QUALITY_COST_USD[model];
  if (byQuality) {
    const picked = quality === "auto" ? undefined : byQuality[quality ?? IMAGE_DEFAULT_QUALITY[model] ?? ""];
    const row = picked ?? Object.values(byQuality).reduce((a, b) => (dearest(a) >= dearest(b) ? a : b));
    return quotedCost(row, size, IMAGE_DEFAULT_SIZE[model]) + (IMAGE_PROMPT_COST_USD[model] ?? 0);
  }

  const cost = IMAGE_COST_USD[model];
  if (cost === undefined) return UNKNOWN_IMAGE_COST_USD;
  const imageUsd = typeof cost === "number" ? cost : quotedCost(cost, size, IMAGE_DEFAULT_SIZE[model]);
  return imageUsd + (IMAGE_PROMPT_COST_USD[model] ?? 0);
}

// Seedance 2.5's 1080p rate, kept out of the table above only because that
// table has no 1080p column for this model — every Seedance 2.5 request now
// runs on kie.ai whatever its resolution (see usesKieAi in aiVideo-backend's
// generation-runner.ts), so 480p and 720p are already quoted off kie's own
// numbers up there and need nothing here.
//
// $0.790/s, kie.ai's pricing table read 2026-09-21. It was $0.570/s when
// read on 2026-08-18 and again on 2026-09-12: kie moved the price, and until
// this was caught a 1080p clip was quoted at about 72% of what it costs us —
// a ~45% realised margin against the 60% target. The 480p and 720p rows of
// the same page still match the table above exactly, which is what says the
// rest of it is current.
//
// The branch below ignores hasReferenceVideo, and that stays deliberate:
// kie prices 1080p-with-reference-video LOWER ($0.475/s), and this file
// doesn't cut a rate on the strength of a price page alone — same reasoning
// as withReferenceVideo above. So that mode over-quotes rather than under-.
const SEEDANCE25_KIE_AI_1080P_COST_USD = 0.79;

// kie.ai's Seedance 2.5 rates with a reference video attached, read off its
// pricing table 2026-10-08. Lower per second than without, but charged on
// the reference footage AND the output: "lower per-second price × (total
// reference-video duration + output duration)" (docs.kie.ai/market/bytedance/
// seedance-2-5). Only usable when the caller knows how long the references
// are — the AI influencer's "Replace in the clip", whose one reference is the
// measured clip. The composer doesn't measure its references, so it keeps
// the withReferenceVideo table.
const SEEDANCE25_WITH_VIDEO_COST_USD: Record<string, number> = {
  "480p": 0.085,
  "720p": 0.19,
  "1080p": 0.475,
};

// kie.ai's Seedance 2.0 rates with a reference video attached, billed on the
// clip AND the output: "Unit Price × (Input + Output) Duration" (kie's
// pricing page, 2026-10-08). 1080p is kie's figure, from that page. 480p and
// 720p weren't in the screenshot: they are derived from their no-video
// rates at the ratio every visible row shows (with-video is 0.60-0.615 of
// no-video, on 2.0 and 2.5 alike) and rounded UP, so a guess can't sell a run
// below cost. Replace them with kie's figures once read.
const SEEDANCE20_WITH_VIDEO_COST_USD: Record<string, number> = {
  "480p": 0.06,
  "720p": 0.13,
  "1080p": 0.31,
};

// The AI influencer studio's Wan 3.0 "Replace" (lib/influencer-motion.ts in
// aiVideo-backend): a Wan 3.0 run whose one reference video is the measured
// clip. kie bills Wan 3.0 on "output duration + total duration of reference
// videos" (docs.kie.ai/market/wan/3-0-video) at the composer entry's own
// rates, and the output is as long as the clip.
const WAN3_REPLACE_MODEL_ID = "wan/3.0-replace";

// Vixlens Genjutsu (aiVideo-backend's lib/genjutsu.ts): the same Wan 3.0
// reference task under a model id of its own, billed the same way and at the
// same margin.
const GENJUTSU_MODEL_ID = "vixlens/genjutsu";

// The Editing Studio's AI edit (lib/video-edit.ts in aiVideo-backend). Billed
// on the input stretch AND the output, which is as long as the input: kie's
// page doesn't say how it meters the edit line, while every reseller of the
// same Alibaba model documents "input video duration + output video duration"
// (2026-10-11). The reading that can't undercharge wins until a bill says
// otherwise. Standard margin: this is an ordinary generation.
export const VIDEO_EDIT_MODEL_ID = "wan/2.7-videoedit";

// Kling 4.0 with reference videos. kie bills "Unit Price × (Input + Output)
// Duration", and an input shorter than the output counts as the output's
// length (kie.ai/pricing, 2026-10-23). A total the API couldn't measure is
// priced at the 30s the clips may add up to, the only guess that can't
// undercharge.
const KLING4_MODEL_ID = "kling/4.0";
const KLING4_REFERENCE_VIDEO_MAX_SECONDS = 30;

// Models sold at a published credit rate instead of one derived from cost
// (2026-10-15 repricing). Wan 3.0 is the budget video option next to
// Seedance and is advertised at 10 / 20 / 40 credits a second, so the rate
// is the number on the pricing page rather than whatever the margin formula
// lands on. Against kie's $0.04 / $0.08 / $0.16 that is a 60% gross margin at
// $0.01 a credit, and ~33% on a Starter launch-offer credit ($0.006).
const FIXED_CREDITS_PER_SECOND: Record<string, Record<string, number>> = {
  "alibaba/wan-3.0": { "480p": 10, "720p": 20, "1080p": 40 },
};

// Reference clips on those models are sold at the same rate a second, as kie
// bills them on top of the output (Wan 3.0's referenceVideos in
// cloudflare-models.ts). A total the API couldn't measure is priced at the
// combined ceiling, the only guess that can't undercharge.
const FIXED_RATE_REFERENCE_MAX_SECONDS: Record<string, number> = {
  "alibaba/wan-3.0": 15,
};

function cheapestPerSecond(rates: Record<string, number>): number {
  return Math.min(...Object.values(rates));
}

/**
 * What the provider bills us for a run, in USD — not what the user pays.
 *
 * The Relax queue (aiVideo-backend's lib/unlimited.ts) spends a dollar
 * budget, so it needs the cost itself. Plain per-second and per-image
 * models only, which covers the two Unlimited runs (Wan 3.0 and the cheapest
 * image model); anything else is quoted at the dearest rate its table has.
 */
export function providerCostUsd(input: {
  type: GenerationType;
  model: string;
  durationSeconds?: number;
  resolution?: string;
  imageSize?: string;
  imageQuality?: string;
}): number {
  if (input.type === "text-to-image") {
    return imageCostUsd(input.model, input.imageSize, input.imageQuality);
  }
  const entry = VIDEO_COST_USD[input.model] ?? VIDEO_COST_USD[SEEDANCE2_MODEL_ID];
  const rate = entry.perSecond[input.resolution ?? ""] ?? Math.max(...Object.values(entry.perSecond));
  return Math.max(entry.minSeconds, input.durationSeconds ?? 5) * rate;
}

export function estimateVideoCredits(
  model: string,
  durationSeconds: number,
  resolution: VideoResolution | string,
  options: {
    hasReferenceVideo?: boolean;
    hasReferenceAudio?: boolean;
    hasAudio?: boolean;
    isDraft?: boolean;
    /** Total length of the reference videos, when known: the influencer
     *  studio's "Replace in the clip" (priced at INFLUENCER_REPLACE_GROSS_MARGIN,
     *  see SEEDANCE25_WITH_VIDEO_COST_USD) and Seedance 2.0's reference clip
     *  (see SEEDANCE20_WITH_VIDEO_COST_USD). */
    referenceVideoSeconds?: number;
  } = {},
) {
  // Reference audio raises the assumed length of an auto-duration clip the
  // same way a reference video does (both carry their own timeline the output
  // is fitted to) but NOT the per-second rate, which has only ever been
  // measured for the video mode.
  const effectiveDuration = effectiveVideoSeconds(durationSeconds, {
    hasTimedReference: options.hasReferenceVideo || options.hasReferenceAudio,
  });

  if (model === SEEDANCE_MODEL_ID && options.hasReferenceVideo && options.referenceVideoSeconds !== undefined) {
    const rate =
      SEEDANCE25_WITH_VIDEO_COST_USD[resolution] ?? Math.max(...Object.values(SEEDANCE25_WITH_VIDEO_COST_USD));
    const outputSeconds = Math.max(SEEDANCE_DURATION_MIN, effectiveDuration);
    return creditsForUsd((outputSeconds + options.referenceVideoSeconds) * rate, INFLUENCER_REPLACE_USD_PER_CREDIT);
  }

  // A clip whose length wasn't passed is the output's own length here: the
  // route bills the output on the clip.
  if (model === WAN3_REPLACE_MODEL_ID || model === GENJUTSU_MODEL_ID) {
    const rates = VIDEO_COST_USD["alibaba/wan-3.0"].perSecond;
    const rate = rates[resolution] ?? Math.max(...Object.values(rates));
    const referenceSeconds = options.referenceVideoSeconds ?? effectiveDuration;
    return creditsForUsd((effectiveDuration + referenceSeconds) * rate, INFLUENCER_REPLACE_USD_PER_CREDIT);
  }

  // The input stretch is the output's length too (duration 0 on the wire).
  if (model === VIDEO_EDIT_MODEL_ID) {
    const entry = VIDEO_COST_USD[VIDEO_EDIT_MODEL_ID];
    const rate = entry.perSecond[resolution] ?? Math.max(...Object.values(entry.perSecond));
    const inputSeconds = Math.max(entry.minSeconds, options.referenceVideoSeconds ?? effectiveDuration);
    return creditsForUsd(inputSeconds * 2 * rate, COST_USD_PER_CREDIT);
  }

  // Seedance 2.0 with its reference clip: kie bills the clip's seconds on top
  // of the output's, at the lower with-video rate. A clip whose length isn't
  // known (the composer before it has measured, a /duplicate) is priced at
  // the longest kie accepts, the only guess that can't undercharge.
  if (model === SEEDANCE2_MODEL_ID && options.hasReferenceVideo) {
    const rate =
      SEEDANCE20_WITH_VIDEO_COST_USD[resolution] ?? Math.max(...Object.values(SEEDANCE20_WITH_VIDEO_COST_USD));
    const outputSeconds = Math.max(SEEDANCE2_DURATION_MIN, effectiveDuration);
    const referenceSeconds = Math.min(
      SEEDANCE2_REFERENCE_VIDEO_MAX_SECONDS,
      Math.max(SEEDANCE2_REFERENCE_VIDEO_MIN_SECONDS, options.referenceVideoSeconds ?? SEEDANCE2_REFERENCE_VIDEO_MAX_SECONDS),
    );
    return creditsForUsd((outputSeconds + referenceSeconds) * rate, COST_USD_PER_CREDIT);
  }

  if (model === SEEDANCE_MODEL_ID && resolution === "1080p") {
    return Math.max(
      creditsFor(SEEDANCE_DURATION_MIN, SEEDANCE25_KIE_AI_1080P_COST_USD, SEEDANCE25_USD_PER_CREDIT),
      creditsFor(effectiveDuration, SEEDANCE25_KIE_AI_1080P_COST_USD, SEEDANCE25_USD_PER_CREDIT),
    );
  }

  if (model === KLING4_MODEL_ID && options.hasReferenceVideo) {
    const entry = VIDEO_COST_USD[KLING4_MODEL_ID];
    const rates = entry.withReferenceVideo!;
    const rate = rates[resolution] ?? Math.max(...Object.values(rates));
    const outputSeconds = Math.max(entry.minSeconds, effectiveDuration);
    const inputSeconds = Math.max(
      outputSeconds,
      Math.min(KLING4_REFERENCE_VIDEO_MAX_SECONDS, options.referenceVideoSeconds ?? KLING4_REFERENCE_VIDEO_MAX_SECONDS),
    );
    return creditsForUsd((outputSeconds + inputSeconds) * rate, COST_USD_PER_CREDIT);
  }

  const fixedRates = FIXED_CREDITS_PER_SECOND[model];
  if (fixedRates) {
    const perSecond = fixedRates[resolution] ?? Math.max(...Object.values(fixedRates));
    const minSeconds = VIDEO_COST_USD[model]?.minSeconds ?? 1;
    const referenceMax = FIXED_RATE_REFERENCE_MAX_SECONDS[model] ?? 0;
    const referenceSeconds = options.hasReferenceVideo
      ? Math.min(referenceMax, options.referenceVideoSeconds ?? referenceMax)
      : 0;
    return Math.ceil((Math.max(minSeconds, effectiveDuration) + referenceSeconds) * perSecond - ROUNDING_EPSILON);
  }

  const clipRates = VIDEO_CLIP_COST_USD[model];
  if (clipRates) {
    const clipUsd = clipRates[resolution] ?? Math.max(...Object.values(clipRates));
    return creditsForUsd(clipUsd, COST_USD_PER_CREDIT);
  }

  // A model in the catalog but missing from VIDEO_COST_USD used to throw
  // here ("cannot read properties of undefined"), which surfaced as a 500 on
  // the generate endpoints and blocked the model entirely rather than just
  // mispricing it. Fall back to the Seedance 2.0 table, a mid-priced model
  // with every resolution up to 4K, so a pricing gap can't take a model
  // offline again.
  const entry = VIDEO_COST_USD[model] ?? VIDEO_COST_USD[SEEDANCE2_MODEL_ID];
  const useVideoRates = options.hasReferenceVideo && entry.withReferenceVideo;
  const rates = useVideoRates
    ? entry.withReferenceVideo!
    : options.hasAudio && entry.withAudio
      ? entry.withAudio
      : entry.perSecond;
  const minSeconds = useVideoRates
    ? (entry.minSecondsWithReferenceVideo ?? entry.minSeconds)
    : entry.minSeconds;
  // Draft discounts one resolution's own rate rather than swapping in a whole
  // table: a resolution with no draft price (Flux 3 at 1080p) has to keep its
  // full rate, not fall through to the cheapest draft one.
  const draftRate = options.isDraft && !useVideoRates ? entry.withDraft?.[resolution] : undefined;
  const perSecond = draftRate ?? rates[resolution] ?? Math.max(...Object.values(rates));
  const floorRates = draftRate !== undefined ? entry.withDraft! : rates;
  const usdPerCredit = model === SEEDANCE_MODEL_ID ? SEEDANCE25_USD_PER_CREDIT : COST_USD_PER_CREDIT;
  return Math.max(
    creditsFor(minSeconds, cheapestPerSecond(floorRates), usdPerCredit),
    creditsFor(effectiveDuration, perSecond, usdPerCredit),
  );
}

/**
 * `settings` is the size/quality the user actually picked, straight out of
 * the model's own registry field (`size`, `imageSize` or `resolution` — the
 * three spellings different providers use for the same idea, see
 * cloudflare-models.ts). Omit it and every model bills at its default size
 * and quality. Quality only moves the price of the models the provider bills
 * per token (IMAGE_QUALITY_COST_USD); everywhere else it is ignored.
 */
export function estimateImageCredits(
  model: string,
  settings: { size?: string; quality?: string } = {},
) {
  return imageCreditsFor(imageCostUsd(model, settings.size, settings.quality));
}

/**
 * Pulls the size/quality out of a model's parameter bag. Providers spell the
 * same idea three different ways in cloudflare-models.ts — Recraft/ByteDance/
 * OpenAI use `size`, Google `imageSize`, xAI `resolution` — so the caller
 * shouldn't have to know which one a given model happens to use. First one
 * present wins; no model defines more than one.
 */
export function imageSettingsFromParameters(
  parameters: Record<string, unknown>,
): { size?: string; quality?: string } {
  const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined);
  return {
    size: str(parameters.size) ?? str(parameters.imageSize) ?? str(parameters.resolution),
    quality: str(parameters.quality),
  };
}

/**
 * Whether a saved parameter blob asked for a soundtrack.
 *
 * Three spellings, because the registry mirrors each provider's own: Kling
 * 3.0 Omni calls it `audio`, Kling 3.0 and 2.6 call it `sound`, Seedance
 * calls it `generateAudio`. Read here rather than at each call site, so a
 * fourth spelling only has to be added in one place.
 */
export function hasAudioFromParameters(parameters: Record<string, unknown>): boolean {
  return parameters.audio === true || parameters.sound === true || parameters.generateAudio === true;
}

/** Whether a saved parameter blob asked for draft mode — one spelling across
 *  the registry so far (Flux 3 Video and P-Video both call it `draft`). */
export function isDraftFromParameters(parameters: Record<string, unknown>): boolean {
  return parameters.draft === true;
}

export function estimateCreditsForRequest(input: {
  type: GenerationType;
  model: string;
  durationSeconds?: number;
  resolution?: string;
  hasReferenceVideo?: boolean;
  hasReferenceAudio?: boolean;
  /** Total reference-video length, when measured. See estimateVideoCredits. */
  referenceVideoSeconds?: number;
  /** Whether a soundtrack was asked for — a separate charge on Kling. Read
   *  off the saved parameters with hasAudioFromParameters. */
  hasAudio?: boolean;
  /** Whether draft mode was asked for — cheaper on Flux 3 and P-Video. Read
   *  off the saved parameters with isDraftFromParameters. */
  isDraft?: boolean;
  /** Image only — the picked size and quality. See estimateImageCredits. */
  imageSize?: string;
  imageQuality?: string;
}) {
  if (input.type === "text-to-image") {
    return estimateImageCredits(input.model, { size: input.imageSize, quality: input.imageQuality });
  }
  return estimateVideoCredits(
    input.model,
    input.durationSeconds ?? 5,
    (input.resolution ?? "720p") as VideoResolution,
    {
      hasReferenceVideo: input.hasReferenceVideo,
      hasReferenceAudio: input.hasReferenceAudio,
      referenceVideoSeconds: input.referenceVideoSeconds,
      hasAudio: input.hasAudio,
      isDraft: input.isDraft,
    },
  );
}
