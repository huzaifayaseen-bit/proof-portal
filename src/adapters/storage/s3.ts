import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { AppError } from "@/domain/errors";
import { ExistingObject, key, MAX_STORAGE_OBJECT_BYTES, type StorageAdapter } from "./index";

export function s3Storage(client: S3Client, Bucket: string): StorageAdapter {
  return {
    async put(l, Body, ContentType) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key(l),
          Body,
          ContentType,
          IfNoneMatch: "*",
        }),
      ).catch((error: unknown) => {
        if (error instanceof Error && error.name === "PreconditionFailed") throw new ExistingObject();
        throw error;
      });
    },
    async read(l) {
      const { Body } = await client.send(
        new GetObjectCommand({ Bucket, Key: key(l) }),
      );
      if (!Body) throw new Error("Missing object");
      return Body.transformToByteArray();
    },
    async delete(l) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key(l) }));
    },
    async presignPut(l, ContentType, ContentLength, expiresInSeconds = 300) {
      if (
        !Number.isInteger(ContentLength) ||
        ContentLength <= 0 ||
        ContentLength > MAX_STORAGE_OBJECT_BYTES
      ) {
        throw new AppError(413, "TOO_LARGE", "Object exceeds maximum upload size.");
      }
      const expiresIn = Math.min(Math.max(expiresInSeconds, 60), 900);
      return getSignedUrl(
        client as unknown as Parameters<typeof getSignedUrl>[0],
        new PutObjectCommand({
          Bucket,
          Key: key(l),
          ContentType,
          ContentLength,
          IfNoneMatch: "*",
        }) as unknown as Parameters<typeof getSignedUrl>[1],
        { expiresIn },
      );
    },
    async presignGet(l, options) {
      const expiresIn = Math.min(Math.max(options?.expiresInSeconds ?? 60, 15), 300);
      return getSignedUrl(
        client as unknown as Parameters<typeof getSignedUrl>[0],
        new GetObjectCommand({
          Bucket,
          Key: key(l),
          ...(options?.contentType
            ? { ResponseContentType: options.contentType }
            : {}),
          ...(options?.contentDisposition
            ? { ResponseContentDisposition: options.contentDisposition }
            : {}),
        }) as unknown as Parameters<typeof getSignedUrl>[1],
        { expiresIn },
      );
    },
  };
}
