// Runs the real seed against a throwaway SQLite database to prove it never overwrites data.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Locale, Prisma, PrismaClient } from "@prisma/client";

const ROOT = path.resolve(__dirname, "..");
const PRISMA_CLI = path.join(ROOT, "node_modules/prisma/build/index.js");
const TSX_CLI = path.join(ROOT, "node_modules/tsx/dist/cli.mjs");
const ADMIN_EMAIL = "seed-test@example.com";

test("seed only creates missing data", { timeout: 300_000 }, async (t) => {
  const workDir = mkdtempSync(path.join(tmpdir(), "ridex-seed-test-"));
  const databaseUrl = `file:${path.join(workDir, "test.db")}`;
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  t.after(async () => {
    await prisma.$disconnect();
    rmSync(workDir, { recursive: true, force: true });
  });

  // The env is built from scratch. Unset values are passed as "" (which the seed treats
  // as unset) so that Prisma cannot fill them in from a local .env file.
  function run(args: string[], adminPassword = "") {
    return spawnSync(process.execPath, args, {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 120_000,
      env: {
        NODE_ENV: "test",
        PATH: process.env.PATH,
        HOME: workDir,
        TMPDIR: workDir,
        CHECKPOINT_DISABLE: "1",
        DATABASE_URL: databaseUrl,
        ADMIN_EMAIL,
        ADMIN_PASSWORD: adminPassword
      }
    });
  }
  const seed = (adminPassword?: string) => run([TSX_CLI, "prisma/seed.ts"], adminPassword);

  /** All rows of all models, so that newly added models are covered automatically. */
  async function snapshot() {
    const tables: Record<string, unknown[]> = {};
    for (const model of Object.values(Prisma.ModelName)) {
      const delegate = prisma[(model[0].toLowerCase() + model.slice(1)) as "user"];
      tables[model] = await delegate.findMany({ orderBy: { id: "asc" } });
    }
    return tables;
  }

  const push = run([PRISMA_CLI, "db", "push", "--skip-generate", "--schema", "prisma/schema.prisma"]);
  assert.equal(push.status, 0, push.stderr || push.stdout);

  const failed = seed();
  assert.notEqual(failed.status, 0, "seed must fail without ADMIN_PASSWORD on an empty database");
  assert.match(failed.stderr, /ADMIN_PASSWORD/);
  for (const [model, rows] of Object.entries(await snapshot())) {
    assert.equal(rows.length, 0, `${model} was written by the failed seed`);
  }

  const first = seed("first-test-password");
  assert.equal(first.status, 0, first.stderr);
  assert.equal(await prisma.user.count(), 1);
  assert.ok(await prisma.fleetCar.count(), "demo cars are created on the first run");

  // Simulate admin edits.
  await prisma.pageContent.update({
    where: { id: 1 },
    data: {
      heroTitle: "Edited title",
      seoTitle: "Edited SEO",
      showWhyUs: false,
      showTestimonials: true,
      showFaq: false,
      showBlog: true
    }
  });
  await prisma.siteConfig.update({ where: { id: 1 }, data: { footerCopyright: "Edited footer" } });
  for (const key of ["page.heroTitle", "footer.region.title", "footer.region.items"]) {
    await prisma.localizedText.update({
      where: { key_locale: { key, locale: Locale.ja } },
      data: { value: `Edited ${key}` }
    });
  }
  await prisma.user.update({ where: { email: ADMIN_EMAIL }, data: { passwordHash: "edited-hash" } });
  await prisma.faqItem.deleteMany();
  await prisma.navItem.deleteMany();
  await prisma.fleetCar.deleteMany();
  const edited = await snapshot();

  for (const password of ["another-test-password", undefined]) {
    const rerun = seed(password);
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.deepEqual(await snapshot(), edited, `data changed (password ${password ? "changed" : "unset"})`);
  }
});
