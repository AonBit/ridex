// Static check: every server action, private route handler and admin page must start with its auth guard.
// Anything the checker cannot verify is reported as a violation rather than skipped.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";

const ROOT = path.resolve(__dirname, "..");
const GUARD_MODULE = "@/lib/require-admin";
const ACTION_GUARD = "requireAdminAction";
const ROUTE_GUARD = "requireAdminRoute";
const PAGE_GUARD = "requireAdminPage";

const PUBLIC_ACTIONS = ["lib/actions.ts#loginWithCredentials", "lib/actions.ts#signOutFromAdmin"];
const PUBLIC_ROUTE_DIRS = ["app/api/theme", "app/api/media/[...path]", "app/api/auth/[...nextauth]"];
// Only redirects to the login page.
const PUBLIC_ADMIN_PAGES = ["app/admin/login/page.tsx"];
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

type Result = { checked: string[]; violations: string[] };

function parse(file: string, source: string) {
  const kind = /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
}

/** Splits a block into its directive prologue and the statements that follow it. */
function splitPrologue(statements: ts.NodeArray<ts.Statement>) {
  const directives: string[] = [];
  let index = 0;
  for (; index < statements.length; index++) {
    const statement = statements[index];
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
    directives.push(statement.expression.text);
  }
  return { directives, rest: statements.slice(index) };
}

/** Line numbers of every "use server" directive, at file level or inside a function. */
function useServerDirectives(sourceFile: ts.SourceFile) {
  const lines: number[] = [];
  const visit = (node: ts.Node) => {
    const statements = ts.isSourceFile(node)
      ? node.statements
      : ts.isBlock(node) && ts.isFunctionLike(node.parent)
        ? node.statements
        : undefined;
    if (statements && splitPrologue(statements).directives.includes("use server")) {
      lines.push(sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return lines;
}

function importsGuard(sourceFile: ts.SourceFile, guard: string) {
  return sourceFile.statements.some((statement) => {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) return false;
    const bindings = statement.importClause?.namedBindings;
    return (
      statement.moduleSpecifier.text === GUARD_MODULE &&
      !!bindings &&
      ts.isNamedImports(bindings) &&
      bindings.elements.some((element) => element.name.text === guard && !element.propertyName)
    );
  });
}

function isAwaitedCall(expression: ts.Expression | undefined, name: string) {
  return (
    !!expression &&
    ts.isAwaitExpression(expression) &&
    ts.isCallExpression(expression.expression) &&
    ts.isIdentifier(expression.expression.expression) &&
    expression.expression.expression.text === name
  );
}

/** First statement must be `await requireAdminAction()`. */
function hasActionGuard(body: ts.Block) {
  const [first] = splitPrologue(body.statements).rest;
  return !!first && ts.isExpressionStatement(first) && isAwaitedCall(first.expression, ACTION_GUARD);
}

/** Body must start with `const x = await requireAdminRoute(); if (x) return x;`. */
function hasRouteGuard(body: ts.Block) {
  const [first, second] = splitPrologue(body.statements).rest;
  if (!first || !second || !ts.isVariableStatement(first) || !ts.isIfStatement(second)) return false;

  const [declaration] = first.declarationList.declarations;
  if (!ts.isIdentifier(declaration.name) || !isAwaitedCall(declaration.initializer, ROUTE_GUARD)) return false;

  const name = declaration.name.text;
  const isResult = (node: ts.Expression | undefined) => !!node && ts.isIdentifier(node) && node.text === name;
  let then: ts.Statement = second.thenStatement;
  if (ts.isBlock(then) && then.statements.length === 1) then = then.statements[0];

  return isResult(second.expression) && ts.isReturnStatement(then) && isResult(then.expression);
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind) {
  return ts.canHaveModifiers(node) && !!ts.getModifiers(node)?.some((modifier) => modifier.kind === kind);
}

const isTypeOnly = (statement: ts.Statement) =>
  ts.isInterfaceDeclaration(statement) ||
  ts.isTypeAliasDeclaration(statement) ||
  (ts.isExportDeclaration(statement) && statement.isTypeOnly) ||
  hasModifier(statement, ts.SyntaxKind.DeclareKeyword);

function functionName(node: ts.FunctionLikeDeclaration) {
  if (node.name) return node.name.getText();
  if (ts.isVariableDeclaration(node.parent)) return node.parent.name.getText();
  return `<anonymous at line ${node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1}>`;
}

function checkActions(file: string, source: string): Result {
  const sourceFile = parse(file, source);
  const result: Result = { checked: [], violations: [] };
  const actions = new Map<ts.Node, string>();

  if (splitPrologue(sourceFile.statements).directives.includes("use server")) {
    for (const statement of sourceFile.statements) {
      if (isTypeOnly(statement)) continue;
      const exported = hasModifier(statement, ts.SyntaxKind.ExportKeyword);
      if (ts.isFunctionDeclaration(statement)) {
        // Overload signatures have no body and no runtime export of their own.
        if (exported && statement.body) {
          const isDefault = hasModifier(statement, ts.SyntaxKind.DefaultKeyword);
          actions.set(statement, isDefault ? "default" : functionName(statement));
        }
      } else if (exported || ts.isExportDeclaration(statement) || ts.isExportAssignment(statement)) {
        result.violations.push(`${file}: unverifiable export: ${statement.getText().split("\n")[0]}`);
      }
    }
  }

  // Inline actions: functions that carry their own "use server" directive.
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) && "body" in node && node.body && ts.isBlock(node.body as ts.Node)) {
      const body = node.body as ts.Block;
      if (splitPrologue(body.statements).directives.includes("use server") && !actions.has(node)) {
        actions.set(node, functionName(node as ts.FunctionLikeDeclaration));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  for (const [node, name] of actions) {
    const id = `${file}#${name}`;
    result.checked.push(id);
    if (PUBLIC_ACTIONS.includes(id)) continue;
    const body = (node as ts.FunctionDeclaration).body;
    if (!body || !hasActionGuard(body)) {
      result.violations.push(`${id}: first statement must be "await ${ACTION_GUARD}()"`);
    }
  }
  if (result.checked.some((id) => !PUBLIC_ACTIONS.includes(id)) && !importsGuard(sourceFile, ACTION_GUARD)) {
    result.violations.push(`${file}: ${ACTION_GUARD} must be imported from ${GUARD_MODULE}`);
  }
  return result;
}

function checkRoute(file: string, source: string): Result {
  const sourceFile = parse(file, source);
  const result: Result = { checked: [], violations: [] };
  const unverifiable = (statement: ts.Statement) =>
    result.violations.push(`${file}: unverifiable export: ${statement.getText().split("\n")[0]}`);

  for (const statement of sourceFile.statements) {
    if (isTypeOnly(statement)) continue;
    if (ts.isExportDeclaration(statement) || ts.isExportAssignment(statement)) {
      unverifiable(statement);
    } else if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      continue;
    } else if (ts.isVariableStatement(statement)) {
      // Segment config such as `dynamic` is fine; handlers and destructuring are not.
      const safe = statement.declarationList.declarations.every(
        ({ name }) => ts.isIdentifier(name) && !HTTP_METHODS.has(name.text)
      );
      if (!safe) unverifiable(statement);
    } else if (ts.isFunctionDeclaration(statement) && !hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) {
      const name = statement.name?.text ?? "";
      if (!HTTP_METHODS.has(name) || !statement.body) continue;
      const id = `${file}#${name}`;
      result.checked.push(id);
      if (!hasRouteGuard(statement.body)) {
        result.violations.push(`${id}: must start with "${ROUTE_GUARD}()" and return its non-null result`);
      }
    } else {
      unverifiable(statement);
    }
  }
  if (result.checked.length && !importsGuard(sourceFile, ROUTE_GUARD)) {
    result.violations.push(`${file}: ${ROUTE_GUARD} must be imported from ${GUARD_MODULE}`);
  }
  return result;
}

/** A page must guard its default export, or only re-export the default of another admin page. */
function checkPage(file: string, source: string): Result {
  const sourceFile = parse(file, source);
  const result: Result = { checked: [file], violations: [] };
  const violation = (message: string) => result.violations.push(`${file}: ${message}`);
  let pages = 0;

  for (const statement of sourceFile.statements) {
    if (isTypeOnly(statement)) continue;
    if (ts.isExportDeclaration(statement)) {
      const target = statement.moduleSpecifier;
      const clause = statement.exportClause;
      const onlyDefault =
        !!clause && ts.isNamedExports(clause) && clause.elements.length === 1 && clause.elements[0].getText() === "default";
      if (onlyDefault && target && ts.isStringLiteral(target) && /^@\/app\/admin\/(.+\/)?page$/.test(target.text)) pages++;
      else violation(`unverifiable export: ${statement.getText()}`);
    } else if (ts.isFunctionDeclaration(statement) && hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) {
      pages++;
      const [first] = statement.body?.statements ?? [];
      const guarded = !!first && ts.isExpressionStatement(first) && isAwaitedCall(first.expression, PAGE_GUARD);
      if (!guarded) violation(`first statement must be "await ${PAGE_GUARD}(...)"`);
      else if (!importsGuard(sourceFile, PAGE_GUARD)) violation(`${PAGE_GUARD} must be imported from ${GUARD_MODULE}`);
    } else if (ts.isExportAssignment(statement) || hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      // Includes generateMetadata, which could read data without a guard.
      violation(`unverifiable export: ${statement.getText().split("\n")[0]}`);
    }
  }
  if (pages !== 1) violation("no verifiable default export");
  return result;
}

/** Repository-relative POSIX paths of all source files below `dir`. */
function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(relative);
    return /\.[cm]?[jt]sx?$/.test(entry.name) ? [relative] : [];
  });
}

const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

test("every exported server action is guarded", () => {
  const results = ["app", "lib", "components"]
    .flatMap(sourceFiles)
    .map((file) => ({ file, source: read(file) }))
    .filter(({ file, source }) => useServerDirectives(parse(file, source)).length > 0)
    .map(({ file, source }) => checkActions(file, source));
  const checked = results.flatMap((result) => result.checked);

  assert.ok(checked.length > PUBLIC_ACTIONS.length, "no guarded server actions were found");
  for (const id of PUBLIC_ACTIONS) assert.ok(checked.includes(id), `stale allowlist entry: ${id}`);
  assert.deepEqual(results.flatMap((result) => result.violations), []);
});

test("every private route handler is guarded", () => {
  const routes = sourceFiles("app").filter((file) => /\/route\.[jt]sx?$/.test(file));
  for (const dir of PUBLIC_ROUTE_DIRS) {
    assert.ok(routes.some((file) => path.posix.dirname(file) === dir), `stale allowlist entry: ${dir}`);
  }

  const results = routes
    .filter((file) => !PUBLIC_ROUTE_DIRS.includes(path.posix.dirname(file)))
    .map((file) => checkRoute(file, read(file)));

  assert.ok(results.flatMap((result) => result.checked).length > 0, "no private route handlers were found");
  assert.deepEqual(results.flatMap((result) => result.violations), []);
});

test("every admin page is guarded", () => {
  const pages = sourceFiles("app").filter((file) => /^app\/(\[locale\]\/)?admin\/(.+\/)?page\.[jt]sx?$/.test(file));
  for (const file of PUBLIC_ADMIN_PAGES) assert.ok(pages.includes(file), `stale allowlist entry: ${file}`);

  for (const root of ["app/admin/", "app/[locale]/admin/"]) {
    assert.ok(pages.some((file) => file.startsWith(root) && !PUBLIC_ADMIN_PAGES.includes(file)), `no pages in ${root}`);
  }
  const results = pages.filter((file) => !PUBLIC_ADMIN_PAGES.includes(file)).map((file) => checkPage(file, read(file)));
  assert.deepEqual(results.flatMap((result) => result.violations), []);
});

test("require-admin.ts is not a server action module", () => {
  const file = "lib/require-admin.ts";
  assert.deepEqual(useServerDirectives(parse(file, read(file))), []);
});

// Negative cases, so that the checker itself cannot silently stop detecting problems.
test("checker rejects unguarded or unverifiable actions", () => {
  const header = `"use server";\nimport { requireAdminAction } from "@/lib/require-admin";\n`;
  const samples = {
    missingGuard: `${header}export async function a() { await save(); }`,
    guardNotFirst: `${header}export async function a() { await save(); await requireAdminAction(); }`,
    notAwaited: `${header}export async function a() { requireAdminAction(); }`,
    insideTry: `${header}export async function a() { try { await requireAdminAction(); } catch {} }`,
    arrow: `${header}export const a = async () => { await requireAdminAction(); };`,
    namedReExport: `${header}async function a() {}\nexport { a };`,
    starReExport: `${header}export * from "./other";`,
    defaultExpression: `${header}export default save;`,
    localGuard: `"use server";\nasync function requireAdminAction() {}\nexport async function a() { await requireAdminAction(); }`,
    inline: `export default function Page() { async function a() { "use server"; await save(); } return a; }`,
    inlineArrow: `export const form = { action: async () => { "use server"; await save(); } };`,
    allowlistedNameElsewhere: `${header}export async function signOutFromAdmin() {}`
  };
  for (const [label, source] of Object.entries(samples)) {
    assert.notDeepEqual(checkActions("lib/sample.ts", source).violations, [], label);
  }
  const good = `${header}export type T = string;\nexport async function a() { await requireAdminAction(); }`;
  assert.deepEqual(checkActions("lib/sample.ts", good), { checked: ["lib/sample.ts#a"], violations: [] });
});

test("checker rejects unguarded or unverifiable route handlers", () => {
  const header = `import { requireAdminRoute } from "@/lib/require-admin";\n`;
  const guard = `const denied = await requireAdminRoute(); if (denied) return denied;`;
  const samples = {
    missingGuard: `${header}export async function POST() { return save(); }`,
    resultIgnored: `${header}export async function POST() { await requireAdminRoute(); return save(); }`,
    noReturn: `${header}export async function POST() { const denied = await requireAdminRoute(); if (denied) log(); }`,
    guardNotFirst: `${header}export async function POST() { await save(); ${guard} }`,
    arrow: `${header}export const POST = async () => { ${guard} };`,
    destructured: `export const { GET, POST } = handlers;`,
    reExport: `export { POST } from "./other";`,
    localGuard: `export async function POST() { ${guard} }`
  };
  for (const [label, source] of Object.entries(samples)) {
    assert.notDeepEqual(checkRoute("app/api/sample/route.ts", source).violations, [], label);
  }
  const good = `${header}export const dynamic = "force-dynamic";\nexport async function POST() { ${guard} }`;
  assert.deepEqual(checkRoute("app/api/sample/route.ts", good).violations, []);
});

test("checker rejects unguarded or unverifiable admin pages", () => {
  const header = `import { requireAdminPage } from "@/lib/require-admin";\n`;
  const samples = {
    missingGuard: `${header}export default async function Page() { return load(); }`,
    guardNotFirst: `${header}export default async function Page() { const d = await load(); await requireAdminPage(); return d; }`,
    notAwaited: `${header}export default async function Page() { requireAdminPage(); return load(); }`,
    defaultExpression: `${header}const Page = async () => load();\nexport default Page;`,
    foreignReExport: `export { default } from "@/components/page";`,
    metadata: `${header}export async function generateMetadata() { return load(); }\nexport default async function Page() { await requireAdminPage(); }`,
    localGuard: `async function requireAdminPage() {}\nexport default async function Page() { await requireAdminPage(); }`,
    empty: ""
  };
  for (const [label, source] of Object.entries(samples)) {
    assert.notDeepEqual(checkPage("app/admin/sample/page.tsx", source).violations, [], label);
  }
  for (const good of [
    `${header}export default async function Page() { await requireAdminPage("ja"); return load(); }`,
    `export { default } from "@/app/admin/cars/[id]/page";`
  ]) {
    assert.deepEqual(checkPage("app/admin/sample/page.tsx", good).violations, []);
  }
});
