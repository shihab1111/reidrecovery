import { S3Client } from "@aws-sdk/client-s3";
import { envVars } from "../config/env";

export const s3 = new S3Client({
  region: envVars.aws.REGION,
  credentials: {
    accessKeyId: envVars.aws.ACCESS_KEY_ID,
    secretAccessKey: envVars.aws.SECRET_ACCESS_KEY,
  },
});