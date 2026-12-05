/* The app scaffold-desk.test.ts runs `vp run new` in: the template without its sample, on the desk's document
 * (scaffold-desk-api.ts), a nested layout and a fixture written by hand, with packages/example's node_modules, and the
 * framework tasks' script run in it as the preset runs it. */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { text as textOf } from "node:stream/consumers";
import { fileURLToPath } from "node:url";

import { example } from "./fixture-app.ts";
import { deskDocument, deskMocksTest } from "./scaffold-desk-api.ts";

const script = fileURLToPath(new URL("../src/preset/tasks.ts", import.meta.url));
const clientScript = fileURLToPath(new URL("../src/preset/client.ts", import.meta.url));
const template = fileURLToPath(new URL("../../create/templates/app/", import.meta.url));

/** The environment without git's variables, which a commit hook sets, or Vitest's, which would reach the app's own. */
const environment = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith("GIT_") && !name.startsWith("VITEST") && name !== "NODE_ENV",
    ),
  ),
  BASIS_TEST_DOM: "node",
};

interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** The framework tasks' script, or the one given, on `args` in `root`, without blocking the other test files. */
async function runIn(root: string, ...args: string[]): Promise<Run> {
  const [first = "", ...rest] = args;
  const command = first === clientScript ? [first, ...rest] : [script, ...args];
  const child = spawn(process.execPath, command, { cwd: root, env: environment });
  const [stdout, stderr, closed] = await Promise.all([
    textOf(child.stdout),
    textOf(child.stderr),
    once(child, "close"),
  ]);
  const status: unknown = closed[0];
  return { status: typeof status === "number" ? status : null, stderr, stdout };
}

/* The app's routes: a home page, a pathless layout holding the admin pages, and an audit page, the root's last child
 * followed by a comment, as a person writes them. */
const routes = `/* The desk's routes, in AppShell. */

import { AppShell } from "@basis/ui";
import { createRootRoute, createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { createElement } from "react";

/** Every page in the shell. */
function Shell(): ReturnType<typeof AppShell> {
  return createElement(AppShell, { appName: "Desk" });
}

const rootRoute = createRootRoute({ component: Shell });

const homeRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/home.tsx"), "HomePage"),
  getParentRoute: () => rootRoute,
  path: "/",
  staticData: { title: "Home" },
});

const adminRoute = createRoute({ getParentRoute: () => rootRoute, id: "admin" });

const usersRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/users.tsx"), "UsersPage"),
  getParentRoute: () => adminRoute,
  path: "/users",
  staticData: { title: "Users" },
});

const auditRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/audit.tsx"), "AuditPage"),
  getParentRoute: () => rootRoute,
  path: "/audit",
  staticData: { title: "Audit" },
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  adminRoute.addChildren([usersRoute]),
  auditRoute,
  // The audit log is the last of the root's own pages.
]);

export { routeTree };
`;

/** A page with a title and a line, as the app's own pages beside the scaffolded ones. */
function plainPage(component: string, title: string): string {
  return `import { Page, TypographyP } from "@basis/ui";
import type { ReactElement } from "react";

function ${component}(): ReactElement {
  return (
    <Page title="${title}">
      <TypographyP>The desk pages for ${title.toLowerCase()}.</TypographyP>
    </Page>
  );
}

export { ${component} };
`;
}

const handNote = {
  format: "basis-ui-fixture/1",
  operation_id: "latest_desk_note",
  recorded_at: "2026-11-13T09:00:00Z",
  request: { method: "GET", path: "/desk-notes/latest" },
  response: {
    body: { code: "FXD", text: "Rates desk closes early." },
    media_type: "application/json",
    status: 200,
  },
};

/* The desk's orders, written by hand: both rows of the same book, so a table's test finds the first by its side, which
 * no other row shows. */
const handOrders = {
  format: "basis-ui-fixture/1",
  operation_id: "list_orders",
  recorded_at: "2026-11-13T09:00:00Z",
  request: { method: "GET", path: "/books/BUY/orders" },
  response: {
    body: [
      { book: "RATES", quantity: 5_000_000, side: "BUY" },
      { book: "RATES", quantity: 2_000_000, side: "SELL" },
    ],
    media_type: "application/json",
    status: 200,
  },
};

/* The desk's refusal of a ticket over its limit, the only fixture of booking a trade, which names no body to match:
 * vp run new form writes the success beside it and gives it its body to match. */
const handRefusal = {
  format: "basis-ui-fixture/1",
  operation_id: "book_trade",
  recorded_at: "2026-11-13T09:00:00Z",
  request: {
    body: {
      books: ["RATES"],
      confirm: true,
      cusip: "91282CJL6",
      cutoff: "16:00:00",
      limit_price: null,
      price: 99.515625,
      quantity: 9_000_000,
      settle: "2026-11-16",
      side: "BUY",
      yield: 0.0425,
    },
    method: "POST",
    path: "/desks/12/trades",
  },
  response: {
    body: {
      detail: "One field breaks the desk's checks.",
      errors: [
        { detail: "9,000,000 is over the desk's limit of 5,000,000.", pointer: "#/quantity" },
      ],
      status: 422,
      title: "The trade breaks the desk's checks",
      type: "invalid-request",
    },
    media_type: "application/problem+json",
    status: 422,
  },
};

const leftOut = new Set(["src/sample", "src/pages/home.test.ts", "fixtures", "openapi.json"]);

/** The app's package.json without TanStack Form, as an app made before the template had it, which its node_modules,
 * the example's, still holds. Its line is removed, so the file stays as vp fmt writes it. */
function withoutForm(root: string): void {
  const file = path.join(root, "package.json");
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace(/\n\s*"@tanstack\/react-form": "[^"]*",/u, ""),
  );
}

/** The desk's app: the template without its sample, on the desk's document and routes, with the example's
 * node_modules. */
function makeDeskApp(): string {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-scaffold-desk-"));
  cpSync(template, root, {
    filter: (source) => {
      const relative = path.relative(template, source).split(path.sep).join("/");
      return ![...leftOut].some((out) => relative === out || relative.startsWith(`${out}/`));
    },
    recursive: true,
  });
  cpSync(path.join(template, "_gitignore"), path.join(root, ".gitignore"));
  symlinkSync(path.join(example, "node_modules"), path.join(root, "node_modules"), "junction");
  const files = {
    // The desk's note, which no example can be made for, answered by a fixture written by hand.
    "fixtures/desk-note.json": `${JSON.stringify(handNote, undefined, 2)}\n`,
    "fixtures/orders-buy.json": `${JSON.stringify(handOrders, undefined, 2)}\n`,
    "fixtures/refused-trade.json": `${JSON.stringify(handRefusal, undefined, 2)}\n`,
    "openapi.json": `${JSON.stringify(deskDocument, undefined, 2)}\n`,
    "src/api/mocks.test.ts": deskMocksTest,
    "src/pages/audit.tsx": plainPage("AuditPage", "Audit"),
    "src/pages/home.tsx": plainPage("HomePage", "Home"),
    "src/pages/users.tsx": plainPage("UsersPage", "Users"),
    "src/routes.ts": routes,
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  withoutForm(root);
  return root;
}

export { clientScript, makeDeskApp, runIn, template };
export type { Run };
