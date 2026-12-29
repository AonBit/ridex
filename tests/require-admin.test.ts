// Behaviour of the guards themselves; auth-guard.test.ts only checks that they are called.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";

const load = createRequire(__filename);
let session: unknown = null;

// Stub lib/auth before the guard module loads it: the real one needs a Next.js request scope.
const authPath = path.resolve(__dirname, "../lib/auth.ts");
load.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: { auth: async () => session } } as unknown as NodeModule;
const { requireAdminAction, requireAdminPage, requireAdminRoute } = load("../lib/require-admin") as typeof import("../lib/require-admin");

const redirectsTo = (target: string) => (error: { digest?: string }) => {
  assert.equal(error.digest?.split(";")[0], "NEXT_REDIRECT");
  assert.equal(error.digest?.split(";")[2], target);
  return true;
};

test("guards reject requests without a signed-in user", async () => {
  for (const value of [null, undefined, {}, { user: null }]) {
    session = value;
    assert.equal((await requireAdminRoute())?.status, 401);
    await assert.rejects(requireAdminAction(), redirectsTo("/login"));
    await assert.rejects(requireAdminPage("zh-Hant"), redirectsTo("/zh-Hant/login"));
    await assert.rejects(requireAdminPage(), redirectsTo("/ja/login"));
  }
});

test("guards let a signed-in user through", async () => {
  session = { user: { id: "1", role: "OWNER" } };
  assert.equal(await requireAdminRoute(), null);
  await requireAdminAction();
  await requireAdminPage("ja");
});
