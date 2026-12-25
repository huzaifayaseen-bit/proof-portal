// specs/001-client-proofing-portal/data-model.md, section 3
import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  bigint,
  jsonb,
  real,
  unique,
  index,
  check,
  foreignKey,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [
    check(
      "users_email_check",
      sql`email = lower(email) AND email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'`,
    ),
    check("users_name_check", sql`length(name) between 1 and 120`),
  ],
);

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    defaultPresetId: uuid("default_preset_id"),
    defaultWatermarkText: text("default_watermark_text").notNull(),
    brandLogoId: uuid("brand_logo_id"),
    brandAccentColor: text("brand_accent_color"),
    hidePoweredByBadge: boolean("hide_powered_by_badge")
      .notNull()
      .default(false),
    onboardingCompletedAt: timestamp("onboarding_completed_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [
    check("workspaces_name_check", sql`length(name) between 2 and 100`),
    check("workspaces_slug_check", sql`slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check(
      "workspaces_default_watermark_text_check",
      sql`length(default_watermark_text) between 2 and 60`,
    ),
  ],
);

export const authSessions = pgTable("auth_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  activeWorkspaceId: uuid("active_workspace_id").references(
    () => workspaces.id,
    { onDelete: "set null" },
  ),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const workspaceMembersRoleEnum = pgEnum("workspace_members_role", [
  "owner",
  "admin",
  "member",
]);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: workspaceMembersRoleEnum("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique().on(t.workspaceId, t.userId)],
);
export const workspaceInvitesRoleEnum = pgEnum("workspace_invites_role", [
  "admin",
  "member",
]);

export const workspaceInvites = pgTable(
  "workspace_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: workspaceInvitesRoleEnum("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "no action" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [
    check(
      "workspace_invites_email_check",
      sql`email = lower(email) AND email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'`,
    ),
  ],
);
export const subscriptionsPlanTierEnum = pgEnum("subscriptions_plan_tier", [
  "free",
  "trial",
  "solo",
  "studio",
]);
export const subscriptionsBillingIntervalEnum = pgEnum(
  "subscriptions_billing_interval",
  ["monthly", "annual"],
);
export const subscriptionsStatusEnum = pgEnum("subscriptions_status", [
  "trialing",
  "active",
  "past_due",
  "canceled",
]);

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .unique()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  planTier: subscriptionsPlanTierEnum("plan_tier").notNull(),
  billingInterval: subscriptionsBillingIntervalEnum("billing_interval"),
  status: subscriptionsStatusEnum("status").notNull(),
  providerCustomerId: text("provider_customer_id").unique(),
  providerSubscriptionId: text("provider_subscription_id").unique(),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  graceEndsAt: timestamp("grace_ends_at", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const billingWebhookEvents = pgTable("billing_webhook_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  providerEventId: text("provider_event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, {
    onDelete: "set null",
  }),
  payloadSummary: jsonb("payload_summary").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const projectsStatusEnum = pgEnum("projects_status", [
  "draft",
  "in_review",
  "changes_requested",
  "revision_limit_reached",
  "approved",
  "archived",
]);
export const projectsReleaseModeEnum = pgEnum("projects_release_mode", [
  "auto",
  "manual",
]);
export const projectsPaymentStatusEnum = pgEnum("projects_payment_status", [
  "not_required",
  "pending",
  "paid",
]);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    clientName: text("client_name").notNull(),
    clientEmail: text("client_email"),
    brief: text("brief"),
    agreedDeliverables: text("agreed_deliverables"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    status: projectsStatusEnum("status").notNull(),
    revisionLimit: integer("revision_limit").notNull().default(3),
    revisionsUsed: integer("revisions_used").notNull().default(0),
    watermarkPresetId: uuid("watermark_preset_id"),
    watermarkText: text("watermark_text"),
    downloadsLocked: boolean("downloads_locked").notNull().default(false),
    releaseMode: projectsReleaseModeEnum("release_mode")
      .notNull()
      .default("auto"),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    releasedByUserId: uuid("released_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    paymentRequired: boolean("payment_required").notNull().default(false),
    paymentStatus: projectsPaymentStatusEnum("payment_status")
      .notNull()
      .default("not_required"),
    paymentRecordedAt: timestamp("payment_recorded_at", { withTimezone: true }),
    paymentRecordedByUserId: uuid("payment_recorded_by_user_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    paymentNote: text("payment_note"),
    paymentUrl: text("payment_url"),
    paymentAmountLabel: text("payment_amount_label"),
    paymentInstructions: text("payment_instructions"),
    reminderEnabled: boolean("reminder_enabled").notNull().default(false),
    reminderIntervalDays: integer("reminder_interval_days").notNull().default(3),
    reminderMaxCount: integer("reminder_max_count").notNull().default(3),
    reminderRecipientEmail: text("reminder_recipient_email"),
    lastRemindedAt: timestamp("last_reminded_at", { withTimezone: true }),
    remindersSentCount: integer("reminders_sent_count").notNull().default(0),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedByName: text("approved_by_name"),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "no action" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("projects_title_check", sql`length(title) between 2 and 140`),
    check(
      "projects_client_name_check",
      sql`length(client_name) between 1 and 120`,
    ),
    check(
      "projects_client_email_check",
      sql`client_email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'`,
    ),
    check("projects_brief_check", sql`brief IS NULL OR length(brief) <= 4000`),
    check(
      "projects_agreed_deliverables_check",
      sql`agreed_deliverables IS NULL OR length(agreed_deliverables) <= 4000`,
    ),
    check(
      "projects_payment_note_check",
      sql`payment_note IS NULL OR length(payment_note) <= 500`,
    ),
    check("projects_revision_limit_check", sql`revision_limit >= 1`),
    check("projects_revisions_used_check", sql`revisions_used >= 0`),
    unique().on(t.workspaceId, t.id),
    index("projects_scope_idx").on(t.workspaceId, t.status, t.updatedAt),
  ],
);
export const assetsMediaTypeEnum = pgEnum("assets_media_type", [
  "image",
  "video",
  "pdf",
  "website",
]);

export const watermarkPresets = pgTable(
  "watermark_presets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    settings: jsonb("settings").notNull(),
  },
  (t) => [unique().on(t.workspaceId, t.name), unique().on(t.workspaceId, t.id)],
);

export const assets = pgTable(
  "assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    mediaType: assetsMediaTypeEnum("media_type").notNull(),
    sortOrder: integer("sort_order").notNull().default(1),
    latestVersionNumber: integer("latest_version_number").notNull().default(1),
    approvedVersionId: uuid("approved_version_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("assets_title_check", sql`length(title) between 1 and 160`),
    check("assets_sort_order_check", sql`sort_order >= 1`),
    check(
      "assets_latest_version_number_check",
      sql`latest_version_number >= 1`,
    ),
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
    unique().on(t.workspaceId, t.projectId, t.id),
    index("assets_scope_idx").on(t.workspaceId, t.projectId),
    index("assets_order_idx").on(
      t.workspaceId,
      t.projectId,
      t.sortOrder,
      t.createdAt,
    ),
  ],
);
export const assetVersionsProcessingStatusEnum = pgEnum(
  "asset_versions_processing_status",
  ["processing", "ready", "failed"],
);

export const assetVersions = pgTable(
  "asset_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    originalStorageKey: text("original_storage_key").notNull(),
    previewStorageKey: text("preview_storage_key").notNull(),
    originalFileName: text("original_file_name").notNull(),
    originalMimeType: text("original_mime_type").notNull(),
    originalSizeBytes: bigint("original_size_bytes", {
      mode: "bigint",
    }).notNull(),
    previewMimeType: text("preview_mime_type").notNull(),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    pageCount: integer("page_count"),
    pagePreviews: jsonb("page_previews"),
    websiteUrl: text("website_url"),
    originalSha256: text("original_sha256"),
    processingStatus:
      assetVersionsProcessingStatusEnum("processing_status").notNull(),
    renderSettings: jsonb("render_settings"),
    uploadId: uuid("upload_id"),
    processingStartedAt: timestamp("processing_started_at", {
      withTimezone: true,
    }),
    processingError: text("processing_error"),
    uploadedByUserId: uuid("uploaded_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "no action" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique().on(t.workspaceId, t.projectId, t.uploadId),
    check("asset_versions_version_number_check", sql`version_number >= 1`),
    check(
      "asset_versions_original_storage_key_check",
      sql`original_storage_key LIKE 'masters/' || workspace_id || '/' || project_id || '/_%'`,
    ),
    check(
      "asset_versions_preview_storage_key_check",
      sql`preview_storage_key LIKE 'previews/' || workspace_id || '/' || project_id || '/_%'`,
    ),
    check(
      "asset_versions_original_size_bytes_check",
      sql`original_size_bytes >= 0`,
    ),
    check("asset_versions_width_check", sql`width >= 1`),
    check("asset_versions_height_check", sql`height >= 1`),
    check("asset_versions_duration_ms_check", sql`duration_ms >= 0`),
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
    unique().on(t.workspaceId, t.projectId, t.id),
    foreignKey({
      columns: [t.workspaceId, t.projectId, t.assetId],
      foreignColumns: [assets.workspaceId, assets.projectId, assets.id],
    }).onDelete("cascade"),
    unique().on(t.assetId, t.versionNumber),
    unique().on(t.assetId, t.id),
  ],
);

export const storageUploads = pgTable("storage_uploads", {
  id: uuid("id").primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  projectId: uuid("project_id").notNull(),
  userId: uuid("user_id").notNull(),
  assetId: uuid("asset_id"),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size_bytes").notNull(),
  sha256: text("sha256").notNull(),
  receivedBytes: integer("received_bytes").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  index("storage_uploads_expires_idx").on(t.expiresAt),
  index("storage_uploads_workspace_idx").on(t.workspaceId, t.expiresAt),
  check("storage_uploads_size", sql`${t.size} BETWEEN 1 AND 50000000 AND ${t.receivedBytes} BETWEEN 0 AND ${t.size}`),
]);

export const reviewLinks = pgTable(
  "review_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    tokenPreview: text("token_preview").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    downloadsLocked: boolean("downloads_locked").notNull().default(false),
    passphraseHash: text("passphrase_hash"),
    firstAccessedAt: timestamp("first_accessed_at", { withTimezone: true }),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "no action" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("review_links_token_preview_check", sql`length(token_preview)=6`),
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
    unique().on(t.workspaceId, t.projectId, t.id),
  ],
);

export const revisionRounds = pgTable(
  "revision_rounds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    submittedByName: text("submitted_by_name").notNull(),
    summaryNote: text("summary_note"),
    reviewLinkId: uuid("review_link_id").references(() => reviewLinks.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("revision_rounds_round_number_check", sql`round_number >= 1`),
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
    unique().on(t.workspaceId, t.projectId, t.id),
    foreignKey({
      columns: [t.workspaceId, t.projectId, t.reviewLinkId],
      foreignColumns: [
        reviewLinks.workspaceId,
        reviewLinks.projectId,
        reviewLinks.id,
      ],
    }).onDelete("no action"),
    unique().on(t.projectId, t.roundNumber),
  ],
);
export const annotationsAuthorTypeEnum = pgEnum("annotations_author_type", [
  "studio",
  "client",
]);
export const annotationsStatusEnum = pgEnum("annotations_status", [
  "open",
  "resolved",
]);
export const annotationsMarkupKindEnum = pgEnum("annotations_markup_kind", [
  "pin",
  "rect",
  "arrow",
  "freehand",
]);
export const annotationsVisibilityEnum = pgEnum("annotations_visibility", [
  "public",
  "internal",
]);

export const annotations = pgTable(
  "annotations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    assetVersionId: uuid("asset_version_id").notNull(),
    revisionRoundId: uuid("revision_round_id").references(
      () => revisionRounds.id,
      { onDelete: "set null" },
    ),
    authorType: annotationsAuthorTypeEnum("author_type").notNull(),
    authorUserId: uuid("author_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    authorName: text("author_name").notNull(),
    authorEmail: text("author_email"),
    pinNumber: integer("pin_number").notNull(),
    xPercent: real("x_percent"),
    yPercent: real("y_percent"),
    timestampMs: integer("timestamp_ms"),
    pageNumber: integer("page_number").notNull().default(1),
    markupKind: annotationsMarkupKindEnum("markup_kind")
      .notNull()
      .default("pin"),
    markupData: jsonb("markup_data"),
    visibility: annotationsVisibilityEnum("visibility")
      .notNull()
      .default("public"),
    assigneeUserId: uuid("assignee_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    dueDate: timestamp("due_date", { withTimezone: true }),
    viewport: text("viewport"),
    body: text("body").notNull(),
    status: annotationsStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "annotations_author_name_check",
      sql`length(author_name) between 1 and 80`,
    ),
    check("annotations_pin_number_check", sql`pin_number >= 1`),
    check("annotations_x_percent_check", sql`x_percent between 0 and 1`),
    check("annotations_y_percent_check", sql`y_percent between 0 and 1`),
    check("annotations_timestamp_ms_check", sql`timestamp_ms >= 0`),
    check("annotations_body_check", sql`length(body) between 1 and 2000`),
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
    unique().on(t.workspaceId, t.id),
    foreignKey({
      columns: [t.workspaceId, t.projectId, t.assetVersionId],
      foreignColumns: [
        assetVersions.workspaceId,
        assetVersions.projectId,
        assetVersions.id,
      ],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.workspaceId, t.projectId, t.revisionRoundId],
      foreignColumns: [
        revisionRounds.workspaceId,
        revisionRounds.projectId,
        revisionRounds.id,
      ],
    }).onDelete("no action"),
    index("annotations_scope_idx").on(t.assetVersionId, t.createdAt),
    unique().on(t.assetVersionId, t.pinNumber),
  ],
);
export const annotationRepliesAuthorTypeEnum = pgEnum(
  "annotation_replies_author_type",
  ["studio", "client"],
);

export const annotationReplies = pgTable(
  "annotation_replies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    annotationId: uuid("annotation_id").notNull(),
    authorType: annotationRepliesAuthorTypeEnum("author_type").notNull(),
    authorUserId: uuid("author_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    authorName: text("author_name").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "annotation_replies_author_name_check",
      sql`length(author_name) between 1 and 80`,
    ),
    check(
      "annotation_replies_body_check",
      sql`length(body) between 1 and 2000`,
    ),
    foreignKey({
      columns: [t.workspaceId, t.annotationId],
      foreignColumns: [annotations.workspaceId, annotations.id],
    }).onDelete("cascade"),
  ],
);
export const notificationEventsEventTypeEnum = pgEnum(
  "notification_events_event_type",
  [
    "comment_added",
    "revision_requested",
    "version_published",
    "project_approved",
    "workspace_invite",
    "review_reminder",
  ],
);
export const notificationEventsStatusEnum = pgEnum(
  "notification_events_status",
  ["queued", "sent", "failed"],
);

export const notificationEvents = pgTable(
  "notification_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    eventType: notificationEventsEventTypeEnum("event_type").notNull(),
    recipientEmail: text("recipient_email").notNull(),
    subject: text("subject").notNull(),
    status: notificationEventsStatusEnum("status").notNull(),
    providerMessageId: text("provider_message_id"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
  ],
);

export const projectEventsEventTypeEnum = pgEnum("project_events_event_type", [
  "project_created",
  "version_published",
  "pages_reordered",
  "review_link_created",
  "review_link_opened",
  "comment_added",
  "revision_requested",
  "project_approved",
  "payment_recorded",
  "files_released",
  "downloads_lock_changed",
  "reminder_sent",
]);

export const projectEventsActorTypeEnum = pgEnum("project_events_actor_type", [
  "studio",
  "client",
  "system",
]);

export const projectEvents = pgTable(
  "project_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    eventType: projectEventsEventTypeEnum("event_type").notNull(),
    actorType: projectEventsActorTypeEnum("actor_type").notNull(),
    actorName: text("actor_name").notNull(),
    summary: text("summary").notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "project_events_actor_name_check",
      sql`length(actor_name) between 1 and 120`,
    ),
    check(
      "project_events_summary_check",
      sql`length(summary) between 1 and 500`,
    ),
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
    index("project_events_scope_idx").on(
      t.workspaceId,
      t.projectId,
      t.createdAt,
    ),
  ],
);

export const approvalCertificates = pgTable(
  "approval_certificates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .unique()
      .references(() => projects.id, { onDelete: "cascade" }),
    workspaceName: text("workspace_name").notNull(),
    projectTitle: text("project_title").notNull(),
    clientName: text("client_name").notNull(),
    clientEmail: text("client_email"),
    agreedDeliverables: text("agreed_deliverables"),
    approvedByName: text("approved_by_name").notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }).notNull(),
    reviewerIpHash: text("reviewer_ip_hash"),
    reviewerUaHash: text("reviewer_ua_hash"),
    items: jsonb("items").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("no action"),
  ],
);

export const workspaceWebhooksProviderEnum = pgEnum(
  "workspace_webhooks_provider",
  ["slack", "discord"],
);

export const workspaceWebhooks = pgTable("workspace_webhooks", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .unique()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  provider: workspaceWebhooksProviderEnum("provider").notNull(),
  webhookUrl: text("webhook_url").notNull(),
  events: jsonb("events").notNull().default([]),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
