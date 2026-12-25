import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
test("fresh migration enforces tenant references", async () => {
  const db = new PGlite();
  try {
    for (const file of [
      "0001_initial.sql",
      "0002_subscription_flag.sql",
      "0003_studio_workspace_and_delivery.sql",
      "0004_watermark_presets.sql",
      "0005_phase16_commercial_features.sql",
    ]) {
      await db.exec(await readFile(`src/db/migrations/${file}`, "utf8"));
    }
    await db.exec(`INSERT INTO workspaces(name,slug) VALUES ('North','north'),('South','south');
 INSERT INTO users(email,name,password_hash) VALUES ('test@example.org','Sam','sample');
 INSERT INTO projects(workspace_id,title,client_name,status,created_by_user_id)
 SELECT w.id,'Campaign','Alex','draft',u.id FROM workspaces w,users u WHERE slug='north';`);
    await expect(
      db.exec(`INSERT INTO assets(workspace_id,project_id,title,media_type)
 SELECT w.id,p.id,'Poster','image' FROM workspaces w,projects p WHERE slug='south'`),
    ).rejects.toMatchObject({ code: "23503" });
  } finally {
    await db.close();
  }
}, 30000);
