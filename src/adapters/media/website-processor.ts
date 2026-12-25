import sharp from "sharp";
import { imagePreview } from "./image-processor";
import type { Mark } from "./overlay";
import {
  assertSafePublicFetchUrl,
  escapeHtml,
  safeFetchPublicWebPage,
} from "@/lib/ssrf";
import { isSafePublicHttpsUrl } from "@/domain/validation/url";

async function renderFallbackWebsitePng(
  websiteUrl: string,
  title: string,
): Promise<Buffer> {
  let host = websiteUrl;
  try {
    host = new URL(websiteUrl).host;
  } catch {
    host = websiteUrl;
  }
  const safeHost = escapeHtml(host.slice(0, 64));
  const safeTitle = escapeHtml(title.slice(0, 72));
  const safeUrl = escapeHtml(websiteUrl.slice(0, 96));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#eef2f6"/>
      </linearGradient>
    </defs>
    <rect width="1440" height="900" fill="url(#bg)"/>
    <rect x="64" y="48" width="1312" height="804" rx="20" fill="#ffffff" stroke="#d4d4d8" stroke-width="2"/>
    <rect x="64" y="48" width="1312" height="64" rx="20" fill="#f4f4f5"/>
    <rect x="64" y="92" width="1312" height="20" fill="#f4f4f5"/>
    <line x1="64" y1="112" x2="1376" y2="112" stroke="#e4e4e7" stroke-width="2"/>
    <circle cx="104" cy="80" r="8" fill="#fca5a5"/>
    <circle cx="132" cy="80" r="8" fill="#fcd34d"/>
    <circle cx="160" cy="80" r="8" fill="#86efac"/>
    <rect x="210" y="64" width="980" height="32" rx="16" fill="#ffffff" stroke="#e4e4e7" stroke-width="1.5"/>
    <text x="234" y="85" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" fill="#3f3f46">${safeUrl}</text>
    <rect x="116" y="168" width="200" height="28" rx="14" fill="#eff6ff" stroke="#bfdbfe"/>
    <text x="136" y="187" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#1d4ed8">WEBSITE PROOF · ${safeHost}</text>
    <text x="116" y="256" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="700" fill="#18181b">${safeTitle}</text>
    <text x="116" y="298" font-family="system-ui, -apple-system, sans-serif" font-size="20" fill="#52525b">Switch between Browse and Annotate mode or Desktop, Tablet, and Mobile viewports.</text>
    <rect x="116" y="346" width="1208" height="240" rx="16" fill="#f8fafc" stroke="#e4e4e7" stroke-width="2"/>
    <rect x="148" y="382" width="460" height="22" rx="6" fill="#18181b" opacity="0.14"/>
    <rect x="148" y="422" width="760" height="16" rx="5" fill="#18181b" opacity="0.08"/>
    <rect x="148" y="452" width="640" height="16" rx="5" fill="#18181b" opacity="0.08"/>
    <rect x="148" y="502" width="170" height="44" rx="10" fill="#2563eb"/>
    <rect x="116" y="618" width="384" height="176" rx="14" fill="#ffffff" stroke="#e4e4e7" stroke-width="2"/>
    <rect x="528" y="618" width="384" height="176" rx="14" fill="#ffffff" stroke="#e4e4e7" stroke-width="2"/>
    <rect x="940" y="618" width="384" height="176" rx="14" fill="#ffffff" stroke="#e4e4e7" stroke-width="2"/>
  </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function tryBrowserScreenshot(websiteUrl: string): Promise<Buffer | null> {
  if (
    process.env.NODE_ENV === "test" ||
    process.env.WEBSITE_CAPTURE_BROWSER === "0"
  ) {
    return null;
  }
  try {
    const pkg = ["@playwright", "test"].join("/");
    const pw = (await import(/* webpackIgnore: true */ pkg)) as {
      chromium: {
        launch: (opts: Record<string, unknown>) => Promise<{
          newPage: (opts: Record<string, unknown>) => Promise<{
            route: (
              glob: string,
              handler: (route: {
                request: () => { url: () => string };
                abort: () => Promise<void>;
                continue: () => Promise<void>;
              }) => Promise<void>,
            ) => Promise<void>;
            goto: (url: string, opts: Record<string, unknown>) => Promise<void>;
            waitForTimeout: (ms: number) => Promise<void>;
            screenshot: (opts: Record<string, unknown>) => Promise<Buffer>;
          }>;
          close: () => Promise<void>;
        }>;
      };
    };
    const launchOptions = process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, headless: true }
      : { headless: true };
    const browser = await pw.chromium.launch(launchOptions);
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      await page.route("**/*", async (route) => {
        const reqUrl = route.request().url();
        if (!isSafePublicHttpsUrl(reqUrl)) {
          await route.abort();
          return;
        }
        await route.continue();
      });
      await page.goto(websiteUrl, { waitUntil: "domcontentloaded", timeout: 5000 });
      await page.waitForTimeout(400);
      return await page.screenshot({ type: "png" });
    } finally {
      await browser.close();
    }
  } catch {
    return null;
  }
}

export async function captureWebsiteProof(
  websiteUrl: string,
  requestedTitle: string | undefined,
  label: Mark,
) {
  await assertSafePublicFetchUrl(websiteUrl);
  const fetched = await safeFetchPublicWebPage(websiteUrl);
  const resolvedTitle =
    requestedTitle?.trim() ||
    (fetched.ok && fetched.title ? fetched.title : new URL(websiteUrl).host);
  const png =
    (fetched.ok ? await tryBrowserScreenshot(fetched.finalUrl) : null) ??
    (await renderFallbackWebsitePng(websiteUrl, resolvedTitle));
  const preview = await imagePreview(png, "image/png", label);
  return {
    title: resolvedTitle.slice(0, 160),
    masterPngBytes: png,
    previewBytes: preview.bytes,
    width: preview.width,
    height: preview.height,
    mime: preview.mime,
  };
}
