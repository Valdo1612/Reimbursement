"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

type RevealTextProps = {
  text: string;
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  /** Index kata (mulai 0) yang diberi warna emas gradasi. */
  accent?: number[];
  /** Jeda antar kata dalam detik. */
  stagger?: number;
  /** Mulai animasi lebih awal / akhir, contoh "top 80%". */
  start?: string;
};

/**
 * Judul yang muncul kata per kata saat masuk layar (GSAP + ScrollTrigger).
 * Setiap kata naik dari balik garis (mask) dengan stagger.
 */
export default function RevealText({
  text,
  as: Tag = "h2",
  className = "",
  accent = [],
  stagger = 0.06,
  start = "top 84%",
}: RevealTextProps) {
  const ref = useRef<HTMLElement>(null);
  const words = text.split(/\s+/).filter(Boolean);
  const accentKey = accent.join(",");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const targets = el.querySelectorAll<HTMLElement>("[data-word]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduce) {
      gsap.set(targets, { yPercent: 0, opacity: 1, rotate: 0 });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        targets,
        { yPercent: 115, opacity: 0, rotate: 3 },
        {
          yPercent: 0,
          opacity: 1,
          rotate: 0,
          duration: 0.9,
          ease: "power3.out",
          stagger,
          scrollTrigger: {
            trigger: el,
            start,
            toggleActions: "play none none none",
          },
        }
      );
    }, el);

    return () => ctx.revert();
  }, [text, stagger, start, accentKey]);

  return (
    <Tag ref={ref as never} className={className} aria-label={text}>
      {words.map((word, i) => (
        <span
          key={`${word}-${i}`}
          aria-hidden="true"
          className="inline-block overflow-hidden pb-[0.12em] -mb-[0.12em] align-bottom"
        >
          <span
            data-word
            className={`inline-block will-change-transform ${accent.includes(i) ? "text-gold" : ""}`}
          >
            {word}
          </span>
          {i < words.length - 1 ? <span className="inline-block w-[0.26em]" /> : null}
        </span>
      ))}
    </Tag>
  );
}
