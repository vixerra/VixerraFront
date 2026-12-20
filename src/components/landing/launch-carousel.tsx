"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type LaunchSlide = { id: string; label: string; content: ReactNode };

const AUTOPLAY_MS = 8000;

/**
 * The landing page's feature launches, one card at a time. A native
 * scroll-snap track, so touch swipe and trackpad scroll work with no gesture
 * code; the tabs and arrows just scroll it. Auto-advances only while nobody
 * is pointing at or focused in it (WCAG 2.2.2), only while it's on screen,
 * never under reduced motion, and not while the tab is hidden.
 */
export function LaunchCarousel({ slides }: { slides: LaunchSlide[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [trackHeight, setTrackHeight] = useState<number>();
  const reduceMotion = useReducedMotion();

  const goTo = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const count = track.children.length;
    const next = ((index % count) + count) % count;
    track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
  }, []);

  // The track's position is the source of truth, so a swipe updates the tabs.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        setActive(Math.round(track.scrollLeft / Math.max(track.clientWidth, 1))),
      );
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      track.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Only counts down while on screen, so nobody scrolls down to find the
  // first slide already gone.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.5,
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // On phones the tabs scroll sideways: keep the active one in view. Scrolls
  // the tab row only — scrollIntoView would also move the page.
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.children[active] as HTMLElement | undefined;
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  // Below md the track is as tall as the slide on screen, not the tallest
  // one: on a phone the slides stack into very different heights, and
  // stretching them all to the tallest left a screen of empty card under the
  // short ones. From md up the slides are side-by-side layouts of similar
  // height, so they stay stretched and the page doesn't jump on autoplay.
  useEffect(() => {
    const slide = trackRef.current?.children[active] as HTMLElement | undefined;
    if (!slide) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const observer = new ResizeObserver(() =>
      setTrackHeight(wide.matches ? undefined : slide.offsetHeight),
    );
    observer.observe(slide);
    return () => observer.disconnect();
  }, [active]);

  const autoplay = inView && !paused && !reduceMotion && slides.length > 1;

  useEffect(() => {
    if (!autoplay) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") goTo(active + 1);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [active, autoplay, goTo]);

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="New on Vixlens"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        {/* Too wide for a phone: it scrolls sideways there, bleeding to the
            screen edge, instead of widening the whole page. */}
        <div
          ref={tabsRef}
          role="tablist"
          aria-label="Choose a launch"
          className="relative -mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`launch-slide-${slide.id}`}
              onClick={() => goTo(i)}
              className={cn(
                "relative shrink-0 overflow-hidden rounded-full border px-3.5 py-2 font-mono whitespace-nowrap sm:px-4 sm:py-1.5 text-[11px] tracking-[0.18em] uppercase transition-colors",
                i === active
                  ? "border-brand-ink/60 bg-brand/10 text-brand-ink"
                  : "border-line text-muted hover:border-border-strong hover:text-ink",
              )}
            >
              {slide.label}
              {/* Time left on this slide, while it's auto-advancing. */}
              {i === active && autoplay && (
                <span
                  key={active}
                  className="absolute inset-x-0 bottom-0 h-px origin-left bg-brand-ink motion-safe:animate-[launch-progress_8s_linear_forwards]"
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>

        {/* Phones swipe the track instead. */}
        <div className="hidden gap-2 sm:flex">
          <ArrowButton label="Previous launch" onClick={() => goTo(active - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </ArrowButton>
          <ArrowButton label="Next launch" onClick={() => goTo(active + 1)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </ArrowButton>
        </div>
      </div>

      <div
        ref={trackRef}
        style={{ height: trackHeight }}
        className="flex snap-x snap-mandatory items-start overflow-x-auto md:items-stretch overflow-y-hidden overscroll-x-contain transition-[height] duration-300 ease-out motion-reduce:transition-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, i) => (
          <div
            key={slide.id}
            id={`launch-slide-${slide.id}`}
            role="tabpanel"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${slides.length}: ${slide.label}`}
            // Off-screen slides stay out of the tab order.
            inert={i !== active}
            // Hidden slides' looping animations (the drifting stills under a
            // glass button) would otherwise keep repainting off screen.
            className="w-full shrink-0 snap-center snap-always [&[inert]_*]:[animation-play-state:paused]"
          >
            {slide.content}
          </div>
        ))}
      </div>
    </div>
  );
}

function ArrowButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-brand-ink/60 hover:text-ink"
    >
      {children}
    </button>
  );
}
