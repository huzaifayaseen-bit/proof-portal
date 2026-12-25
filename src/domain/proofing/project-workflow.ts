export type WorkspaceSection = "overview" | "proofs" | "delivery";

export type NextActionTone =
  | "primary"
  | "attention"
  | "warning"
  | "success"
  | "neutral";

export type ProjectNextAction = {
  key:
    | "upload_drafts"
    | "share_review_link"
    | "review_feedback"
    | "awaiting_client"
    | "manage_revisions"
    | "record_payment"
    | "release_files"
    | "unlock_downloads"
    | "view_delivery"
    | "archived";
  label: string;
  description: string;
  section: WorkspaceSection;
  tone: NextActionTone;
};

export type WorkflowStateInput = {
  status: string;
  assetCount: number;
  hasActiveLink: boolean;
  clientOpenedLink: boolean;
  openFeedbackCount: number;
  revisionsUsed: number;
  revisionLimit: number;
  releaseMode: "auto" | "manual";
  releasedAt: Date | string | null;
  paymentRequired: boolean;
  paymentStatus: "not_required" | "pending" | "paid";
  downloadsLocked: boolean;
};

export function isDeliveryUnlocked(input: {
  status: string;
  downloadsLocked: boolean;
  releaseMode: "auto" | "manual";
  releasedAt: Date | string | null;
  paymentRequired: boolean;
  paymentStatus: "not_required" | "pending" | "paid";
}) {
  if (input.status !== "approved") return false;
  if (input.downloadsLocked) return false;
  if (input.paymentRequired && input.paymentStatus !== "paid") return false;
  if (input.releaseMode === "manual" && !input.releasedAt) return false;
  return true;
}

export function deriveProjectWorkflowState(
  input: WorkflowStateInput,
): ProjectNextAction {
  if (input.status === "archived") {
    return {
      key: "archived",
      label: "Archived",
      description: "Project is archived and read-only.",
      section: "overview",
      tone: "neutral",
    };
  }

  if (input.status === "approved") {
    if (input.paymentRequired && input.paymentStatus !== "paid") {
      return {
        key: "record_payment",
        label: "Record Payment",
        description:
          "Review the client’s screenshot and verify the payment in your account.",
        section: "delivery",
        tone: "warning",
      };
    }
    if (input.releaseMode === "manual" && !input.releasedAt) {
      return {
        key: "release_files",
        label: "Release Files",
        description:
          "Client approved. Release the approved originals to the client.",
        section: "delivery",
        tone: "primary",
      };
    }
    if (input.downloadsLocked) {
      return {
        key: "unlock_downloads",
        label: "Unlock Downloads",
        description: "Approved files are currently locked by studio override.",
        section: "delivery",
        tone: "neutral",
      };
    }
    return {
      key: "view_delivery",
      label: "View Delivery",
      description: "Approved originals are released and ready for download.",
      section: "delivery",
      tone: "success",
    };
  }

  if (input.assetCount === 0) {
    return {
      key: "upload_drafts",
      label: "Upload Drafts",
      description: "Upload ordered pages or video proofs to start review.",
      section: "proofs",
      tone: "primary",
    };
  }

  if (input.status === "changes_requested" || input.openFeedbackCount > 0) {
    return {
      key: "review_feedback",
      label: "Review Feedback",
      description:
        input.openFeedbackCount > 0
          ? `${input.openFeedbackCount} open feedback item${input.openFeedbackCount === 1 ? "" : "s"} to review.`
          : "Client requested revisions on this batch.",
      section: "proofs",
      tone: "attention",
    };
  }

  if (input.status === "revision_limit_reached") {
    return {
      key: "manage_revisions",
      label: "Manage Revisions",
      description:
        "All included revision rounds are used. Client can approve or you can grant an extra round.",
      section: "overview",
      tone: "warning",
    };
  }

  if (!input.hasActiveLink) {
    return {
      key: "share_review_link",
      label: "Share Review Link",
      description: "Create a no-login review link for your client.",
      section: "proofs",
      tone: "primary",
    };
  }

  if (!input.clientOpenedLink) {
    return {
      key: "share_review_link",
      label: "Share Review Link",
      description: "Active review link is ready to copy and send to your client.",
      section: "proofs",
      tone: "primary",
    };
  }

  return {
    key: "awaiting_client",
    label: "Awaiting Client",
    description: "Client opened the review link. Waiting for feedback or approval.",
    section: "proofs",
    tone: "neutral",
  };
}

export function formatProjectStatus(status: string) {
  switch (status) {
    case "draft":
      return "Draft";
    case "in_review":
      return "In review";
    case "changes_requested":
      return "Changes requested";
    case "revision_limit_reached":
      return "Revision limit reached";
    case "approved":
      return "Approved";
    case "archived":
      return "Archived";
    default:
      return status.replaceAll("_", " ");
  }
}
