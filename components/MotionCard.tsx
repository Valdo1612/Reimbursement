"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

type MotionCardProps = {
  children: ReactNode;
  className?: string;
  /** Jeda masuk dalam detik. */
  delay?: number;
  /** Naik berapa piksel saat hover. */
  lift?: number;
};

/**
 * Card dengan animasi masuk (Motion) + efek hover naik dan glow emas.
 */
export default function MotionCard({
  children,
  className = "",
  delay = 0,
  lift = 6,
}: MotionCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 36, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -lift }}
      className={`glass card-hover group relative overflow-hidden rounded-3xl ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 h-48 w-48 rounded-full bg-gold/20 blur-3xl opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />
      <div className="relative">{children}</div>
    </motion.div>
  );
}
