import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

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

/** Guard for route handlers. Returns a 401 response to send back, or null when signed in. */
export async function requireAdminRoute(): Promise<NextResponse | null> {
  if (await hasAdminSession()) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
