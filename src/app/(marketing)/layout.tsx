import { Layers } from "lucide-react";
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
  return (
    <div className="wrap">
      <header>
        <a href="#" className="brand">
          <Layers size={31} strokeWidth={2.7} className="text-action" />
          Proof Portal
        </a>
        <nav>
          <a href="#demo">Live demo</a>
          <a href="#workflow">How it works</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <a className="btn" href="#pricing">
          Get started
        </a>
      </header>
      {children}
      <footer className="toolbar py-6!">
        <strong>Proof Portal</strong>
        <a href="#demo">Back to demo ↑</a>
      </footer>
    </div>
  );
}
