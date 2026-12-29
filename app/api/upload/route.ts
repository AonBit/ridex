import { NextResponse } from "next/server";
import { detectImageType } from "@/lib/image-type";
import { prisma } from "@/lib/prisma";
import { requireAdminRoute } from "@/lib/require-admin";
import { saveUpload } from "@/lib/storage";

// Keep in sync with MAX_BYTES in components/forms/cover-upload-field.tsx.
const MAX_FILE_BYTES = 5 * 1024 * 1024;
// Allowance for multipart boundaries, part headers and the usedBy field.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminRoute();
  if (unauthorized) return unauthorized;

  // Reject oversized requests before buffering the body; file.size is still checked below.
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES + MULTIPART_OVERHEAD_BYTES) {
    return errorResponse("File is too large (max 5MB)", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("Invalid form data", 400);
  }

  const file = formData.get("file");
  const usedBy = formData.get("usedBy");

  if (!(file instanceof File)) {
    return errorResponse("No file provided", 400);
  }
  if (file.size > MAX_FILE_BYTES) {
    return errorResponse("File is too large (max 5MB)", 413);
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const imageType = detectImageType(buffer);
    if (!imageType) {
      return errorResponse("Only JPG and PNG images are allowed", 400);
    }

    const saved = await saveUpload(buffer, imageType, file.name);

    const asset = await prisma.mediaAsset.create({
      data: {
        path: saved.path,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        size: saved.size,
        usedBy: typeof usedBy === "string" ? usedBy : null
      }
    });

    return NextResponse.json({ asset });
  } catch (error) {
    // Callers parse every response as JSON, so never fall through to the default error page.
    console.error("Upload failed", error);
    return errorResponse("Upload failed", 500);
  }
}
