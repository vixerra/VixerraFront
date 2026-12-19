"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { useMe } from "@/hooks/use-me";
import { useInvalidateCredits } from "@/hooks/use-credits";

export type WheelPrize = { id: string; credits: number };

export type WheelState = {
  prizes: WheelPrize[];
  /** False for a visitor: they see the wheel, and sign up to spin it. */
  signed_in: boolean;
  /** This account's spin, null until it has had its one. */
  spin: { prize_id: string; credits: number; created_at: string } | null;
};

export type SpinResult = { index: number; prize_id: string; credits: number };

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
      return res.json();
    },
  });
}

/**
 * The one spin. The server picks the prize and credits it; the caller only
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
            spin: { prize_id: result.prize_id, credits: result.credits, created_at: new Date().toISOString() },
          }
        : old,
    );
  };

  return { ...mutation, markSpun };
}
