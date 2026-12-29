import { NextResponse } from "next/server";
import { importSchema } from "@/lib/import-schema";
import { prisma } from "@/lib/prisma";
import { requireAdminRoute } from "@/lib/require-admin";

export async function POST(request: Request) {
  const unauthorized = await requireAdminRoute();
  if (unauthorized) return unauthorized;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = importSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid import data", issues: parsed.error.issues }, { status: 400 });
  }

  const { siteConfig, themeConfig, pageContent } = parsed.data;

  // The singleton rows rely on the schema's @default(1) for their id on create.
  await prisma.$transaction(async (tx) => {
    if (siteConfig) {
      await tx.siteConfig.upsert({ where: { id: 1 }, update: siteConfig, create: siteConfig });
    }
    if (themeConfig) {
      await tx.themeConfig.upsert({ where: { id: 1 }, update: themeConfig, create: themeConfig });
    }
    if (pageContent) {
      await tx.pageContent.upsert({ where: { id: 1 }, update: pageContent, create: pageContent });
    }
  });

  return NextResponse.json({ ok: true });
}
