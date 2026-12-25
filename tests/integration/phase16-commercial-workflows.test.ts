import { beforeAll, expect, test, vi } from "vitest";
import sharp from "sharp";
import { setup, studio, ctx, request, flushMail, useStudioPlan } from "./fixture";
import * as uploadRoute from "@/app/api/projects/[projectId]/assets/route";
import * as linksRoute from "@/app/api/projects/[projectId]/review-links/route";
import * as linkPatchRoute from "@/app/api/projects/[projectId]/review-links/[linkId]/route";
import * as projectRoute from "@/app/api/projects/[projectId]/route";
import * as paymentRoute from "@/app/api/projects/[projectId]/payment/route";
import * as reviewRoute from "@/app/api/review/[token]/route";
import * as approveRoute from "@/app/api/review/[token]/approve/route";
import * as downloadRoute from "@/app/api/assets/[versionId]/download/route";
import * as remindersCronRoute from "@/app/api/cron/reminders/route";
import * as workspaceRoute from "@/app/api/workspace/route";
import * as logoRoute from "@/app/api/workspace/logo/route";
import * as brandLogoGuestRoute from "@/app/api/review/[token]/brand-logo/route";
import * as webhooksRoute from "@/app/api/workspace/webhooks/route";
import * as webhookTestRoute from "@/app/api/workspace/webhooks/test/route";
import { dispatchDueReminders } from "@/domain/notifications/reminder-service";
import { setTestWebhookSender } from "@/domain/notifications/webhook-service";

beforeAll(setup, 30000);

test(
  "T111-T114: reminders, pay-to-unlock URLs, white-label branding, and SSRF-safe webhooks",
  async () => {
    vi.stubEnv("CRON_SECRET", "super-secret-cron-token-12345");
    const { cookie, projectId, workspaceId } = await studio("BrandStudio");

    // Upload an image proof
    const png = await sharp({
      create: { width: 320, height: 240, channels: 3, background: "#335577" },
    })
      .png()
      .toBuffer();
    const form = new FormData();
    form.set("file", new File([new Uint8Array(png)], "concept.png", { type: "image/png" }));
    const upRes = await uploadRoute.POST(request(cookie, form), ctx({ projectId }));
    expect(upRes.status).toBe(201);
    const version = await upRes.json();

    // T112: Reject SSRF / non-https paymentUrl
    const badPay = await projectRoute.PATCH(
      request(cookie, {
        paymentRequired: true,
        paymentUrl: "http://127.0.0.1:8080/pay",
      }, "PATCH"),
      ctx({ projectId }),
    );
    expect(badPay.status).toBe(400);

    // Save valid paymentUrl + T111 reminder settings
    const goodPatch = await projectRoute.PATCH(
      request(cookie, {
        clientEmail: "maya@example.org",
        paymentRequired: true,
        paymentUrl: "https://buy.stripe.com/test_abc123",
        paymentAmountLabel: "$850 USD",
        paymentInstructions: "Include Project #42 in memo.",
        reminderEnabled: true,
        reminderIntervalDays: 3,
        reminderMaxCount: 2,
      }, "PATCH"),
      ctx({ projectId }),
    );
    expect(goodPatch.status).toBe(200);

    // T113: White-label branding blocked on trial plan
    const trialBrand = await workspaceRoute.PATCH(
      request(cookie, { brandAccentColor: "#F26B1D", hidePoweredByBadge: true }, "PATCH"),
      ctx(),
    );
    expect(trialBrand.status).toBe(403);

    // Upgrade to Studio plan and configure white-label branding + logo
    await useStudioPlan(workspaceId);
    const studioBrand = await workspaceRoute.PATCH(
      request(cookie, { brandAccentColor: "#F26B1D", hidePoweredByBadge: true }, "PATCH"),
      ctx(),
    );
    expect(studioBrand.status).toBe(200);

    const logoForm = new FormData();
    logoForm.set("logo", new File([new Uint8Array(png)], "logo.png", { type: "image/png" }));
    const logoUp = await logoRoute.POST(request(cookie, logoForm), ctx());
    expect(logoUp.status).toBe(200);

    // T114: Reject SSRF / non-Slack/Discord webhook URLs
    for (const badUrl of [
      "https://127.0.0.1/services/abc",
      "https://localhost/api/webhooks/123",
      "http://hooks.slack.com/services/T00/B00/XXX",
      "https://evil.example.org/hook",
    ]) {
      const badHook = await webhooksRoute.PUT(
        request(
          cookie,
          {
            provider: "slack",
            webhookUrl: badUrl,
            events: ["review.opened", "project.approved"],
            enabled: true,
          },
          "PUT",
        ),
        ctx(),
      );
      expect(badHook.status).toBe(400);
    }

    // Save valid Slack webhook and verify raw URL is masked
    const sentHooks: { url: string; payload: { text?: string; content?: string } }[] = [];
    setTestWebhookSender(async (url, payload) => {
      sentHooks.push({ url, payload });
    });

    const saveHook = await webhooksRoute.PUT(
      request(
        cookie,
        {
          provider: "slack",
          webhookUrl: "https://hooks.slack.com/services/T000/B000/SECRET9999",
          events: ["review.opened", "project.approved"],
          enabled: true,
        },
        "PUT",
      ),
      ctx(),
    );
    expect(saveHook.status).toBe(200);
    const savedHookBody = await saveHook.json();
    expect(savedHookBody.webhook.maskedUrl).not.toContain("SECRET");
    expect(savedHookBody.webhook.maskedUrl).toContain("9999");

    const testHook = await webhookTestRoute.POST(request(cookie, {}), ctx());
    expect(testHook.status).toBe(200);
    expect(sentHooks).toHaveLength(1);

    // Issue link and open guest review (triggers review.opened webhook + verifies white-label branding)
    const linkRes = await linksRoute.POST(
      request(cookie, { label: "Client link", expiresInDays: 7 }),
      ctx({ projectId }),
    );
    const { id: linkId, token } = (await linkRes.json()) as {
      id: string;
      token: string;
    };

    const guestRes = await reviewRoute.GET(request(), ctx({ token }));
    expect(guestRes.status).toBe(200);
    const guestJson = await guestRes.json();
    expect(guestJson.branding.hidePoweredByBadge).toBe(true);
    expect(guestJson.branding.accentColor).toBe("#F26B1D");
    expect(guestJson.branding.logoUrl).toContain("/brand-logo");

    const guestLogo = await brandLogoGuestRoute.GET(request(), ctx({ token }));
    expect(guestLogo.status).toBe(200);
    expect(guestLogo.headers.get("content-type")).toBe("image/png");

    await flushMail();
    expect(sentHooks.some((h) => h.payload.text?.includes("opened review link"))).toBe(
      true,
    );

    // T111: Cron auth guard + reminder dispatch after 3+ days
    const badCron = await remindersCronRoute.POST(request(), ctx());
    expect(badCron.status).toBe(401);

    const tooEarly = await dispatchDueReminders(new Date(Date.now() + 86400000));
    expect(tooEarly.sent).toBe(0);

    const fourDaysLater = new Date(Date.now() + 4 * 86400000);
    const firstNudge = await dispatchDueReminders(fourDaysLater);
    expect(firstNudge.sent).toBe(1);

    // Second nudge stops once project is approved
    const approveRes = await approveRoute.POST(
      request("", {
        approvedByName: "Maya",
        confirm: true,
        versionIds: [version.id],
      }),
      ctx({ token }),
    );
    expect(approveRes.status).toBe(200);
    await flushMail();
    expect(sentHooks.some((h) => h.payload.text?.includes("approved"))).toBe(true);

    // T112: Approved + Awaiting payment shows paymentUrl in guest payload, but master download stays 403!
    const afterApproveGuest = await (
      await reviewRoute.GET(request(), ctx({ token }))
    ).json();
    expect(afterApproveGuest.project.paymentUrl).toBe(
      "https://buy.stripe.com/test_abc123",
    );
    expect(afterApproveGuest.project.paymentAmountLabel).toBe("$850 USD");
    expect(afterApproveGuest.project.downloadsLocked).toBe(true);

    const lockedMaster = await downloadRoute.GET(
      request("", undefined, "GET", `/api/assets/${version.id}/download?token=${token}`),
      ctx({ versionId: version.id }),
    );
    expect(lockedMaster.status).toBe(403);

    const afterApproveNudge = await dispatchDueReminders(
      new Date(Date.now() + 10 * 86400000),
    );
    expect(afterApproveNudge.sent).toBe(0);

    const proofRoute = await import("@/app/api/review/[token]/payment-proof/route");
    const projectCtx = ctx({ projectId });
    const uploadProof = (data: Uint8Array) => proofRoute.POST(
      new Request("http://localhost/", { method: "POST", body: new Uint8Array(data) }), ctx({ token }),
    );
    expect((await paymentRoute.POST(request(cookie, {}), projectCtx)).status).toBe(409);
    expect((await uploadProof(new Uint8Array([1, 2]))).status).toBe(400);
    expect((await uploadProof(png)).status).toBe(201);
    const { project: { proofDigest } } = await (await projectRoute.GET(request(cookie), projectCtx)).json();
    expect(proofDigest).toHaveLength(64);
    const pending = await (await reviewRoute.GET(request(), ctx({ token }))).json();
    expect(pending.project.proofSubmitted).toBe(true);
    expect(pending.project.proofDigest).toBeUndefined();
    expect((await paymentRoute.POST(request(cookie, { proofDigest: "0".repeat(64) }), projectCtx)).status).toBe(409);
    const proofUrl = "/?proof=" + proofDigest;
    expect((await paymentRoute.GET(request(cookie, undefined, "GET", proofUrl), projectCtx)).status).toBe(200);
    expect((await paymentRoute.GET(request(), projectCtx)).status).toBe(401);
    expect((await uploadProof(png)).status).toBe(409);
    expect((await paymentRoute.DELETE(request(cookie, { proofDigest }, "DELETE"), projectCtx)).status).toBe(200);
    expect((await uploadProof(png)).status).toBe(201);
    expect((await downloadRoute.GET(request("", undefined, "GET", "/?token=" + token), ctx({ versionId: version.id }))).status).toBe(403);
    // Recording payment unlocks master download
    const payRes = await paymentRoute.POST(
      request(cookie, { proofDigest, note: "Paid via Stripe link" }),
      ctx({ projectId }),
    );
    expect(payRes.status).toBe(200);
    const unlockedMaster = await downloadRoute.GET(
      request("", undefined, "GET", `/api/assets/${version.id}/download?token=${token}`),
      ctx({ versionId: version.id }),
    );
    expect(unlockedMaster.status).toBe(200);

    // Revoking link keeps master locked again
    await linkPatchRoute.PATCH(
      request(cookie, { revoked: true }, "PATCH"),
      ctx({ projectId, linkId }),
    );
    setTestWebhookSender(undefined);
  },
  60000,
);
