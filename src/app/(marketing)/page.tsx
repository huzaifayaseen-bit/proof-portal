import { HeroSection } from "@/components/marketing/HeroSection";
import { InteractiveDemo } from "@/components/marketing/InteractiveDemo";
import { PricingSection } from "@/components/marketing/PricingSection";
import { MotionDemo } from "@/components/marketing/MotionDemo";
import { WorkflowShowcase } from "@/components/marketing/WorkflowShowcase";
import { ErrorBoundary } from "@/components/ui";
export default function Home() {
  return (
    <main id="main" className="wrap">
      <HeroSection />
      <ErrorBoundary>
        <InteractiveDemo />
      </ErrorBoundary>
      <WorkflowShowcase />
      <MotionDemo />
      <ErrorBoundary>
        <PricingSection />
      </ErrorBoundary>
    </main>
  );
}
