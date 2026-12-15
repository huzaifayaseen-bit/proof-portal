import { HeroSection } from "@/components/marketing/HeroSection";
import { InteractiveDemo } from "@/components/marketing/InteractiveDemo";
import { PricingSection } from "@/components/marketing/PricingSection";
import { WorkflowShowcase } from "@/components/marketing/WorkflowShowcase";
import { ErrorBoundary } from "@/components/ui";
export default function Home() {
  return (
    <main>
      <HeroSection />
      <ErrorBoundary>
        <InteractiveDemo />
      </ErrorBoundary>
      <WorkflowShowcase />
      <ErrorBoundary>
        <PricingSection />
      </ErrorBoundary>
    </main>
  );
}
