// src/utils/fileUploader.ts
import multer from "multer";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "crypto";
import { envVars } from "../config/env"; // <-- import envVars from env.ts

// ------------------ Multer memory storage ------------------
const upload = multer({ storage: multer.memoryStorage() });

// ------------------ S3 Client ------------------
const s3 = new S3Client({
  region: envVars.aws.REGION,
  credentials: {
    accessKeyId: envVars.aws.ACCESS_KEY_ID,
    secretAccessKey: envVars.aws.SECRET_ACCESS_KEY,
  },
});

// ------------------ S3 Helpers ------------------

// Upload a single file
const uploadToS3 = async (file: Express.Multer.File) => {
  const key = `trucks/${randomUUID()}-${file.originalname}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: envVars.aws.BUCKET_NAME,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );

  return {
    key,
    url: `https://${envVars.aws.BUCKET_NAME}.s3.${envVars.aws.REGION}.amazonaws.com/${key}`,
  };
};

// Upload multiple files
const uploadMultipleToS3 = async (files: Express.Multer.File[]) => {
  return Promise.all(files.map((file) => uploadToS3(file)));
};

// Delete file from S3
const deleteFromS3 = async (key: string) => {
  await s3.send(
    new DeleteObjectCommand({
      Bucket: envVars.aws.BUCKET_NAME,
      Key: key,
    })
  );
  return { message: "File deleted successfully" };
};

// ------------------ Export ------------------
export const s3fileUploader = {
  upload,                // multer middleware
  uploadToS3,
  uploadMultipleToS3,
  deleteFromS3,
};