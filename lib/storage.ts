import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import type { ImageType } from "@/lib/image-type";

const uploadDir = process.env.UPLOAD_DIR ?? "./data/uploads";
const MAX_STEM_LENGTH = 40;

export function getUploadDir() {
  return path.resolve(uploadDir);
}

// The name is generated here; the client's name only contributes a sanitized, optional suffix.
function buildFileName(originalName: string, extension: ImageType["extension"]) {
  const stem = originalName
    .replace(/\.[^.]*$/, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .slice(0, MAX_STEM_LENGTH)
    .replace(/^-+|-+$/g, "");
  const prefix = `${Date.now()}-${randomBytes(4).toString("hex")}`;
  return `${stem ? `${prefix}-${stem}` : prefix}.${extension}`;
}

export async function saveUpload(buffer: Buffer, imageType: ImageType, originalName: string) {
  const fileName = buildFileName(originalName, imageType.extension);
  const targetDir = getUploadDir();
  await mkdir(targetDir, { recursive: true });

  // "wx" fails instead of overwriting an existing file.
  await writeFile(path.join(targetDir, fileName), buffer, { flag: "wx" });

  return {
    fileName,
    path: `/api/media/${fileName}`,
    size: buffer.byteLength,
    mimeType: imageType.mimeType
  };
}
