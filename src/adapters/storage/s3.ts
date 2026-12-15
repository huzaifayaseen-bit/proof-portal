import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { key, type StorageAdapter } from "./index";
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
      );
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
  };
}
