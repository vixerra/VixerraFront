import Link from "next/link";
import { CalendarX, ShieldCheck, Zap, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The four doubts that stop a visitor at the plan cards — is this payment
 * safe, am I stuck with it, how long until I can use it, what if it isn't
 * for me — answered in one row right under them. Every line is true of the
 * Stripe flow as it stands: checkout is Stripe's page, cancelling is a
 * button in billing, credits are granted by the payment webhook, and the
 * refund policy is a real page.
 */
export function PlanReassurance({ className }: { className?: string }) {
  const items = [
    { icon: ShieldCheck, label: "Secure checkout by Stripe" },
    { icon: CalendarX, label: "Cancel anytime from your account" },
    { icon: Zap, label: "Credits added as soon as you pay" },
  ];
  return (
    <ul
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-caption text-muted sm:text-body-sm",
        className,
      )}
    >
      {items.map(({ icon: Icon, label }) => (
        <li key={label} className="inline-flex items-center gap-1.5">
          <Icon className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
          {label}
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <Undo2 className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
        <Link href="/refund-policy" className="underline-offset-4 hover:text-ink hover:underline">
          Clear refund policy
        </Link>
      </li>
    </ul>
  );
}
