import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { HTTPException } from "hono/http-exception";
import { config } from "../config";

export interface ProcessedMedia {
  publicImageUrl: string;
  privateImageUrl: string;
}

const PUBLIC_UPLOAD_DIR = path.resolve("uploads/public");
const PRIVATE_UPLOAD_DIR = path.resolve("uploads/private");

function ensureUploadDirs() {
  if (!fs.existsSync(PUBLIC_UPLOAD_DIR)) fs.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
}

/**
 * Processes an uploaded image into a 4:3 JPEG thumbnail.
 * If sensitive=true, applies real server-side Gaussian blur via Sharp so the original
 * image is NEVER exposed publicly.
 */
export async function processUploadedImage(
  buffer: Buffer,
  sensitive: boolean,
  storage = config.storageMode
): Promise<ProcessedMedia> {
  const id = crypto.randomUUID();
  let originalOut: Buffer;
  let publicOut: Buffer;

  try {
    const sharpMod = await import("sharp");
    const sharp = sharpMod.default;

    originalOut = await sharp(buffer)
      .rotate()
      .resize(800, 600, { fit: "cover" })
      .jpeg({ quality: 82 })
      .toBuffer();

    if (sensitive) {
      publicOut = await sharp(originalOut)
        .blur(20)
        .modulate({ brightness: 0.92 })
        .jpeg({ quality: 72 })
        .toBuffer();
    } else {
      publicOut = originalOut;
    }
  } catch (cause) {
    throw new HTTPException(400, {
      message: "Unable to process image. Please upload a valid image.",
      cause,
    });
  }

  if (storage === "db") {
    return {
      publicImageUrl: `data:image/jpeg;base64,${publicOut.toString("base64")}`,
      privateImageUrl: `data:image/jpeg;base64,${originalOut.toString("base64")}`,
    };
  }

  ensureUploadDirs();
  const publicFilename = `${id}${sensitive ? "_masked" : ""}.jpg`;
  const privateFilename = `${id}_orig.jpg`;
  const media: ProcessedMedia = {
    publicImageUrl: `/api/uploads/public/${publicFilename}`,
    privateImageUrl: `/api/uploads/private/${privateFilename}`,
  };

  try {
    fs.writeFileSync(path.join(PUBLIC_UPLOAD_DIR, publicFilename), publicOut);
    fs.writeFileSync(path.join(PRIVATE_UPLOAD_DIR, privateFilename), originalOut);
  } catch (error) {
    cleanupUploadedImage(media);
    throw error;
  }

  return media;
}

export function cleanupUploadedImage(media: { publicImageUrl: string | null; privateImageUrl: string | null }): void {
  for (const [url, directory, pattern] of [
    [media.publicImageUrl, PUBLIC_UPLOAD_DIR, /^\/api\/uploads\/public\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:_masked)?\.jpg)$/],
    [media.privateImageUrl, PRIVATE_UPLOAD_DIR, /^\/api\/uploads\/private\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}_orig\.jpg)$/],
  ] as const) {
    if (!url) continue;
    const match = pattern.exec(url);
    if (!match || match[0] !== url) continue;
    try {
      fs.unlinkSync(path.join(directory, match[1]));
    } catch {
      // Best-effort rollback must not replace the upload or transaction error.
    }
  }
}

export async function readPrivateImage(url: string | null): Promise<Buffer | null> {
  if (!url) return null;
  if (url.startsWith("data:image/jpeg;base64,")) {
    return Buffer.from(url.slice("data:image/jpeg;base64,".length), "base64");
  }
  const match = /^\/api\/uploads\/private\/([0-9a-f-]+_orig\.jpg)$/.exec(url);
  if (!match || match[0] !== url) return null;
  try {
    return fs.readFileSync(path.join(PRIVATE_UPLOAD_DIR, match[1]));
  } catch {
    return null;
  }
}
