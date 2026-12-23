/* Focused fixture identities and simulated Windows token endpoint for `windowsSignIn` and `BasisApp` tests.
 * No Kerberos or Negotiate runs: `simulatedTokenEndpoint` answers `windowsSignIn({ fetch })` for whichever account is
 * currently active, returning 200 with a simulated JWT for enabled accounts, 403 for disabled, and 401 for unknown. */

import type { Fetch } from "#api/token-endpoint.ts";
import { defaultClaims } from "#shell/windows-sign-in.ts";
import type { WindowsClaims } from "#shell/windows-token.ts";

interface TestIdentity {
  readonly account: string;
  readonly displayName?: string | undefined;
  readonly email?: string | undefined;
  readonly enabled: boolean;
  readonly groups: readonly string[];
}

const heavyGroups = Array.from(
  { length: 300 },
  (_entry, index) => `CN=FI-Desk-Portfolio-Analytics-Group-${String(index).padStart(3, "0")}`,
);

const testIdentities = {
  casePair: [
    {
      account: String.raw`CONTOSO\alex.park`,
      displayName: "Alex Park",
      email: "alex.park@contoso.test",
      enabled: true,
      groups: ["rates-trader"],
    },
    {
      account: String.raw`CONTOSO\Alex.Park`,
      displayName: "Alexander Park",
      email: "alexander.park@contoso.test",
      enabled: true,
      groups: ["credit-trader"],
    },
  ] as readonly [TestIdentity, TestIdentity],
  disabled: {
    account: String.raw`CONTOSO\disabled.user`,
    displayName: "Disabled User",
    email: "disabled.user@contoso.test",
    enabled: false,
    groups: ["viewer"],
  },
  fewGroups: {
    account: String.raw`CONTOSO\owen.brennan`,
    displayName: "Owen Brennan",
    email: "owen.brennan@contoso.test",
    enabled: true,
    groups: ["rates-trader", "viewer"],
  },
  heavyGroups: {
    account: String.raw`CONTOSO\heavy.groups`,
    displayName: "Heavy Groups",
    email: "heavy.groups@contoso.test",
    enabled: true,
    groups: heavyGroups,
  },
  noDisplayName: {
    account: String.raw`CONTOSO\svc.nodisplay`,
    enabled: true,
    groups: ["viewer"],
  },
  noEmail: {
    account: String.raw`CONTOSO\mira.kestrel`,
    displayName: "Mira Kestrel",
    enabled: true,
    groups: ["desk-head"],
  },
  nonAscii: {
    account: String.raw`CONTOSO\asa.lindstrom`,
    displayName: "Åsa Lindström-Łukasz",
    email: "asa.lindstrom@contoso.test",
    enabled: true,
    groups: ["rates-trader"],
  },
  unknownAccount: String.raw`CONTOSO\nobody.here`,
  veryLong: {
    account: String.raw`CONTOSO\barbara.longname`,
    displayName: "Dr. Barbara-Elizabeth Montgomery-Smythe-Worthington III (Fixed Income Desk)",
    enabled: true,
    groups: [],
  },
} as const;

const allTestIdentities: readonly TestIdentity[] = [
  testIdentities.fewGroups,
  testIdentities.disabled,
  testIdentities.nonAscii,
  testIdentities.noEmail,
  testIdentities.noDisplayName,
  testIdentities.heavyGroups,
  testIdentities.veryLong,
  ...testIdentities.casePair,
];

interface SimulatedTokenCall {
  readonly account: string | null;
  readonly method: string;
  readonly status: number;
  readonly tokenBytes: number;
  readonly url: string;
}

interface SimulatedTokenEndpointOptions {
  readonly account?: string | null;
  readonly claims?: WindowsClaims;
  readonly now?: () => number;
  readonly ttlSeconds?: number | null;
}

interface SimulatedTokenEndpoint {
  readonly calls: readonly SimulatedTokenCall[];
  readonly fetch: Fetch;
  readonly setAccount: (account: string | null) => void;
}

const defaultTtlSeconds = 3600;
const chunkSize = 8192;

function encodeBase64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    let chunk = "";
    const end = Math.min(offset + chunkSize, bytes.length);
    for (let index = offset; index < end; index += 1) {
      chunk += String.fromCodePoint(bytes[index] ?? 0);
    }
    parts.push(chunk);
  }
  return btoa(parts.join("")).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function resolveUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

function simulatedTokenEndpoint(
  options: SimulatedTokenEndpointOptions = {},
): SimulatedTokenEndpoint {
  const claims = { ...defaultClaims, ...options.claims };
  const clock = options.now ?? Date.now;
  const ttl = options.ttlSeconds === undefined ? defaultTtlSeconds : options.ttlSeconds;
  const byAccount = new Map(allTestIdentities.map((person) => [person.account, person]));
  let activeAccount = options.account ?? null;
  let issued = 0;
  const calls: SimulatedTokenCall[] = [];

  return {
    calls,
    fetch: async (input, init) => {
      const method = init?.method ?? "GET";
      const url = resolveUrl(input);
      const person = activeAccount === null ? undefined : byAccount.get(activeAccount);
      if (person === undefined) {
        calls.push({ account: activeAccount, method, status: 401, tokenBytes: 0, url });
        return Promise.resolve(
          new Response("Unauthorized", {
            headers: { "WWW-Authenticate": "Negotiate" },
            status: 401,
          }),
        );
      }
      if (!person.enabled) {
        calls.push({ account: activeAccount, method, status: 403, tokenBytes: 0, url });
        return Promise.resolve(new Response("Account is disabled", { status: 403 }));
      }
      issued += 1;
      const iat = Math.floor(clock() / 1000);
      const payload: Readonly<Record<string, unknown>> = {
        [claims.id]: person.account,
        [claims.roles]: person.groups,
        iat,
        jti: `sim-${String(issued)}`,
        ...(person.displayName === undefined ? {} : { [claims.name]: person.displayName }),
        ...(person.email === undefined ? {} : { [claims.email]: person.email }),
        ...(ttl === null ? {} : { exp: iat + ttl }),
      };
      const token = `${encodeBase64Url({ alg: "none", typ: "JWT" })}.${encodeBase64Url(payload)}.simulated`;
      calls.push({ account: activeAccount, method, status: 200, tokenBytes: token.length, url });
      return Promise.resolve(new Response(token, { headers: { "content-type": "text/plain" } }));
    },
    setAccount: (account: string | null) => {
      activeAccount = account;
    },
  };
}

export { allTestIdentities, simulatedTokenEndpoint, testIdentities };
export type { SimulatedTokenEndpoint, TestIdentity };
