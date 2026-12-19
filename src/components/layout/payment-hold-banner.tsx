"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";

/** Shown on every app page while the account's renewal payment has failed.
 *  Premium features are already held by the server (the tier is Free), and
 *  no credits are granted until a payment goes through. This sends the user
 *  to Stripe's billing portal to pay the open invoice or update their card. */
export function PaymentHoldBanner() {
  const { data: me } = useMe();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!me?.paymentHold) return null;

  async function openBilling() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/subscription/portal", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Couldn't open billing.");
      window.location.assign(json.url);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <div
      role="alert"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <p className="font-semibold text-text-primary">Your payment didn&apos;t go through</p>
        <p className="text-sm text-text-secondary">
          Pay or update your payment method to keep using your plan. Premium features are on hold
          until the payment succeeds, and no new credits are added until then.
        </p>
        {error && <p className="text-sm text-error">{error}</p>}
      </div>
      <Button onClick={openBilling} disabled={loading} className="shrink-0">
        {loading ? "Opening…" : "Pay or update payment"}
      </Button>
    </div>
  );
}
