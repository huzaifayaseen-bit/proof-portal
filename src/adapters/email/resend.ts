import { z } from "zod";
import type { EmailAdapter } from "./index";
export function resend(apiKey: string, from: string): EmailAdapter {
  return {
    async send(message) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...message, from }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Email delivery failed");
      return z.object({ id: z.string() }).parse(await response.json()).id;
    },
  };
}
