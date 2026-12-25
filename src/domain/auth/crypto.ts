import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash,
  createHmac,
} from "node:crypto";
import { z } from "zod";
export const sessionToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 ** 2 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    "scrypt$" + salt + "$" + (await derive(password, salt)).toString("hex")
  );
}
export async function verifyPassword(password: string, stored: string) {
  const [, salt, key] =
    /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(stored) ?? [];
  return (
    !!salt &&
    !!key &&
    timingSafeEqual(await derive(password, salt), Buffer.from(key, "hex"))
  );
}
const times = { iat: z.int().nonnegative(), exp: z.int().positive() };
const schema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...times,
    kind: z.literal("download"),
    versionId: z.uuid(),
    workspaceId: z.uuid(),
    projectId: z.uuid(),
    linkId: z.uuid(),
  }),
  z.strictObject({
    ...times,
    kind: z.literal("review"),
    linkId: z.uuid(),
    projectId: z.uuid(),
  }),
  z.strictObject({
    ...times,
    kind: z.literal("review_unlock"),
    linkId: z.uuid(),
    projectId: z.uuid(),
    passDigest: z.string().min(8).max(32),
  }),
  z.strictObject({
    ...times,
    kind: z.literal("invite"),
    inviteId: z.uuid(),
    workspaceId: z.uuid(),
  }),
]);
type Claims = z.infer<typeof schema>;
const signature = (payload: string, key: string) =>
  createHmac("sha256", key).update(payload).digest("base64url");
export function signToken(claims: Claims, key: string) {
  const payload = Buffer.from(JSON.stringify(schema.parse(claims))).toString(
    "base64url",
  );
  return payload + "." + signature(payload, key);
}
export function verifyToken(
  token: string,
  kind: Claims["kind"],
  key: string,
  now = Math.floor(Date.now() / 1000),
) {
  if (token.length > 2048) return null;
  const [payload, sig, ...extra] = token.split(".");
  if (
    !payload ||
    !sig ||
    extra.length ||
    !/^[-\w]{43}$/.test(sig) ||
    !timingSafeEqual(Buffer.from(sig), Buffer.from(signature(payload, key)))
  )
    return null;
  try {
    const claims = schema.parse(
      JSON.parse(Buffer.from(payload, "base64url").toString()),
    );
    return claims.kind === kind && claims.iat <= now && claims.exp > now
      ? claims
      : null;
  } catch {
    return null;
  }
}
