/**
 * Sets a new password for an existing admin user.
 *
 * Reads ADMIN_EMAIL and ADMIN_PASSWORD from the environment, because the seed
 * never touches existing accounts. Run with: npm run admin:reset-password
 *
 * The runtime image does not contain lib/, so do not import from it here.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

// Must match the minimum enforced by the login schema in lib/auth.ts.
const MIN_PASSWORD_LENGTH = 8;

// Creating the client also loads .env, so read the environment only after this.
const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email?.trim() || !password?.trim()) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must both be set.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) {
    throw new Error(`No user with email "${email}" exists. Nothing was changed.`);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 10) }
  });
  console.log(`[admin] Password updated for "${email}". Sessions that are already signed in stay valid.`);
}

main()
  .catch((error) => {
    console.error("[admin] Password reset failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
