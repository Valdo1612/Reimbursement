"use client";

import { motion, useReducedMotion } from "framer-motion";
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
 * Card dengan animasi masuk dan hover (Framer Motion) + glow emas.
 */
export default function MotionCard({
  children,
  className = "",
  delay = 0,
  lift = 6,
}: MotionCardProps) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 36, scale: 0.97 }}
      animate={reduce ? { opacity: 1, y: 0, scale: 1 } : undefined}
      whileInView={reduce ? undefined : { opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-60px", amount: 0.15 }}
      transition={reduce ? { duration: 0 } : { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={reduce ? undefined : { y: -lift, scale: 1.015 }}
      whileTap={reduce ? undefined : { scale: 0.995 }}
      className={`glass card-hover group relative overflow-hidden rounded-3xl ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 h-48 w-48 rounded-full bg-gold/20 opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />
      <div className="relative">{children}</div>
    </motion.div>
  );
}
