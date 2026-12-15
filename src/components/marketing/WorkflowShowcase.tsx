import { Link2, MessageCircle, LockKeyhole, ShieldCheck } from "lucide-react";
export function WorkflowShowcase() {
  return (
    <section id="workflow" className="block-section">
      <h2>From first draft to sign-off</h2>
      <div className="grid md:grid-cols-3 gap-9 my-12">
        {[
          {
            Icon: Link2,
            title: "Send a single link",
            copy: "Share watermarked images and videos in a private review room that opens on any device.",
          },
          {
            Icon: MessageCircle,
            title: "Keep feedback in context",
            copy: "Clients pin a detail or flag a video frame. Compare edits and track how many revision rounds remain.",
          },
          {
            Icon: LockKeyhole,
            title: "Release the original",
            copy: "Get explicit approval before unlocking high-resolution files. Keep downloads locked when you need more time.",
          },
        ].map(({ Icon, title, copy }) => (
          <div key={title}>
            <Icon className="text-action" size={30} />
            <h3>{title}</h3>
            <p>{copy}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-3 justify-center items-center bg-paper rounded-xl p-5">
        <ShieldCheck className="shrink-0 text-action" />
        You control access. Set a link expiry or revoke it when the project
        wraps.
      </div>
    </section>
  );
}
