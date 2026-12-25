"use client";
import { ArrowRight, MousePointer2 } from "lucide-react";
import Image from "next/image";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export function MarketingMotion({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function Reveal({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={false}
      style={{ y: reduce ? 0 : 14 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: reduce ? 0 : 0.4, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

export function HeroSection() {
  const reduce = useReducedMotion();
  const entrance = (delay: number) => ({
    initial: { opacity: 0.88, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.38, delay: reduce ? 0 : delay },
  });
  return (
    <section className="hero">
      <div>
        <motion.h1 {...entrance(0)}>
          From first draft to <em>final files.</em>
        </motion.h1>
        <motion.p {...entrance(0.05)}>
          Collect feedback, track revisions and get creative work approved.
          Deliver the originals through the same link. No client login needed.
        </motion.p>
        <motion.div className="hero-actions" {...entrance(0.1)}>
          <a className="btn" href="/register?plan=free">
            Start free <ArrowRight size={17} />
          </a>
          <a className="btn-secondary" href="#demo">
            <MousePointer2 size={17} /> Try the demo
          </a>
        </motion.div>
      </div>
      <figure className="hero-proof">
        <Image
          src="/amalfi-v2.webp"
          alt="Illustrated coastline in the Amalfi campaign sample"
          width={640}
          height={400}
          sizes="(max-width: 767px) 90vw, (max-width: 1280px) 48vw, 600px"
          preload
        />
        <figcaption>
          <span>Amalfi campaign</span>
          <span className="mono">v2</span>
        </figcaption>
      </figure>
    </section>
  );
}
