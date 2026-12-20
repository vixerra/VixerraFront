"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { Gift, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  useSpinWheel,
  useWheel,
  WHEEL_RETURN_PATH,
  type SpinResult,
  type WheelPrize,
} from "@/hooks/use-wheel";
import { appHref } from "@/lib/hosts";
import { cn, formatCredits } from "@/lib/utils";

const SIZE = 300;
const RADIUS = SIZE / 2 - 6;
const CENTER = SIZE / 2;
/** Whole turns before landing, so the stop reads as chance, not aim. */
const TURNS = 6;
const SPIN_MS = 5200;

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
  const top = Math.max(...prizes.map((p) => p.credits));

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
        aria-label={`Gift wheel: ${prizes.map((p) => `${p.credits} credits`).join(", ")}`}
      >
        <circle cx={CENTER} cy={CENTER} r={RADIUS + 5} fill="var(--color-surface-3)" />
        {prizes.map((prize, i) => {
          const jackpot = prize.credits === top;
          const fill = jackpot
            ? "var(--color-accent-hot)"
            : i % 2 === 0
              ? "var(--color-brand)"
              : "var(--color-surface-2)";
          const ink = jackpot ? "white" : i % 2 === 0 ? "var(--color-on-brand)" : "var(--color-ink)";
          const mid = i * step + step / 2;
          const [tx, ty] = polar(mid - 90, RADIUS * 0.64);
          return (
            <g key={prize.id}>
              <path d={slicePath(i, prizes.length)} fill={fill} stroke="var(--color-surface-3)" strokeWidth="2" />
              <g transform={`translate(${tx} ${ty}) rotate(${mid})`}>
                <text textAnchor="middle" y="-2" fill={ink} fontSize="26" fontWeight="900">
                  {prize.credits}
                </text>
                <text textAnchor="middle" y="16" fill={ink} fontSize="10" fontWeight="700" letterSpacing="1.5" opacity="0.85">
                  CREDITS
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

function GiftWheelDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const reduceMotion = useReducedMotion();
  const { data: wheel } = useWheel();
  const spin = useSpinWheel();
  const [rotation, setRotation] = useState(0);
  const [phase, setPhase] = useState<"idle" | "spinning" | "won">("idle");
  const [result, setResult] = useState<SpinResult | null>(null);
  const durationMs = reduceMotion ? 600 : SPIN_MS;

  if (!wheel) return null;
  const prizes = wheel.prizes;
  const step = 360 / prizes.length;
  const alreadySpun = phase === "idle" && wheel.spin !== null;

  const start = () => {
    setPhase("spinning");
    spin.mutate(undefined, {
      onSuccess: (res) => {
        setResult(res);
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
    if (phase !== "spinning" || !result) return;
    setPhase("won");
    spin.markSpun(result);
  };

  return (
    <Modal
      open={open}
      // No closing mid-spin: the prize is already credited, but the reveal is the point.
      onOpenChange={(next) => (phase === "spinning" ? undefined : onOpenChange(next))}
      title="Your gift wheel"
      description="One free spin per account. Every slice wins credits."
      className="max-w-md"
    >
      <div className="flex flex-col items-center gap-6 pt-2">
        <Wheel prizes={prizes} rotation={rotation} durationMs={durationMs} onSettled={settled} />

        {phase === "won" && result ? (
          <div className="w-full rounded-xl border border-brand-ink/40 bg-brand/10 p-4 text-center" role="status">
            <p className="flex items-center justify-center gap-2 font-display text-subheading font-black text-ink">
              <Sparkles className="size-5 text-brand-ink" aria-hidden="true" />+{formatCredits(result.credits)} credits
            </p>
            <p className="mt-1 text-body-sm text-muted">Added to your balance. They never expire.</p>
            <Button variant="accent" className="mt-4 w-full" onClick={() => onOpenChange(false)}>
              Start creating
            </Button>
          </div>
        ) : alreadySpun ? (
          <p className="text-center text-body-sm text-muted" role="status">
            You&apos;ve had your spin — it won you{" "}
            <span className="font-semibold text-ink">{formatCredits(wheel.spin!.credits)} credits</span>.
          </p>
        ) : !wheel.signed_in ? (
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
      </div>
    </Modal>
  );
}

/**
 * The header's gift button. Shown until the account has spun; the dialog
 * stays mounted while open so the result can be read after the spin lands.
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

  if (!wheel || (wheel.spin && !open)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        // The label is hidden on phones, where only the gift icon shows.
        aria-label="Free spin"
        className={cn(
          "relative inline-flex items-center gap-2 rounded-lg border border-brand-ink/40 bg-brand/10 px-2.5 py-1.5 text-label font-semibold text-brand-ink transition-colors hover:border-brand-ink hover:bg-brand/20",
          className,
        )}
      >
        <Gift className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Free spin</span>
        <span
          className="absolute -top-1 -right-1 size-2.5 rounded-full bg-accent-hot motion-safe:animate-status-pulse"
          aria-hidden="true"
        />
      </button>
      <GiftWheelDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
