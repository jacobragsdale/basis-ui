/* The server `vp run budget` weighs the build on: the app's `dist/` on a free port, as a static server serves it, and
 * `/api` answered from the app's `fixtures/` as fixture mode answers them, so a page loads what it loads once its data
 * arrives, as a signed-in user's does. A request no fixture answers gets fixture mode's problem, a 501; orval's
 * generated handlers, which are the app's TypeScript, take no part, and nor do the records in `.fixtures/`, which hold
 * client data and differ from one desktop to the next. */

import { once } from "node:events";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { buffer } from "node:stream/consumers";

import { getResponse } from "msw";
import type { RequestHandler } from "msw";

import { fixtureHandlers } from "#fixtures/handlers.ts";
import type { Telemetry } from "#shell/telemetry.ts";

import { readFixtures } from "./fixture-files.ts";
import { TaskError } from "./task-error.ts";

const contentTypes: Readonly<Record<string, string>> = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

const ok = 200;
const notFound = 404;

/** Whether `pathname` is under `/api`, which the app's own server never serves from `dist/`. */
function isApi(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

/** The file under `dist` that `url` names, `index.html` for a route the app's router serves, or `undefined`. */
function fileFor(dist: string, url: string): string | undefined {
  const pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  if (isApi(pathname)) {
    return undefined;
  }
  const file = path.join(dist, pathname);
  if (!file.startsWith(dist)) {
    return undefined;
  }
  if (existsSync(file) && statSync(file).isFile()) {
    return file;
  }
  return path.extname(pathname) === "" ? path.join(dist, "index.html") : undefined;
}

/** The port a server listening on TCP was given. */
function portOf(address: AddressInfo | string | null): number {
  if (address === null || typeof address === "string") {
    throw new TaskError(
      "ERROR the budget's server got no port to serve dist/ on: run vp run budget again, and report the message if it repeats.",
    );
  }
  return address.port;
}

/** Telemetry that says nothing: the server's answers are no one's to read. */
const silent: Telemetry = {
  error: () => {
    // Nothing reads it.
  },
  event: () => {
    // Nothing reads it.
  },
  timing: () => {
    // Nothing reads it.
  },
};

/** Fixture mode's handler over the app's `fixtures/`, each `body_file` read from the app's root. */
function apiHandlers(root: string): RequestHandler[] {
  return fixtureHandlers({
    bodyFiles: async (file) => {
      const bytes = readFileSync(path.join(root, file));
      return Promise.resolve(new Response(bytes));
    },
    fixtures: readFixtures(root, { records: false }).fixtures,
    generated: [],
    records: [],
    telemetry: silent,
  });
}

/** A request the server was sent, as the Fetch API's `Request` MSW's handlers read. */
async function fetchRequestOf(request: IncomingMessage, origin: string): Promise<Request> {
  const method = request.method ?? "GET";
  const body = method === "GET" || method === "HEAD" ? null : await buffer(request);
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (typeof value === "string") {
      headers.set(name, value);
    }
  }
  return new Request(new URL(request.url ?? "/", origin), { body, headers, method });
}

/** Answers a request to `/api` as fixture mode would. */
async function answerApi(
  handlers: readonly RequestHandler[],
  origin: string,
  { request, response }: { readonly request: IncomingMessage; readonly response: ServerResponse },
): Promise<void> {
  const answer = await getResponse([...handlers], await fetchRequestOf(request, origin));
  if (answer === undefined) {
    response.writeHead(notFound).end();
    return;
  }
  response.writeHead(answer.status, Object.fromEntries(answer.headers));
  response.end(Buffer.from(await answer.arrayBuffer()));
}

/** Serves `dist` of the app at `root` on a free port, with `/api` answered from its fixtures. */
async function serveBuild(
  root: string,
  dist: string,
): Promise<{ readonly server: Server; readonly origin: string }> {
  const handlers = apiHandlers(root);
  const place = { origin: "" };
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (isApi(pathname)) {
      answerApi(handlers, place.origin, { request, response }).catch(() => {
        response.writeHead(notFound).end();
      });
      return;
    }
    const file = fileFor(dist, request.url ?? "/");
    if (file === undefined) {
      response.writeHead(notFound).end();
      return;
    }
    const type = contentTypes[path.extname(file)] ?? "application/octet-stream";
    response.writeHead(ok, { "content-type": type }).end(readFileSync(file));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = portOf(server.address());
  place.origin = `http://127.0.0.1:${String(port)}`;
  return { origin: place.origin, server };
}

export { fileFor, serveBuild };
