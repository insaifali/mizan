import "server-only";
import { S3Client } from "@aws-sdk/client-s3";
import { r2Endpoint } from "@/lib/business/r2-endpoint";

export function attachmentStorage() {
  const {
    ATTACHMENT_R2_ENDPOINT,
    ATTACHMENT_R2_BUCKET: bucket,
    ATTACHMENT_R2_ACCESS_KEY_ID: accessKeyId,
    ATTACHMENT_R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;
  const endpoint = r2Endpoint(ATTACHMENT_R2_ENDPOINT);
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;

  return {
    bucket,
    client: new S3Client({
      endpoint,
      region: "auto",
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    }),
  };
}
