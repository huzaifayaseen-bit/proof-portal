import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { EmailAdapter } from "./index";
export function outbox(dir = ".data/outbox"): EmailAdapter {
  return {
    async send(message) {
      const id = randomUUID();
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(join(dir, id + ".json"), JSON.stringify(message), {
        mode: 0o600,
        flag: "wx",
      });
      return id;
    },
  };
}
