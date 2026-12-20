"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

const CACHE_KEY = "home_banner_slider_cache_v1";

function readCachedBanners() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.banners)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedBanners(banners, version) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ banners, version: version || "", savedAt: Date.now() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export default function HomeBannerSlider() {
  const [slides, setSlides] = useState([]);
  const [version, setVersion] = useState("");
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);

  useEffect(() => {
    let active = true;

    const cached = readCachedBanners();
    if (cached?.banners?.length) {
      const validCached = cached.banners
        .filter((s) => s?.imageUrl || s?.url || s?.image)
        .slice(0, 3);
      setSlides(validCached);
      setVersion(cached.version || "");
      setLoading(false);
    }

    const loadBanners = async () => {
      try {
        const res = await fetch("/api/banners");
        const data = await res.json();
        if (!active || !res.ok || !data.success || !Array.isArray(data.banners)) {
          return;
        }

        const validSlides = data.banners
          .filter((s) => s?.imageUrl || s?.url || s?.image)
          .slice(0, 3);

        const nextVersion =
          data.version ||
          validSlides
            .map((s) => `${s._id || ""}:${s.updatedAt || s.createdAt || ""}`)
            .join("|");

        const prevVersion =
          cached?.version ||
          (cached?.banners || [])
            .map((s) => `${s._id || ""}:${s.updatedAt || s.createdAt || ""}`)
            .join("|");

        if (!cached || nextVersion !== prevVersion) {
          setSlides(validSlides);
          setVersion(nextVersion);
          setActiveIndex(0);
          writeCachedBanners(validSlides, nextVersion);
        }
      } catch (err) {
        console.error("[HOME SLIDER FETCH ERROR]", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadBanners();
    return () => {
      active = false;
    };
  }, []);

  const totalSlides = slides.length;

  const goNext = useCallback(() => {
    if (totalSlides <= 1) return;
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    if (totalSlides <= 1) return;
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  useEffect(() => {
    if (totalSlides <= 1 || paused) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 3500);

    return () => clearInterval(timer);
  }, [totalSlides, paused]);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (Math.abs(diff) > 40) {
      diff > 0 ? goNext() : goPrev();
    }
    touchStartX.current = null;
  };

  if (loading) {
    return (
      <div className="w-full aspect-[4/3] sm:aspect-[16/9] md:aspect-[16/7] max-h-[460px] bg-[#111111] border border-zinc-800/90 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-yellow-400" />
      </div>
    );
  }

  if (totalSlides === 0) {
    return null;
  }

  const safeIndex = activeIndex % totalSlides;

  return (
    <section
      aria-label="Featured Banners"
      data-banner-version={version}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full overflow-hidden bg-[#0b0b0b] border border-zinc-800/90 shadow-xl group select-none"
    >
      <div
        className="flex transition-transform duration-700 ease-in-out"
        style={{ transform: `translateX(-${safeIndex * 100}%)` }}
      >
        {slides.map((slide, idx) => {
          const desktopSrc = slide.imageUrl || slide.url || slide.image;
          const mobileSrc = slide.mobileImageUrl || desktopSrc;

          return (
            <div
              key={slide._id || idx}
              className="w-full shrink-0 relative aspect-[4/3] sm:aspect-[16/9] md:aspect-[16/7] max-h-[460px]"
            >
              <Link href={slide.redirectUrl || "/collections"} className="block w-full h-full">
                <picture className="block w-full h-full">
                  <source media="(max-width: 639px)" srcSet={mobileSrc} />
                  <img
                    src={desktopSrc}
                    alt={slide.title || `Banner slide ${idx + 1}`}
                    className="w-full h-full object-cover object-center"
                    loading={idx === 0 ? "eager" : "lazy"}
                    decoding={idx === 0 ? "sync" : "async"}
                  />
                </picture>
                {slide.title && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5 pb-10 sm:p-6 sm:pb-12">
                    <p className="text-white text-sm sm:text-xl md:text-2xl font-extrabold tracking-tight drop-shadow-sm line-clamp-1">
                      {slide.title}
                    </p>
                  </div>
                )}
              </Link>
            </div>
          );
        })}
      </div>

      {totalSlides > 1 && (
        <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-black/50 px-3 py-1.5 rounded-full border border-zinc-800/80 backdrop-blur-xs">
          {slides.map((slide, idx) => (
            <button
              key={slide._id || idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                safeIndex === idx
                  ? "w-6 bg-yellow-400"
                  : "w-2 bg-zinc-500 hover:bg-zinc-300"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}