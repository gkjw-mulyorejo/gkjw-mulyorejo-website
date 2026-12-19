import path from "node:path";
import { fileURLToPath } from "node:url";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../../../src/lib/env";

const ASSET_ROOT = fileURLToPath(new URL("../assets/", import.meta.url));

let configured = false;

function configureCloudinary(): void {
  if (configured) {
    return;
  }

  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

export type UploadedSeedImage = {
  publicId: string;
  storageKey: string;
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  originalFilename: string;
};

export async function uploadSeedImage(
  relativePath: string,
  publicId: string,
): Promise<UploadedSeedImage> {
  configureCloudinary();

  const filePath = path.join(ASSET_ROOT, relativePath);
  const result = await cloudinary.uploader.upload(filePath, {
    public_id: publicId,
    resource_type: "image",
    overwrite: true,
    unique_filename: false,
    use_filename: false,
  });

  const format = (result.format ?? path.extname(filePath).slice(1)).toLowerCase();
  const mimeType =
    format === "png"
      ? "image/png"
      : format === "webp"
        ? "image/webp"
        : "image/jpeg";

  return {
    publicId: result.public_id,
    storageKey: `${result.public_id}.${format}`,
    url: result.secure_url,
    width: result.width,
    height: result.height,
    sizeBytes: result.bytes,
    mimeType,
    originalFilename: path.basename(filePath),
  };
}
