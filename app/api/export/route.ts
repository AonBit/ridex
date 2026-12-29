import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminRoute } from "@/lib/require-admin";

// Never prerender: the response depends on the session and on live data.
export const dynamic = "force-dynamic";

export async function GET() {
  const unauthorized = await requireAdminRoute();
  if (unauthorized) return unauthorized;

  const [siteConfig, themeConfig, pageContent, navItems, cars, blogPosts, faqItems, whyUsItems] = await Promise.all([
    prisma.siteConfig.findUnique({ where: { id: 1 } }),
    prisma.themeConfig.findUnique({ where: { id: 1 } }),
    prisma.pageContent.findUnique({ where: { id: 1 } }),
    prisma.navItem.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.fleetCar.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.blogPost.findMany({ orderBy: { updatedAt: "desc" } }),
    prisma.faqItem.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.whyUsItem.findMany({ orderBy: { order: "asc" } })
  ]);

  return NextResponse.json({
    exportedAt: new Date().toISOString(),
    siteConfig,
    themeConfig,
    pageContent,
    navItems,
    cars,
    blogPosts,
    faqItems,
    whyUsItems
  });
}
