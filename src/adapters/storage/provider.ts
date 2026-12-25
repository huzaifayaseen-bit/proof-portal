import { S3Client } from "@aws-sdk/client-s3";
import { localStorage } from "./local";
import { s3Storage } from "./s3";
import { supabaseStorage } from "./supabase";
import { MissingObject, type Location } from "./index";
import { parseEnv } from "@/lib/env";
export function storage(location?: Location) {
  const env = parseEnv();
  if (location?.backend === "supabase" || (!location && env.STORAGE_PROVIDER === "supabase"))
    return supabaseStorage(env.SUPABASE_STORAGE_URL!, env.SUPABASE_STORAGE_SECRET_KEY!);
  return env.STORAGE_PROVIDER !== "s3"
    ? localStorage()
    : s3Storage(
        new S3Client({
          region: env.S3_REGION!,
          ...(env.S3_ENDPOINT
            ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true }
            : {}),
          ...(env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
            ? {
                credentials: {
                  accessKeyId: env.S3_ACCESS_KEY_ID,
                  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
                },
              }
            : {}),
        }),
        env.S3_BUCKET!,
      );
}

export function newLocation(location: Location): Location {
  return parseEnv().STORAGE_PROVIDER === "supabase"
    ? { ...location, backend: "supabase" }
    : location;
}

export async function readLogo(location: Location) {
  return storage().read(location).catch((error) => {
    if (parseEnv().STORAGE_PROVIDER === "supabase" && error instanceof MissingObject)
      return localStorage().read(location);
    throw error;
  });
}
