import Link from "next/link";
import { Brand } from "@/components/ui/Brand";
import { MarketingMotion } from "@/components/marketing/HeroSection";
import { ProductMenu } from "@/components/marketing/ProductMenu";
import "./marketing.css";
export const metadata = {
  title: "Proof Portal | Client proofing for creative studios",
  description:
    "Collect pinned feedback on images and videos, compare versions and manage client approvals. Try the interactive demo without signing up.",
};
export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const productLinks = (
    <nav aria-label="Product">
      <Link href="/#demo" prefetch={false}>
        Live demo
      </Link>
      <Link href="/#workflow" prefetch={false}>
        Solutions
      </Link>
      <Link
        href="/#video"
        prefetch={false}
        aria-label="Video & Animation Review"
      >
        Video review
      </Link>
      <Link href="/#pricing" prefetch={false}>
        Pricing
      </Link>
    </nav>
  );
  return (
    <MarketingMotion>
      <div className="marketing" id="top">
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header>
          <div className="wrap toolbar">
            <Link href="/" prefetch={false} className="brand">
              <Brand />
            </Link>
            <div className="product-links">{productLinks}</div>
            <div className="account-links">
              <a href="/login">Sign in</a>
              <a className="btn" href="/register">
                Get started
              </a>
            </div>
            <ProductMenu>{productLinks}</ProductMenu>
          </div>
        </header>
        {children}
        <footer className="wrap toolbar">
          <Link href="/" prefetch={false} className="brand">
            <Brand />
          </Link>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/tools/watermark" prefetch={false}>
              Watermark Tool
            </Link>
            <Link href="/tools/revision-calculator" prefetch={false}>
              Revision Calculator
            </Link>
            <Link href="/#demo" prefetch={false}>
              Back to demo ↑
            </Link>
          </div>
        </footer>
      </div>
    </MarketingMotion>
  );
}
