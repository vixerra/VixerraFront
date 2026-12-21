"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { Clock, Gift, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  isPendingPlanBonus,
  useSpinWheel,
  useWheel,
  WHEEL_RETURN_PATH,
  type WheelPrize,
  type WheelPrizeKind,
  type WheelState,
} from "@/hooks/use-wheel";
import { TIER_INFO, type Tier } from "@/lib/constants";
import { appHref } from "@/lib/hosts";
import { cn, formatCredits } from "@/lib/utils";

const SIZE = 300;
const RADIUS = SIZE / 2 - 6;
const CENTER = SIZE / 2;
/** Whole turns before landing, so the stop reads as chance, not aim. */
const TURNS = 6;
const SPIN_MS = 5200;

/** Where a held plan bonus is spent. */
const CHOOSE_PLAN_HREF = appHref("/settings/billing");

function polar(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)] as const;
}

/** Slice i, clockwise from the top. SVG's 0deg points right, hence -90. */
function slicePath(i: number, count: number) {
  const step = 360 / count;
  const [x0, y0] = polar(i * step - 90, RADIUS);
  const [x1, y1] = polar((i + 1) * step - 90, RADIUS);
  return `M ${CENTER} ${CENTER} L ${x0} ${y0} A ${RADIUS} ${RADIUS} 0 0 1 ${x1} ${y1} Z`;
}

/** "Creator or Studio", from the API's plan_bonus.tiers. */
function planNames(tiers: string[]) {
  const labels = tiers.map((t) => TIER_INFO[t as Tier]?.label ?? t);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}` : (labels[0] ?? "a plan");
}

/** Ticks once a second while mounted. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** 47:59:12 — what's left of a plan bonus's window. */
function Countdown({ until, className }: { until: string; className?: string }) {
  const now = useNow();
  const left = Math.max(0, new Date(until).getTime() - now);
  const s = Math.floor(left / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className={cn("font-mono tabular-nums", className)}>
      {pad(Math.floor(s / 3600))}:{pad(Math.floor((s % 3600) / 60))}:{pad(s % 60)}
    </span>
  );
}

const SLICE_STYLE: Record<WheelPrizeKind, (i: number) => { fill: string; ink: string }> = {
  // Credit slices alternate lime and dark; plan bonuses are all violet, so
  // the two kinds read apart at a glance, before the spin.
  credits: (i) =>
    i % 2 === 0
      ? { fill: "var(--color-brand)", ink: "var(--color-on-brand)" }
      : { fill: "var(--color-surface-2)", ink: "var(--color-ink)" },
  plan_bonus: () => ({ fill: "var(--color-accent-hot)", ink: "white" }),
};

function Wheel({
  prizes,
  rotation,
  durationMs,
  onSettled,
}: {
  prizes: WheelPrize[];
  rotation: number;
  durationMs: number;
  onSettled: () => void;
}) {
  const step = 360 / prizes.length;
  let creditIndex = 0;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px]">
      {/* The pointer: the slice under it is the prize. */}
      <div
        className="absolute top-[-6px] left-1/2 z-10 -translate-x-1/2 drop-shadow-md"
        aria-hidden="true"
      >
        <svg width="28" height="34" viewBox="0 0 28 34">
          <path d="M14 33 L2.5 8 A12.5 12.5 0 1 1 25.5 8 Z" fill="white" stroke="var(--color-surface-3)" strokeWidth="2" />
          <circle cx="14" cy="12" r="4.5" fill="var(--color-accent-hot)" />
        </svg>
      </div>

      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="h-full w-full"
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: `transform ${durationMs}ms cubic-bezier(0.12, 0.8, 0.1, 1)`,
        }}
        onTransitionEnd={onSettled}
        role="img"
        aria-label={`Gift wheel: ${prizes
          .map((p) => (p.kind === "plan_bonus" ? `${p.credits} bonus credits with a plan` : `${p.credits} credits`))
          .join(", ")}`}
      >
        <circle cx={CENTER} cy={CENTER} r={RADIUS + 5} fill="var(--color-surface-3)" />
        {prizes.map((prize, i) => {
          const bonus = prize.kind === "plan_bonus";
          const { fill, ink } = SLICE_STYLE[prize.kind](bonus ? 0 : creditIndex++);
          const mid = i * step + step / 2;
          const [tx, ty] = polar(mid - 90, RADIUS * 0.64);
          return (
            <g key={prize.id}>
              <path d={slicePath(i, prizes.length)} fill={fill} stroke="var(--color-surface-3)" strokeWidth="2" />
              <g transform={`translate(${tx} ${ty}) rotate(${mid})`}>
                <text textAnchor="middle" y="-2" fill={ink} fontSize={bonus ? 21 : 24} fontWeight="900">
                  {bonus ? `+${formatCredits(prize.credits)}` : prize.credits}
                </text>
                <text textAnchor="middle" y="14" fill={ink} fontSize="8.5" fontWeight="800" letterSpacing="1.2" opacity="0.9">
                  {bonus ? "WITH A PLAN" : "CREDITS"}
                </text>
              </g>
            </g>
          );
        })}
        <circle cx={CENTER} cy={CENTER} r="26" fill="var(--color-surface-2)" stroke="var(--color-brand)" strokeWidth="3" />
      </svg>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <Gift className="size-6 text-brand-ink" />
      </div>
    </div>
  );
}

/** What the two kinds of slice pay, said before anyone spins. */
function WheelLegend({ wheel }: { wheel: WheelState }) {
  return (
    <ul className="w-full space-y-1.5 text-caption text-muted">
      <li className="flex items-start gap-2">
        <span className="mt-1 size-2.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
        <span>
          <span className="font-semibold text-ink">Credits</span> — added to your balance right away.
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="mt-1 size-2.5 shrink-0 rounded-full bg-accent-hot" aria-hidden="true" />
        <span>
          <span className="font-semibold text-ink">With a plan</span> — bonus credits added with your first{" "}
          {planNames(wheel.plan_bonus.tiers)} payment within {wheel.plan_bonus.hours} hours. Already on one?
          They&apos;re added right away.
        </span>
      </li>
    </ul>
  );
}

/** A plan bonus waiting for its plan: the amount, the clock, the way to it. */
function PlanBonusCoupon({
  credits,
  expiresAt,
  tiers,
  onChoose,
}: {
  credits: number;
  expiresAt: string;
  tiers: string[];
  onChoose: () => void;
}) {
  return (
    <div className="w-full rounded-xl border border-accent-hot-ink/50 bg-accent-hot/10 p-4 text-center" role="status">
      <p className="font-display text-subheading font-black text-ink">
        +{formatCredits(credits)} bonus credits
      </p>
      <p className="mt-1 text-body-sm text-muted">
        with a {planNames(tiers)} plan. Subscribe before the timer runs out and they&apos;re added with
        your first payment.
      </p>
      <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-surface-3 px-3 py-1.5 text-label font-semibold text-ink">
        <Clock className="size-4 text-accent-hot-ink" aria-hidden="true" />
        <Countdown until={expiresAt} />
      </p>
      <Link
        href={CHOOSE_PLAN_HREF}
        prefetch={false}
        onClick={onChoose}
        className={buttonVariants({ variant: "accent", className: "mt-4 w-full" })}
      >
        Choose a plan
      </Link>
    </div>
  );
}

/** Credits on the balance: from a credit slice, or a plan bonus already paid. */
function CreditsWon({ credits, bonus, onClose }: { credits: number; bonus: boolean; onClose: () => void }) {
  return (
    <div className="w-full rounded-xl border border-brand-ink/40 bg-brand/10 p-4 text-center" role="status">
      <p className="flex items-center justify-center gap-2 font-display text-subheading font-black text-ink">
        <Sparkles className="size-5 text-brand-ink" aria-hidden="true" />+{formatCredits(credits)}
        {bonus ? " bonus credits" : " credits"}
      </p>
      <p className="mt-1 text-body-sm text-muted">Added to your balance. They never expire.</p>
      <Button variant="accent" className="mt-4 w-full" onClick={onClose}>
        Start creating
      </Button>
    </div>
  );
}

/** The account's one spin, whatever became of it. */
function SpinOutcome({ wheel, onClose }: { wheel: WheelState; onClose: () => void }) {
  const spin = wheel.spin!;
  if (spin.kind === "credits" || spin.claimed_at) {
    return <CreditsWon credits={spin.credits} bonus={spin.kind === "plan_bonus"} onClose={onClose} />;
  }
  if (isPendingPlanBonus(spin)) {
    return (
      <PlanBonusCoupon
        credits={spin.credits}
        expiresAt={spin.expires_at}
        tiers={wheel.plan_bonus.tiers}
        onChoose={onClose}
      />
    );
  }
  return (
    <p className="text-center text-body-sm text-muted" role="status">
      Your spin won a +{formatCredits(spin.credits)} plan bonus, and its {wheel.plan_bonus.hours}-hour window
      has closed.
    </p>
  );
}

export function GiftWheelDialog({
  open,
  onOpenChange,
  title = "Your gift wheel",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The exit-intent prompt says why it interrupted (WheelExitIntent). */
  title?: string;
}) {
  const reduceMotion = useReducedMotion();
  const { data: wheel } = useWheel();
  const spin = useSpinWheel();
  const [rotation, setRotation] = useState(0);
  const [phase, setPhase] = useState<"idle" | "spinning" | "settled">("idle");
  const durationMs = reduceMotion ? 600 : SPIN_MS;

  if (!wheel) return null;
  const prizes = wheel.prizes;
  const step = 360 / prizes.length;
  const close = () => onOpenChange(false);

  const start = () => {
    setPhase("spinning");
    spin.mutate(undefined, {
      onSuccess: (res) => {
        // Land the middle of slice `index` under the pointer, after TURNS
        // full turns, a little off-centre so it doesn't look placed.
        const jitter = (Math.random() - 0.5) * step * 0.6;
        const landing = 360 - (res.index * step + step / 2) + jitter;
        setRotation((current) => current - (current % 360) + TURNS * 360 + landing);
      },
      onError: () => setPhase("idle"),
    });
  };

  const settled = () => {
    if (phase !== "spinning" || !spin.data) return;
    setPhase("settled");
    spin.markSpun(spin.data);
  };

  // The outcome shows once the wheel has stopped, or straight away for an
  // account that spun on an earlier visit.
  const showOutcome = wheel.spin !== null && phase !== "spinning";

  return (
    <Modal
      open={open}
      // No closing mid-spin: the prize is already decided, but the reveal is the point.
      onOpenChange={(next) => (phase === "spinning" ? undefined : onOpenChange(next))}
      title={title}
      description="One free spin per account."
      className="max-w-md"
    >
      <div className="flex flex-col items-center gap-5 pt-2">
        <Wheel prizes={prizes} rotation={rotation} durationMs={durationMs} onSettled={settled} />

        {showOutcome ? (
          <SpinOutcome wheel={wheel} onClose={close} />
        ) : (
          <>
            <WheelLegend wheel={wheel} />
            {!wheel.signed_in ? (
              // A visitor: the spin is tied to an account, so they make one
              // first and land back on this wheel (WHEEL_RETURN_PATH).
              <div className="w-full text-center">
                <Link
                  href={appHref(`/signup?next=${encodeURIComponent(WHEEL_RETURN_PATH)}`)}
                  prefetch={false}
                  className={buttonVariants({ variant: "accent", size: "lg", className: "w-full" })}
                >
                  Sign up to spin
                </Link>
                <p className="mt-3 text-body-sm text-muted">
                  Already have an account?{" "}
                  <Link
                    href={appHref(`/login?next=${encodeURIComponent(WHEEL_RETURN_PATH)}`)}
                    prefetch={false}
                    className="font-semibold text-brand-ink underline-offset-4 hover:underline"
                  >
                    Log in to spin
                  </Link>
                </p>
              </div>
            ) : (
              <div className="w-full text-center">
                <Button
                  variant="accent"
                  size="lg"
                  className="w-full"
                  onClick={start}
                  disabled={phase === "spinning"}
                >
                  {phase === "spinning" ? "Spinning…" : "Spin the wheel"}
                </Button>
                {spin.isError && (
                  <p className="mt-2 text-caption text-accent" role="alert">
                    {spin.error.message}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/**
 * The header's gift button. Shown until the account has spun, then again
 * while a plan bonus is waiting for its plan, with the time it has left.
 * The dialog stays mounted while open so the result can be read after the
 * spin lands.
 */
export function GiftWheelButton({ className }: { className?: string }) {
  const { data: wheel } = useWheel();
  const [open, setOpen] = useState(false);

  // Back from signing up or in to spin (WHEEL_RETURN_PATH): open the wheel
  // straight away, once, and drop ?spin so a reload doesn't reopen it.
  const canSpin = Boolean(wheel?.signed_in && !wheel.spin);
  useEffect(() => {
    if (!canSpin) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("spin") !== "1") return;
    url.searchParams.delete("spin");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot, driven by the URL
    setOpen(true);
  }, [canSpin]);

  if (!wheel) return null;
  const pending = isPendingPlanBonus(wheel.spin) ? wheel.spin : null;
  if (wheel.spin && !pending && !open) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        // The label is hidden on phones, where only the gift icon shows.
        aria-label={pending ? `Your +${formatCredits(pending.credits)} plan bonus` : "Free spin"}
        className={cn(
          "relative inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-label font-semibold transition-colors",
          pending
            ? "border-accent-hot-ink/50 bg-accent-hot/10 text-accent-hot-ink hover:border-accent-hot-ink hover:bg-accent-hot/20"
            : "border-brand-ink/40 bg-brand/10 text-brand-ink hover:border-brand-ink hover:bg-brand/20",
          className,
        )}
      >
        <Gift className="size-4" aria-hidden="true" />
        {pending ? (
          <span className="hidden sm:inline">
            +{formatCredits(pending.credits)} · <Countdown until={pending.expires_at} />
          </span>
        ) : (
          <span className="hidden sm:inline">Free spin</span>
        )}
        <span
          className="absolute -top-1 -right-1 size-2.5 rounded-full bg-accent-hot motion-safe:animate-status-pulse"
          aria-hidden="true"
        />
      </button>
      <GiftWheelDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
