"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/* ──────────────────────────────────────────────────────────────────────────
 * HeroLogoSpotlight — „Taschenlampen"-Reveal zwischen zwei Logo-Farbwelten.
 *
 * Urversion (Commit b886cbb, 2026-05-29) 1:1 wiederhergestellt:
 * Basis-Ebene cobalt/coral-Emblem (galerie-logo.png), Reveal-Ebene rotes Emblem
 * (galerie-logo-red.png) nur im zeigerfolgenden Lichtkegel; Idle/Touch → Auto-
 * Orbit; prefers-reduced-motion → statisch zentriert. Coral-Bloom am Kegelrand,
 * Vignette für Textlesbarkeit, Eyebrow + CTAs + Hinweis „Наведите…".
 *
 * Einzige Ergänzung ggü. b886cbb: `logoScale` (Admin-Regler für die Logo-Größe;
 * 100 % = formatfüllend wie Original). Inhalte (eyebrow/CTAs) kommen als Props
 * aus der Admin-Konfiguration (page.tsx → getSpotlightConfig()).
 * ────────────────────────────────────────────────────────────────────────── */

interface Props {
  eyebrow?: string;
  ctaPrimaryLabel?: string;
  ctaPrimaryHref?: string;
  ctaSecondaryLabel?: string;
  ctaSecondaryHref?: string;
  /** Logo-Größe in % (100 = formatfüllend wie Original). */
  logoScale?: number;
  baseSrc?: string;
  revealSrc?: string;
}

export function HeroLogoSpotlight({
  eyebrow            = "Vintage with history. Timeless elegance.",
  ctaPrimaryLabel    = "Explore Catalog",
  ctaPrimaryHref     = "/katalog",
  ctaSecondaryLabel,
  ctaSecondaryHref   = "/assistent",
  logoScale          = 100,
  baseSrc            = "/images/galerie-logo.png",
  revealSrc          = "/images/galerie-logo-red.png",
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const mobileRef = useRef(false);
  const scale = Number.isFinite(logoScale) && logoScale > 0 ? logoScale / 100 : 1;

  /* Mobile-Flag (für kräftigeren Auto-Reveal-Orbit, kein Hover auf Touch). */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = (e: MediaQueryListEvent | MediaQueryList) => { mobileRef.current = e.matches; };
    on(mq);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const surface = stage.parentElement;
    if (!surface) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const set = (x: number, y: number) => {
      stage.style.setProperty("--mx", `${x}px`);
      stage.style.setProperty("--my", `${y}px`);
    };
    const recenter = () => {
      const r = stage.getBoundingClientRect();
      set(r.width / 2, r.height / 2);
    };
    recenter();

    let pointerActive = false;
    const onPointer = (e: PointerEvent) => {
      if (reduce || e.pointerType === "touch") return;
      pointerActive = true;
      const r = stage.getBoundingClientRect();
      // The reveal mask is inside the center-scaled logo wrapper. Invert that
      // transform so the visible light stays under the actual pointer.
      set(
        r.width / 2 + (e.clientX - r.left - r.width / 2) / scale,
        r.height / 2 + (e.clientY - r.top - r.height / 2) / scale,
      );
    };
    const onLeave = () => { pointerActive = false; };

    // Foreground text/links cover the background stage. Listen on their common
    // section so the reveal follows the pointer over the whole hero.
    surface.addEventListener("pointermove", onPointer);
    surface.addEventListener("pointerleave", onLeave);

    // Idle-/Touch-Auto-Orbit: Lissajous-Bahn um die Mitte.
    // Mobile: kräftigere Amplitude + pulsierender Lichtkegel → der Reveal deckt
    // das rote Logo passiv & deutlich sichtbar auf (kein Hover auf Touch nötig).
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (!pointerActive) {
        const r = stage.getBoundingClientRect();
        const t = (now - start) / 1000;
        const m = mobileRef.current;
        const amp = m ? 0.30 : 0.20;
        set(
          r.width / 2  + Math.cos(t * 0.55) * r.width  * amp,
          r.height / 2 + Math.sin(t * 0.83) * r.height * amp,
        );
        if (m) {
          const baseR = Math.min(r.width, r.height) * 0.42;
          const pulse  = 1 + Math.sin(t * 1.1) * 0.14;
          stage.style.setProperty("--r", `${Math.round(baseR * pulse)}px`);
        } else {
          stage.style.setProperty("--r", "clamp(150px, 28vmin, 320px)");
        }
      }
      raf = requestAnimationFrame(tick);
    };
    if (!reduce) raf = requestAnimationFrame(tick);

    const onResize = () => { if (!pointerActive) recenter(); };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      surface.removeEventListener("pointermove", onPointer);
      surface.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
    };
  }, [scale]);

  const mask =
    "radial-gradient(circle var(--r, 240px) at var(--mx, 50%) var(--my, 50%), #000 0%, #000 60%, rgba(0,0,0,0) 100%)";

  return (
    <section
      className="hero-spotlight-section relative w-full overflow-hidden"
      style={{ background: "var(--color-cobalt, #1B2566)" }}
    >
      {/* Bühne mit Spotlight-Variablen */}
      <div
        ref={stageRef}
        className="absolute inset-0"
        style={{ ["--r" as string]: "clamp(150px, 28vmin, 320px)", touchAction: "pan-y" }}
      >
        {/* Logo-Ebenen — gemeinsam skalierbar (logoScale, 100% = Original) */}
        <div
          className="absolute inset-0"
          style={{ transform: `scale(${scale})`, transformOrigin: "center" }}
        >
          {/* Basis: cobalt/coral-Logo */}
          <div className="hero-spotlight-logo" style={{ ["--logo" as string]: `url(${baseSrc})` }} aria-hidden />

          {/* Reveal: rotes Logo, nur im Lichtkegel */}
          <div
            aria-hidden
            className="hero-spotlight-logo"
            style={{
              ["--logo" as string]: `url(${revealSrc})`,
              maskImage:       mask,
              WebkitMaskImage: mask,
            }}
          />

          {/* Licht-Bloom (Coral-Schimmer am Kegelrand) */}
          <div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle calc(var(--r, 240px) * 1.15) at var(--mx, 50%) var(--my, 50%), rgba(232,112,58,0.18) 0%, rgba(232,112,58,0) 70%)",
              mixBlendMode: "screen",
            }}
          />
        </div>
      </div>

      {/* Vignette oben/unten für Lesbarkeit der Texte */}
      <div
        aria-hidden
        className="hero-spotlight-vignette absolute inset-0 pointer-events-none"
      />

      {/* Inhalt: Eyebrow oben, CTAs + Hint unten */}
      <div className="hero-spotlight-content relative z-10 flex flex-col px-6 py-7 md:py-14">
        <AnimatedEyebrow text={eyebrow} />

        <div className="mt-auto flex flex-col items-center gap-5">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={ctaPrimaryHref}
              className="inline-flex items-center gap-2 px-8 py-4 text-[11px] uppercase font-medium transition-colors"
              style={{ letterSpacing: "0.2em", background: "var(--color-coral, #E8703A)", color: "#fff", borderRadius: "var(--radius-button, 2px)" }}
            >
              {ctaPrimaryLabel} <ArrowRight className="w-4 h-4" />
            </Link>
            {ctaSecondaryLabel && (
              <Link
                href={ctaSecondaryHref}
                className="inline-flex items-center gap-2 px-8 py-4 text-[11px] uppercase font-medium transition-colors hover:bg-white/10"
                style={{ letterSpacing: "0.2em", color: "rgba(255,255,255,0.85)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "var(--radius-button, 2px)" }}
              >
                {ctaSecondaryLabel}
              </Link>
            )}
          </div>

          <p
            className="hidden md:block text-[10px] uppercase"
            style={{ letterSpacing: "0.24em", color: "rgba(255,255,255,0.4)" }}
          >
            ✦ Move cursor to reveal
          </p>
        </div>
      </div>

      <style>{`
        .hero-spotlight-section,
        .hero-spotlight-content {
          min-height: 100svh;
        }
        .hero-spotlight-logo {
          position: absolute;
          inset: 0;
          background-image: var(--logo);
          background-size: contain;
          background-position: center;
          background-repeat: no-repeat;
        }
        .hero-spotlight-vignette {
          background: linear-gradient(
            to bottom,
            rgba(14,19,54,0.55) 0%,
            rgba(14,19,54,0) 28%,
            rgba(14,19,54,0) 64%,
            rgba(14,19,54,0.85) 100%
          );
        }
        @media (max-width: 767px) {
          .hero-spotlight-section,
          .hero-spotlight-content {
            min-height: calc(100svh - 84px);
          }
          .hero-spotlight-logo {
            background-size: 118% min(148vw, 76%);
            background-position: center 72px;
          }
          .hero-spotlight-vignette {
            background: linear-gradient(
              to bottom,
              rgba(14,19,54,0.45) 0%,
              rgba(14,19,54,0) 18%,
              rgba(14,19,54,0) 76%,
              rgba(14,19,54,0.78) 100%
            );
          }
        }
      `}</style>
    </section>
  );
}

function AnimatedEyebrow({ text }: { text: string }) {
  const words = text.trim().split(/\s+/).filter(Boolean);

  return (
    <p
      className="hero-eyebrow-animated text-center text-[10px] md:text-[11px] uppercase font-medium"
      aria-label={text}
    >
      {words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          aria-hidden="true"
          style={{ animationDelay: `${index * 120}ms` }}
        >
          {word}
        </span>
      ))}

      <style>{`
        .hero-eyebrow-animated {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 0.35rem 0.55rem;
          color: var(--color-coral, #E8703A);
          letter-spacing: 0;
          line-height: 1.35;
        }
        .hero-eyebrow-animated span {
          display: inline-block;
          opacity: 0;
          transform: translateY(0.55rem);
          animation:
            hero-eyebrow-in 720ms cubic-bezier(0.2, 0.7, 0.2, 1) forwards,
            hero-eyebrow-glow 5.8s ease-in-out 1.2s infinite;
        }
        @keyframes hero-eyebrow-in {
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes hero-eyebrow-glow {
          0%, 100% {
            color: var(--color-coral, #E8703A);
            text-shadow: 0 0 0 rgba(232, 112, 58, 0);
          }
          48%, 56% {
            color: var(--color-vintage-cream, #F0EBE0);
            text-shadow: 0 0 18px rgba(232, 112, 58, 0.45);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-eyebrow-animated span {
            opacity: 1;
            transform: none;
            animation: none;
          }
        }
      `}</style>
    </p>
  );
}
