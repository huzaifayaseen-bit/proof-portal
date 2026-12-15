const sensitive =
  /token|password|secret|signature|authorization|cookie|credential|email|api.?key|payload|name|body/i;
export function logLine(event: string, fields: Record<string, unknown> = {}) {
  return JSON.stringify(
    { time: new Date().toISOString(), event, fields },
    (key, value: unknown) => {
      if (sensitive.test(key)) return "[redacted]";
      if (typeof value === "bigint") return String(value);
      if (typeof value !== "string") return value;
      return value
        .replace(/(\/(?:review|invite)\/)[^/?\s]+/gi, "$1[redacted]")
        .replace(
          /((?:bearer|password|token|secret|signature|api.?key)[\s=:]+)[^&\s]+/gi,
          "$1[redacted]",
        )
        .replace(
          /\S+@\S+|\b(?:whsec_|sk_|re_)[\w-]+|[\w-]{40,}(?:\.[\w-]+)?/g,
          "[redacted]",
        );
    },
  );
}
export const log = (event: string, fields?: Record<string, unknown>) =>
  console.log(logLine(event, fields));
