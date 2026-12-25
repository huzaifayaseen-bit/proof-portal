import { lookup } from "node:dns/promises";
import { AppError } from "@/domain/errors";
import {
  isPrivateOrReservedIp,
  isSafePublicHttpsUrl,
} from "@/domain/validation/url";

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function assertSafePublicFetchUrl(rawUrl: string): Promise<URL> {
  if (!isSafePublicHttpsUrl(rawUrl)) {
    throw new AppError(
      400,
      "UNSAFE_URL",
      "Enter a public https:// website URL.",
    );
  }
  const url = new URL(rawUrl);
  if (!isPrivateOrReservedIp(url.hostname)) {
    const records = await lookup(url.hostname, { all: true }).catch(() => []);
    for (const record of records) {
      if (isPrivateOrReservedIp(record.address)) {
        throw new AppError(
          400,
          "UNSAFE_URL",
          "Private or internal network URLs are not allowed.",
        );
      }
    }
  }
  return url;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&nbsp;", " ")
    .replace(/&#(\d+);/g, (raw, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0x20 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : raw;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (raw, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0x20 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : raw;
    })
    .replaceAll("&amp;", "&");
}

export function sanitizeHtmlForProofFrame(html: string, finalUrl: URL): string {
  const cleaned = html
    .replace(
      /<meta\b[^>]*http-equiv=["']?(?:content-security-policy|refresh)["']?[^>]*>/gi,
      "",
    )
    .replace(/<base\b[^>]*>/gi, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<script\b[^>]*\/?>/gi, "")
    .replace(/<link\b[^>]*rel=["']?modulepreload["']?[^>]*>/gi, "")
    .replace(
      /<link\b(?=[^>]*\brel=["']?preload["']?)(?=[^>]*\bas=["']?script["']?)[^>]*>/gi,
      "",
    )
    .replace(/<(?:link|img|video|audio)\b[^>]*>/gi, (tag) =>
      tag
        .replace(/\bloading=(["'])lazy\1/gi, 'loading="eager"')
        .replace(/\s+crossorigin(?:=(["'])[^"']*\1|=[^\s/>]+)?/gi, ""),
    );

  const baseHref = escapeHtml(finalUrl.origin + finalUrl.pathname);
  const injectedHead = [
    `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'">`,
    `<meta name="referrer" content="no-referrer">`,
    `<base href="${baseHref}" target="_blank">`,
  ].join("\n");

  if (/<head\b[^>]*>/i.test(cleaned)) {
    return cleaned.replace(/<head\b[^>]*>/i, (m) => `${m}\n${injectedHead}`);
  }
  return `<!doctype html><html><head>${injectedHead}</head><body>${cleaned}</body></html>`;
}

export function isEmptyClientSpaShell(html: string): boolean {
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body\s*>/i.exec(html);
  const body = bodyMatch?.[1] ?? html;
  const hasVisualMedia = /<(?:img|picture|video|canvas|svg|iframe)\b/i.test(body);
  if (hasVisualMedia) return false;
  const visibleText = body
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(?:script|style|noscript)\b[^>]*>[\s\S]*?<\/(?:script|style|noscript)\s*>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (visibleText.length > 0) return false;
  return /\bid=["']?(?:root|app|__next|__nuxt)["']?/i.test(body);
}

export function extractHtmlTitle(html: string): string | null {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match?.[1]) return null;
  const cleaned = decodeHtmlEntities(match[1]).replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 140) : null;
}

export async function safeFetchPublicWebPage(rawUrl: string): Promise<
  | { ok: true; finalUrl: string; html: string; title: string | null }
  | { ok: false; reason: string; finalUrl: string }
> {
  let current = await assertSafePublicFetchUrl(rawUrl);

  for (let hop = 0; hop <= 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(current.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "ProofPortalWebReviewer/1.0 (+https://proofportal.app)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        },
      });
      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get("location")
      ) {
        const nextUrl = new URL(response.headers.get("location")!, current);
        current = await assertSafePublicFetchUrl(nextUrl.toString());
        continue;
      }
      if (!response.ok) {
        return {
          ok: false,
          reason: `Target site responded with HTTP ${response.status}.`,
          finalUrl: current.toString(),
        };
      }
      const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
        return {
          ok: false,
          reason: "Target URL did not return an HTML page.",
          finalUrl: current.toString(),
        };
      }
      const buf = Buffer.from(await response.arrayBuffer());
      const rawHtml = buf.subarray(0, MAX_HTML_BYTES).toString("utf8");
      const title = extractHtmlTitle(rawHtml);
      return {
        ok: true,
        finalUrl: current.toString(),
        html: sanitizeHtmlForProofFrame(rawHtml, current),
        title,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      return {
        ok: false,
        reason: "Could not reach this website live right now.",
        finalUrl: current.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    reason: "Too many redirects while loading this website.",
    finalUrl: current.toString(),
  };
}
