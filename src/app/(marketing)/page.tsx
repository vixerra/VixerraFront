import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { faqPageJsonLd, HOME_FAQS } from "@/lib/faqs";
import { softwareApplicationJsonLd } from "@/lib/structured-data";

import { Hero } from "@/components/landing/hero";
import { PlansSection } from "@/components/landing/plans-section";
import { SeedancePromoBanner } from "@/components/landing/seedance-promo-banner";
import { Wan3UnlimitedBanner } from "@/components/landing/wan3-unlimited-banner";
import { FeatureLaunches } from "@/components/landing/feature-launches";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LightBeam } from "@/components/marketing/light-beam";
import { ModelStrip } from "@/components/landing/model-strip";
import { Personas } from "@/components/landing/personas";
import { CreatorUseCases } from "@/components/landing/creator-use-cases";
import { TrustBar } from "@/components/landing/trust-bar";
import { Testimonials } from "@/components/landing/testimonials";
import { FaqAccordion } from "@/components/landing/faq-accordion";
import { CtaSection } from "@/components/landing/cta-section";
import { LandingStickyCta } from "@/components/landing/landing-sticky-cta";
import { WheelExitIntent } from "@/components/wheel/wheel-exit-intent";
import { HOME_PROMO } from "@/lib/home-promo";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function LandingPage() {
  return (
    <>
      {/* Product and pricing, plus the FAQ block further down this page — all
          emitted from the same data the page renders (TIER_INFO, HOME_FAQS)
          rather than restated. Organization and WebSite come from the
          marketing layout. */}
      <JsonLd data={[softwareApplicationJsonLd, faqPageJsonLd(HOME_FAQS)]} />
      {/* Proof first, then what's new, then the one current offer: who
          already uses it and whose models it runs, the launches (new models
          and features in one carousel), and a single promo. The plans come
          once, near the end, for visitors who've seen enough to want them. */}
      <Hero />
      <TrustBar />
      <FeatureLaunches />
      {HOME_PROMO === "wan3-unlimited" && <Wan3UnlimitedBanner />}
      {HOME_PROMO === "seedance" && <SeedancePromoBanner />}
      <HowItWorks />

      <LightBeam className="container-page" />
      <ModelStrip />

      <Personas />
      <CreatorUseCases />
      <Testimonials />
      <PlansSection />
      <FaqAccordion />
      <CtaSection />
      <LandingStickyCta />
      <WheelExitIntent />
    </>
  );
}
