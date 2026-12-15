import Link from "next/link";
export function UpgradePrompt() {
  return (
    <span className="block mt-2">
      Ask the workspace owner to{" "}
      <Link href="/settings/billing">review plans and billing</Link>.
    </span>
  );
}
