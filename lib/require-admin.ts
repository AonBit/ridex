import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { normalizeLocale } from "@/lib/i18n";

// Do not add "use server" here: every export of such a module becomes a public endpoint.

async function hasAdminSession() {
  const session = await auth();
  return Boolean(session?.user);
}

/**
 * Guard for server actions. Must be the first statement of the action and must not be
 * wrapped in a try/catch: redirect() aborts execution by throwing.
 */
export async function requireAdminAction(): Promise<void> {
  if (!(await hasAdminSession())) {
    redirect("/login");
  }
}

/**
 * Guard for admin pages. Must be the first statement of the page: Next.js renders pages
 * alongside their layout, so a redirect in the layout does not keep page data out of the response.
 */
export async function requireAdminPage(locale?: string): Promise<void> {
  if (!(await hasAdminSession())) {
    redirect(`/${normalizeLocale(locale)}/login`);
  }
}

/** Guard for route handlers. Returns a 401 response to send back, or null when signed in. */
export async function requireAdminRoute(): Promise<NextResponse | null> {
  if (await hasAdminSession()) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
