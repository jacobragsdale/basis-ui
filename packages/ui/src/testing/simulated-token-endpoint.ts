/* A simulated Windows sign-in token endpoint over `SyntheticDirectory`, for tests only. No Kerberos or Negotiate
 * authentication runs: it answers `windowsSignIn({ fetch })` as the firm's endpoint would after Negotiate, based on
 * whichever account is currently set as being at the keyboard. */

import type { Fetch } from "#api/token-endpoint.ts";
import { defaultClaims } from "#shell/windows-sign-in.ts";
import type { WindowsClaims } from "#shell/windows-token.ts";

import type { DirectoryPerson, SyntheticDirectory } from "./synthetic-directory.ts";

/** One recorded call to the simulated token endpoint. */
interface SimulatedTokenCall {
  /** The request URL passed to `fetch`. */
  readonly url: string;
  /** The HTTP method passed to `fetch`. */
  readonly method: string;
  /** The keyboard account active when the call arrived, or `null`. */
  readonly account: string | null;
  /** The HTTP status returned (`200`, `401`, or `403`). */
  readonly status: number;
  /** The issued token's byte length, or `0` when refused. */
  readonly tokenBytes: number;
}

/** Options for `simulatedTokenEndpoint`. */
interface SimulatedTokenEndpointOptions {
  /** Initial account at the keyboard (`CONTOSO\first.last`), or `null` for nobody. */
  readonly account?: string | null;
  /** Initial token lifetime in seconds (`3600` by default), or `null` to omit `exp`. */
  readonly ttlSeconds?: number | null;
  /** Response format: `"text"` (default) returns the JWT as `text/plain`; `"json"` wraps it under `tokenField`. */
  readonly format?: "text" | "json";
  /** JSON property holding the token when `format` is `"json"` (`"token"` by default). */
  readonly tokenField?: string;
  /** Claim names in issued JWTs, defaulting to `sub`, `name`, `email`, and `roles`. */
  readonly claims?: WindowsClaims;
  /** Optional server-side role mapper: replaces raw directory groups in the roles claim with app roles. */
  readonly mapRoles?: (groups: readonly string[], person: DirectoryPerson) => readonly string[];
  /** Clock in milliseconds (`Date.now` by default). */
  readonly now?: () => number;
}

/** Handle to a simulated Windows token endpoint for `windowsSignIn({ fetch })`. */
interface SimulatedTokenEndpoint {
  /** Pass to `windowsSignIn({ fetch: endpoint.fetch, tokenUrl })`. */
  readonly fetch: Fetch;
  /** Changes who is at the keyboard for subsequent requests (`null` for nobody). */
  readonly setAccount: (account: string | null) => void;
  /** Changes the token TTL in seconds for subsequent requests (`null` omits `exp`). */
  readonly setTtl: (ttlSeconds: number | null) => void;
  /** Every call received by the endpoint, in order. */
  readonly calls: readonly SimulatedTokenCall[];
  /** Every JWT issued by the endpoint, in order. */
  readonly issued: readonly string[];
}

const defaultTtlSeconds = 3600;
const millisecondsPerSecond = 1000;
const chunkSize = 8192;
const statusOk = 200;
const statusUnauthorized = 401;
const statusForbidden = 403;

function bytesToBinary(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    let chunk = "";
    const end = Math.min(offset + chunkSize, bytes.length);
    for (let index = offset; index < end; index += 1) {
      chunk += String.fromCodePoint(bytes[index] ?? 0);
    }
    parts.push(chunk);
  }
  return parts.join("");
}

/** UTF-8 safe, chunked base64url encoding that never spreads large byte arrays onto the call stack. */
function encodeBase64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return btoa(bytesToBinary(bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

interface TokenBuildInput {
  readonly person: DirectoryPerson;
  readonly claims: Required<WindowsClaims>;
  readonly roles: readonly string[];
  readonly jti: number;
  readonly nowMs: number;
  readonly ttlSeconds: number | null;
}

function buildJwt({ person, claims, roles, jti, nowMs, ttlSeconds }: TokenBuildInput): string {
  const iat = Math.floor(nowMs / millisecondsPerSecond);
  const payload: Readonly<Record<string, unknown>> = {
    [claims.id]: person.account,
    [claims.roles]: roles,
    iat,
    jti: `sim-${String(jti)}`,
    ...(person.displayName === undefined ? {} : { [claims.name]: person.displayName }),
    ...(person.email === undefined ? {} : { [claims.email]: person.email }),
    ...(ttlSeconds === null ? {} : { exp: iat + ttlSeconds }),
  };
  const header = encodeBase64Url({ alg: "none", typ: "JWT" });
  return `${header}.${encodeBase64Url(payload)}.simulated`;
}

function resolveUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

interface EndpointConfig {
  readonly claims: Required<WindowsClaims>;
  readonly clock: () => number;
  readonly directory: SyntheticDirectory;
  readonly format: "text" | "json";
  readonly mapRoles: SimulatedTokenEndpointOptions["mapRoles"];
  readonly tokenField: string;
}

interface EndpointState {
  account: string | null;
  ttl: number | null;
  readonly calls: SimulatedTokenCall[];
  readonly issued: string[];
}

interface AnswerInput {
  readonly config: EndpointConfig;
  readonly method: string;
  readonly state: EndpointState;
  readonly url: string;
}

function recordRefusal(input: AnswerInput, status: number): Response {
  const { method, state, url } = input;
  state.calls.push({ account: state.account, method, status, tokenBytes: 0, url });
  if (status === statusUnauthorized) {
    return new Response("Unauthorized", {
      headers: { "WWW-Authenticate": "Negotiate" },
      status: statusUnauthorized,
    });
  }
  return new Response("Account is disabled", { status: statusForbidden });
}

function issueToken(input: AnswerInput, person: DirectoryPerson): Response {
  const { config, method, state, url } = input;
  const roles =
    config.mapRoles === undefined ? person.groups : config.mapRoles(person.groups, person);
  const token = buildJwt({
    claims: config.claims,
    jti: state.issued.length + 1,
    nowMs: config.clock(),
    person,
    roles,
    ttlSeconds: state.ttl,
  });
  state.issued.push(token);
  state.calls.push({
    account: state.account,
    method,
    status: statusOk,
    tokenBytes: token.length,
    url,
  });
  return config.format === "json"
    ? Response.json({ [config.tokenField]: token })
    : new Response(token, { headers: { "content-type": "text/plain" } });
}

function answerToken(input: AnswerInput): Response {
  const { config, state } = input;
  const person = state.account === null ? undefined : config.directory.findByAccount(state.account);
  if (person === undefined) {
    return recordRefusal(input, statusUnauthorized);
  }
  return person.enabled ? issueToken(input, person) : recordRefusal(input, statusForbidden);
}

/**
 * A simulated Windows sign-in token endpoint over a `SyntheticDirectory`, for tests only. No Kerberos runs: pass
 * `endpoint.fetch` to `windowsSignIn({ fetch: endpoint.fetch, tokenUrl })`, change the active keyboard user with
 * `setAccount`, and adjust expiry with `setTtl`.
 *
 * Answers `200` with a simulated JWT for a known enabled account, `401` with `WWW-Authenticate: Negotiate` for nobody
 * or an unknown account, and `403` for a disabled account.
 *
 * @use In unit or browser tests of `windowsSignIn` against synthetic directory identities.
 * @see syntheticDirectory, windowsSignIn
 */
function simulatedTokenEndpoint(
  directory: SyntheticDirectory,
  options: SimulatedTokenEndpointOptions = {},
): SimulatedTokenEndpoint {
  const config: EndpointConfig = {
    claims: { ...defaultClaims, ...options.claims },
    clock: options.now ?? Date.now,
    directory,
    format: options.format ?? "text",
    mapRoles: options.mapRoles,
    tokenField: options.tokenField ?? "token",
  };
  const state: EndpointState = {
    account: options.account ?? null,
    calls: [],
    issued: [],
    ttl: options.ttlSeconds === undefined ? defaultTtlSeconds : options.ttlSeconds,
  };
  return {
    calls: state.calls,
    fetch: async (input, init) =>
      Promise.resolve(
        answerToken({ config, method: init?.method ?? "GET", state, url: resolveUrl(input) }),
      ),
    issued: state.issued,
    setAccount: (account: string | null) => {
      state.account = account;
    },
    setTtl: (ttlSeconds: number | null) => {
      state.ttl = ttlSeconds;
    },
  };
}

export { simulatedTokenEndpoint };
export type { SimulatedTokenCall, SimulatedTokenEndpoint, SimulatedTokenEndpointOptions };
