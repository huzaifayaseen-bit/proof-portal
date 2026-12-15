"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { plans } from "@/domain/marketing/demo-data";
import { Card } from "@/components/ui";
export function PricingSection() {
  const [annual, setAnnual] = useState(false);
  return (
    <section className="block-section max-w-3xl mx-auto" id="pricing">
      <h2>Choose your plan</h2>
      <p className="text-center my-4">Start with a 14-day free trial.</p>
      <div className="switch mx-auto mb-8">
        <button aria-pressed={!annual} onClick={() => setAnnual(false)}>
          Monthly
        </button>
        <button aria-pressed={annual} onClick={() => setAnnual(true)}>
          Annual
        </button>
      </div>
      <div className="grid sm:grid-cols-2 gap-5" aria-live="polite">
        {plans.map((p) => (
          <Card key={p.name}>
            <h3>{p.name}</h3>
            <strong className="text-5xl">
              ${annual ? p.annual / 12 : p.monthly}
            </strong>{" "}
            /mo
            <p className="my-3">
              {annual
                ? `$${p.annual} yearly · Save $${p.monthly * 12 - p.annual}`
                : "Billed monthly"}
            </p>
            <ul className="my-6">
              {p.features.map((f) => (
                <li className="flex items-center gap-2 mb-3" key={f}>
                  <Check size={17} className="text-action" />
                  {f}
                </li>
              ))}
            </ul>
            <a
              className="btn w-full"
              href={`/register?plan=${p.name.toLowerCase()}&interval=${annual ? "annual" : "monthly"}`}
            >
              Choose {p.name}
            </a>
          </Card>
        ))}
      </div>
    </section>
  );
}
