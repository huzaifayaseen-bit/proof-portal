import Link from "next/link";
export function UpgradePrompt() {
  return (
    <span className="upgrade-prompt">
      Ask the workspace owner to{" "}
      <Link href="/settings/billing">review plans and billing</Link>.
    </span>
  );
}
