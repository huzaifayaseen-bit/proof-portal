import { InvalidInput } from "@/domain/errors";
import { route, id } from "@/lib/route";
import { accessibleVersion } from "@/domain/proofing/review-token";
import {
  escapeHtml,
  isEmptyClientSpaShell,
  safeFetchPublicWebPage,
} from "@/lib/ssrf";

function renderUnavailableFrame(url: string, reason: string) {
  const safeUrl = escapeHtml(url);
  const safeReason = escapeHtml(reason);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, sans-serif;
      background: #f8fafc;
      color: #18181b;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .card {
      max-width: 560px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 8px 30px rgba(0, 0, 0, 0.05);
    }
    .badge {
      display: inline-block;
      font-size: 12px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 999px;
      background: #eff6ff;
      color: #1d4ed8;
      margin-bottom: 12px;
    }
    h1 { font-size: 19px; margin: 0 0 8px; }
    p { font-size: 14px; color: #52525b; line-height: 1.5; margin: 0 0 12px; }
    code {
      display: block;
      padding: 10px 12px;
      background: #f4f4f5;
      border-radius: 8px;
      font-size: 12px;
      word-break: break-all;
      color: #27272a;
    }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Live Website Proof</span>
    <h1>Live preview unavailable in embedded view</h1>
    <p>${safeReason} Switch to <strong>Snapshot</strong> view or <strong>Annotate</strong> mode to continue pinning feedback cleanly.</p>
    <code>${safeUrl}</code>
  </div>
</body>
</html>`;
}

export const GET = route(async (req, p) => {
  const version = await accessibleVersion(req, id(p.versionId));
  if (!version.websiteUrl) throw new InvalidInput();

  const fetched = await safeFetchPublicWebPage(version.websiteUrl);
  const html = !fetched.ok
    ? renderUnavailableFrame(fetched.finalUrl, fetched.reason)
    : isEmptyClientSpaShell(fetched.html)
      ? renderUnavailableFrame(
          fetched.finalUrl,
          "This website renders purely with client-side JavaScript, which is disabled in the embedded proof frame to prevent runtime errors.",
        )
      : fetched.html;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "frame-ancestors 'self'",
    },
  });
});
