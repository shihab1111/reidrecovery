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
  // Sanitize filename - replace spaces with hyphens
  const sanitizedFilename = file.originalname.replace(/\s+/g, '-');
  const key = `trucks/${randomUUID()}-${sanitizedFilename}`;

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

// Extract S3 key from URL
const extractKeyFromUrl = (url: string): string | null => {
  if (!url) return null;
  try {
    // URL format: https://{bucket}.s3.{region}.amazonaws.com/{key}
    const urlObj = new URL(url);
    let pathname = urlObj.pathname;
    
    // Remove leading slash
    if (pathname.startsWith('/')) {
      pathname = pathname.substring(1);
    }
    
    // Decode URL-encoded characters (spaces become %20, etc.)
    const decodedPathname = decodeURIComponent(pathname);
    
    ;
    ;
    
    return decodedPathname;
  } catch (error) {
    
    return null;
  }
};

// Delete file from S3 using URL
const deleteFromS3ByUrl = async (url: string) => {
  if (!url) return null;
  
  ;
  const key = extractKeyFromUrl(url);
  ;
  
  if (!key) return null;
  
  return await deleteFromS3(key);
};

// ------------------ Export ------------------
export const s3fileUploader = {
  upload,                // multer middleware
  uploadToS3,
  uploadMultipleToS3,
  deleteFromS3,
  extractKeyFromUrl,
  deleteFromS3ByUrl,
};