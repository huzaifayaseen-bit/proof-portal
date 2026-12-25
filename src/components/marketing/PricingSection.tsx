"use client";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Reveal } from "./HeroSection";
import { Check } from "lucide-react";
import { plans } from "@/domain/marketing/demo-data";
import { Card } from "@/components/ui";
export function PricingSection() {
  const reduce = useReducedMotion();
  const [annual, setAnnual] = useState(false);
  return (
    <section className="block-section max-w-6xl mx-auto" id="pricing">
      <Reveal>
        <h2>Choose your plan</h2>
      </Reveal>
      <p className="text-center my-4">
        Start on the permanent Free plan, or try Solo and Studio with a 14-day
        trial.
      </p>
      <div
        className="switch mx-auto mb-8"
        role="group"
        aria-label="Billing interval"
      >
        <button aria-pressed={!annual} onClick={() => setAnnual(false)}>
          Monthly
        </button>
        <button aria-pressed={annual} onClick={() => setAnnual(true)}>
          Annual
        </button>
      </div>
      <div className="grid lg:grid-cols-3 gap-5" aria-live="polite">
        {plans.map((p) => {
          const slug = p.name.toLowerCase();
          const isFree = slug === "free";
          const href = isFree
            ? "/register?plan=free"
            : `/register?plan=${slug}&interval=${annual ? "annual" : "monthly"}`;
          return (
            <motion.div key={p.name} whileHover={{ y: -3 }}>
              <Card className={slug}>
                <h3>{p.name}</h3>
                <p>
                  {isFree
                    ? "For occasional client approvals"
                    : p.name === "Solo"
                      ? "For independent creatives"
                      : "For studios and agencies"}
                </p>
                <div>
                  <motion.strong
                    className="price"
                    key={String(annual)}
                    initial={{ opacity: 0.65, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduce ? 0 : 0.2 }}
                  >
                    ${annual ? p.annual / 12 : p.monthly}
                  </motion.strong>{" "}
                  {isFree ? "/ forever" : "/mo"}
                </div>
                <p className="my-3">
                  {isFree
                    ? "No card required"
                    : annual
                      ? `$${p.annual} yearly · Save $${p.monthly * 12 - p.annual}`
                      : "Billed monthly"}
                </p>
                <ul className="my-6">
                  {p.features.map((f) => (
                    <li className="flex items-center gap-2 mb-3" key={f}>
                      <Check size={17} className="text-action shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <a
                  className={
                    p.name === "Studio" ? "btn w-full" : "btn-secondary w-full"
                  }
                  href={href}
                >
                  Choose {p.name}
                </a>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
