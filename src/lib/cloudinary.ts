import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/api/errors";
import type { ContentMediaMimeType } from "@/modules/content/schemas";

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

const EXTENSIONS: Record<ContentMediaMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function detectImageMimeType(
  buffer: Uint8Array,
): ContentMediaMimeType | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function assertImageMagicBytes(
  buffer: Uint8Array,
  declaredMime: string,
): ContentMediaMimeType {
  const detected = detectImageMimeType(buffer);

  if (!detected || detected !== declaredMime) {
    throw new ApiError(
      422,
      "UPLOAD_CONTENT_MISMATCH",
      "Isi berkas tidak sesuai tipe.",
    );
  }

  return detected;
}

export type CloudinaryImage = {
  publicId: string;
  secureUrl: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
};

export async function uploadPublicImage(
  buffer: Buffer,
  folder = "public/content",
): Promise<CloudinaryImage> {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const publicId = `${folder}/${now.getUTCFullYear()}/${month}/${randomUUID()}`;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "image",
        public_id: publicId,
        unique_filename: false,
        overwrite: false,
        transformation: [{ flags: ["force_strip"] }],
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new ApiError(
              502,
              "SERVICE_UNAVAILABLE",
              "Gagal mengunggah gambar. Coba lagi.",
            ),
          );
          return;
        }

        resolve({
          publicId: result.public_id,
          secureUrl: result.secure_url,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
          format: result.format,
        });
      },
    );

    stream.end(buffer);
  });
}

export async function uploadPrivateRaw(
  buffer: Uint8Array,
  publicId: string,
): Promise<{ publicId: string; bytes: number }> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        type: "private",
        public_id: publicId,
        unique_filename: false,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Cloudinary raw upload failed"));
          return;
        }

        resolve({
          publicId: result.public_id,
          bytes: result.bytes,
        });
      },
    );

    stream.end(Buffer.from(buffer));
  });
}

export async function deletePrivateRaw(publicId: string): Promise<boolean> {
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: "raw",
      type: "private",
      invalidate: true,
    });

    return result.result === "ok" || result.result === "not found";
  } catch (error) {
    console.error("Cloudinary private raw delete failed", { publicId, error });
    return false;
  }
}

export function privateRawDownloadUrl(
  publicId: string,
  format: string,
  expiresAt: Date,
): string {
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: "raw",
    type: "private",
    expires_at: Math.floor(expiresAt.getTime() / 1000),
    attachment: true,
  });
}

export async function deletePublicImage(publicId: string): Promise<boolean> {
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
      invalidate: true,
    });

    return result.result === "ok" || result.result === "not found";
  } catch (error) {
    console.error("Cloudinary delete failed", { publicId, error });
    return false;
  }
}

export function contentStorageKey(
  publicId: string,
  mimeType: ContentMediaMimeType,
): string {
  return `${publicId}.${EXTENSIONS[mimeType]}`;
}
