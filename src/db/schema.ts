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
    defaultWatermarkText: text("default_watermark_text").notNull(),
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
    status: projectsStatusEnum("status").notNull(),
    revisionLimit: integer("revision_limit").notNull().default(3),
    revisionsUsed: integer("revisions_used").notNull().default(0),
    watermarkText: text("watermark_text"),
    downloadsLocked: boolean("downloads_locked").notNull().default(false),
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
    check("projects_revision_limit_check", sql`revision_limit >= 1`),
    check("projects_revisions_used_check", sql`revisions_used >= 0`),
    unique().on(t.workspaceId, t.id),
    index("projects_scope_idx").on(t.workspaceId, t.status, t.updatedAt),
  ],
);
export const assetsMediaTypeEnum = pgEnum("assets_media_type", [
  "image",
  "video",
]);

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
    processingStatus:
      assetVersionsProcessingStatusEnum("processing_status").notNull(),
    processingError: text("processing_error"),
    uploadedByUserId: uuid("uploaded_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "no action" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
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
