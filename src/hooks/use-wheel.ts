"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { useMe } from "@/hooks/use-me";
import { useInvalidateCredits } from "@/hooks/use-credits";

/** credits: paid at the spin. plan_bonus: credited with the first Creator or
 *  Studio payment inside the window (API lib/wheel.ts). */
export type WheelPrizeKind = "credits" | "plan_bonus";

export type WheelPrize = { id: string; kind: WheelPrizeKind; credits: number };

export type WheelSpin = {
  prize_id: string;
  kind: WheelPrizeKind;
  credits: number;
  /** A held plan bonus: when its window closes. Null once paid. */
  expires_at: string | null;
  /** When a plan bonus was credited. */
  claimed_at: string | null;
  created_at: string;
};

export type WheelState = {
  prizes: WheelPrize[];
  /** How long a plan bonus waits, and the plans it comes with. */
  plan_bonus: { hours: number; tiers: string[] };
  /** False for a visitor: they see the wheel, and sign up to spin it. */
  signed_in: boolean;
  /** This account's spin, null until it has had its one. */
  spin: WheelSpin | null;
};

export type SpinResult = {
  index: number;
  prize_id: string;
  kind: WheelPrizeKind;
  credits: number;
  /** Whether the credits are already on the balance. */
  paid: boolean;
  expires_at: string | null;
};

/** A plan bonus still waiting for its plan, and not yet past its window. */
export function isPendingPlanBonus(
  spin: WheelSpin | null | undefined,
): spin is WheelSpin & { expires_at: string } {
  return Boolean(
    spin && spin.kind === "plan_bonus" && !spin.claimed_at && spin.expires_at &&
      new Date(spin.expires_at).getTime() > Date.now(),
  );
}

/** Where a visitor goes to spin: sign up, then straight back to the wheel. */
export const WHEEL_RETURN_PATH = "/dashboard?spin=1";

/** The gift wheel's slices and whether this account has spun (API's
 *  routes/wheel.ts). Also answered for visitors, with signed_in: false.
 *  Keyed by account, so signing in or out refetches it. */
export function useWheel() {
  const { data: me, isLoading } = useMe();
  return useQuery<WheelState>({
    queryKey: ["wheel", me?.id ?? null],
    enabled: !isLoading,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await apiFetch("/api/wheel");
      if (!res.ok) throw new Error("Couldn't load the gift wheel");
      const body = await res.json();
      // An API from before plan bonuses (deploys don't land together):
      // every slice is credits, and the bonus terms take their defaults.
      return {
        ...body,
        prizes: body.prizes.map((p: WheelPrize) => ({ ...p, kind: p.kind ?? "credits" })),
        plan_bonus: body.plan_bonus ?? { hours: 48, tiers: ["creator", "studio"] },
        spin: body.spin ? { ...body.spin, kind: body.spin.kind ?? "credits" } : null,
      } as WheelState;
    },
  });
}

/**
 * The one spin. The server picks the prize and credits or holds it; the caller only
 * animates to `index`. The wheel query is updated only once the animation is
 * done (see markSpun), so the dialog doesn't swap to "already spun" mid-turn.
 */
export function useSpinWheel() {
  const invalidateCredits = useInvalidateCredits();
  const queryClient = useQueryClient();

  const mutation = useMutation<SpinResult, Error>({
    mutationFn: async () => {
      const res = await apiFetch("/api/wheel/spin", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "The wheel didn't spin. Try again.");
      return body as SpinResult;
    },
    onSuccess: () => invalidateCredits(),
    // A 409 means another tab already spun: show that spin instead.
    onError: () => queryClient.invalidateQueries({ queryKey: ["wheel"] }),
  });

  const markSpun = (result: SpinResult) => {
    queryClient.setQueriesData<WheelState>({ queryKey: ["wheel"] }, (old) =>
      old
        ? {
            ...old,
            spin: {
              prize_id: result.prize_id,
              kind: result.kind,
              credits: result.credits,
              expires_at: result.expires_at,
              claimed_at: result.kind === "plan_bonus" && result.paid ? new Date().toISOString() : null,
              created_at: new Date().toISOString(),
            },
          }
        : old,
    );
  };

  return { ...mutation, markSpun };
}
