import { ArrowUpRight, MousePointer2 } from "lucide-react";
export function HeroSection() {
  return (
    <section className="hero text-center">
      <h1>
        Get client feedback
        <br />
        right on the work.
      </h1>
      <p>
        Share one link for pinned comments, version comparisons and final
        approval. Your clients don’t need an account.
      </p>
      <div className="flex gap-3 justify-center flex-wrap">
        <a className="btn" href="#pricing">
          Start free trial <ArrowUpRight size={19} />
        </a>
        <a className="btn secondary" href="#demo">
          <MousePointer2 size={18} />
          Try the demo
        </a>
      </div>
    </section>
  );
}
