function parseIpv4(clean: string): [number, number, number, number] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (!match) return null;
  const parts = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (parts.some((n) => n < 0 || n > 255)) return null;
  return parts as [number, number, number, number];
}

export function isPrivateOrReservedIp(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, "").toLowerCase();
  const ipv4 = parseIpv4(clean);
  if (ipv4) {
    const [a, b] = ipv4;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (clean.includes(":")) {
    // Reject loopback, unspecified, ULA (fc00::/7), link-local (fe80::/10), and IPv4-mapped addresses.
    if (
      clean === "::" ||
      clean === "::1" ||
      /^0*:0*:0*:0*:0*:0*:0*:[01]$/.test(clean) ||
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb") ||
      clean.startsWith("::ffff:") ||
      clean.includes(".")
    ) {
      return true;
    }
    return false;
  }
  return false;
}

export function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (!host) return false;
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".arpa")
    ) {
      return false;
    }
    if (isPrivateOrReservedIp(host)) return false;
    return host.includes(".");
  } catch {
    return false;
  }
}

export function isSafeWebhookUrl(
  raw: string,
  provider: "slack" | "discord",
): boolean {
  if (!isSafePublicHttpsUrl(raw)) return false;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (provider === "slack") {
      return host === "hooks.slack.com" && url.pathname.startsWith("/services/");
    }
    return (
      (host === "discord.com" || host === "discordapp.com") &&
      url.pathname.startsWith("/api/webhooks/")
    );
  } catch {
    return false;
  }
}
