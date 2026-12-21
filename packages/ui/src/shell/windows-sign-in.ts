/* `windowsSignIn`: the sign-in adapter for the firm's system (docs/design/shell.md, The app shell and sign-in). The
 * browser signs the user in to a token endpoint with their Windows account; the endpoint answers with a JWT holding the
 * user's name and roles; the adapter keeps it in local storage and gives it to every API request, so that the firm's
 * backends share one sign-in. The endpoint's address, the form of its answer and the claims' names are the firm's, so
 * each is an option, with defaults a port changes in `defaultClaims` and the defaults below. */

import type { Fetch } from "#api/token-endpoint.ts";

import type { SignIn, User } from "./sign-in.ts";
import { heldOf, signInAt } from "./windows-token.ts";
import type { Endpoint, Held, WindowsClaims } from "./windows-token.ts";

/** The claims' names a token holds unless `claims` says otherwise: the one place a port changes them. */
const defaultClaims = {
  email: "email",
  id: "sub",
  name: "name",
  roles: "roles",
} as const satisfies Required<WindowsClaims>;

/** Where the token is kept unless `storageKey` says otherwise. */
const defaultStorageKey = "basis-ui-token";

/** How long before a token expires it is renewed, in seconds, unless `renewBefore` says otherwise. */
const defaultRenewBefore = 300;

const millisecondsPerSecond = 1000;

type TokenStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

interface WindowsSignInOptions {
  /** The endpoint that signs the browser in with the user's Windows account and answers with the token. It may be on
   * another origin of the firm's, which then allows this app's origin with credentials. */
  readonly tokenUrl: string;
  /** The method the endpoint is asked with: `GET` by default. */
  readonly method?: "GET" | "POST";
  /** The field of a JSON answer that holds the token, tried before `token` and `access_token`. An answer of text is
   * the token itself. */
  readonly tokenField?: string;
  /** The claims' names in the token, each defaulting to `defaultClaims`'. */
  readonly claims?: WindowsClaims;
  /** The local storage key the token is kept under, so that a reload or another tab of the app signs in at once:
   * `basis-ui-token` by default. Apps on one origin that share it share the token. */
  readonly storageKey?: string;
  /** How many seconds before the token's `exp` it is renewed: 300 by default. A token with no `exp` is kept until an API
   * refuses it. */
  readonly renewBefore?: number;
  /** The `fetch` the endpoint is asked with: the browser's by default, a fake in a test. */
  readonly fetch?: Fetch;
  /** Where the token is kept: the browser's local storage by default, a fake in a test. */
  readonly storage?: TokenStorage;
}

/** Local storage, or a map in its place where the page has none, as a sandboxed frame may not. */
function browserStorage(): TokenStorage {
  try {
    return globalThis.localStorage;
  } catch {
    const items = new Map<string, string>();
    return {
      getItem: (key) => items.get(key) ?? null,
      removeItem: (key) => {
        items.delete(key);
      },
      setItem: (key, value) => {
        items.set(key, value);
      },
    };
  }
}

/** Guards a `TokenStorage` against quota or access errors with an in-memory fallback used only while storage fails. */
function guardedStorage(storage: TokenStorage): TokenStorage {
  let memory: string | null = null;
  let fallback = false;
  return {
    getItem: (key) => {
      if (fallback) {
        return memory;
      }
      try {
        return storage.getItem(key);
      } catch {
        return memory;
      }
    },
    removeItem: (key) => {
      memory = null;
      try {
        storage.removeItem(key);
        fallback = false;
      } catch {
        // Storage unavailable; memory copy is already cleared.
      }
    },
    setItem: (key, value) => {
      try {
        storage.setItem(key, value);
        memory = null;
        fallback = false;
      } catch {
        // QuotaExceededError or read-only storage; keep the token in memory for this tab until storage recovers.
        memory = value;
        fallback = true;
        try {
          storage.removeItem(key);
        } catch {
          // Storage unavailable; fallback holds the fresh token in memory.
        }
      }
    },
  };
}

/** Whether two users carry the same identity and claims. */
function sameUser(left: User | null, right: User | null): boolean {
  if (left === right) {
    return true;
  }
  if (left === null || right === null) {
    return false;
  }
  return (
    left.id === right.id &&
    left.name === right.name &&
    left.email === right.email &&
    left.roles.length === right.roles.length &&
    left.roles.every((role, index) => role === right.roles[index])
  );
}

/** The token the adapter holds, kept in storage: the stored one while it is fresh, otherwise one the endpoint answers,
 * asked once for however many callers wait. When the endpoint fails, the stored one stands until it expires. */
function tokenKeeper(options: WindowsSignInOptions): {
  readonly current: () => Promise<Held>;
  readonly again: () => Promise<Held>;
  readonly drop: (token?: string) => void;
  readonly holds: (token: string) => boolean;
} {
  const claims: Required<WindowsClaims> = { ...defaultClaims, ...options.claims };
  const endpoint: Endpoint = {
    claims,
    fetch: options.fetch,
    method: options.method ?? "GET",
    tokenField: options.tokenField,
    tokenUrl: options.tokenUrl,
  };
  const key = options.storageKey ?? defaultStorageKey;
  const renewBefore = (options.renewBefore ?? defaultRenewBefore) * millisecondsPerSecond;
  const storage = guardedStorage(options.storage ?? browserStorage());
  let asking: Promise<Held> | null = null;
  const again = async (): Promise<Held> => {
    asking ??= signInAt(endpoint)
      .then((held) => {
        storage.setItem(key, held.token);
        return held;
      })
      .finally(() => {
        asking = null;
      });
    return asking;
  };
  const current = async (): Promise<Held> => {
    const token = storage.getItem(key);
    const held = token === null ? undefined : heldOf(token, claims);
    if (token !== null && held === undefined) {
      storage.removeItem(key);
    }
    if (held === undefined) {
      return again();
    }
    const lasts = (margin: number): boolean =>
      held.expires === null || held.expires - margin > Date.now();
    if (lasts(renewBefore)) {
      return held;
    }
    try {
      return await again();
    } catch (error) {
      // The endpoint failed or refused, and the API still accepts the token until it expires.
      if (lasts(0)) {
        return held;
      }
      throw error;
    }
  };
  return {
    again,
    current,
    drop: (token) => {
      if (token === undefined || storage.getItem(key) === token) {
        storage.removeItem(key);
      }
    },
    holds: (token) => storage.getItem(key) === token,
  };
}

/** Tracks the active user across renewals and notifies listeners whenever the signed-in user changes. */
function userTracker(): {
  readonly observe: (next: User | null, notify: boolean) => void;
  readonly subscribe: (listener: (user: User | null) => void) => () => void;
} {
  let recorded: { readonly user: User | null } | null = null;
  const listeners = new Set<(user: User | null) => void>();
  return {
    observe: (next, notify) => {
      const changed = recorded !== null && !sameUser(recorded.user, next);
      recorded = { user: next };
      if (notify && changed) {
        for (const listener of listeners) {
          listener(next);
        }
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The sign-in adapter for Windows authentication: the browser signs the user in to `tokenUrl` with their Windows
 * account (the request goes with `credentials: "include"`, so the browser answers the endpoint's Negotiate or NTLM
 * challenge), and the JWT it answers with is kept in local storage and carried by every API request. Its payload is
 * read, never verified, for the user's id, name, email and roles, and its `exp`.
 *
 * `token()` answers the stored token until `renewBefore` seconds before it expires, then asks the endpoint again, once
 * for however many requests wait. If the endpoint fails or refuses, the stored token is used until it expires, and each
 * request asks again. When an API answers `invalid-token`, the token is dropped and the endpoint asked again without a
 * word to the user, and the request is sent once more. If a renewal answers a different person, the shell updates
 * `useUser()`, drops cached queries, and raises `basis:sessionchange`. Only when the endpoint itself refuses and no
 * token is left to use does the shell say the session has ended. The user menu offers no sign-out, since the adapter
 * would sign the user in again at once.
 *
 * @use For an app's production entry, with the firm's endpoint; `fakeSignIn()` in `vp dev` and a fixture build.
 * @see fakeSignIn, anonymousSignIn, BasisApp, useUser, SessionEndedError
 *
 * @example
 * ```ts
 * import { windowsSignIn } from "@basis/ui";
 *
 * const signIn = windowsSignIn({ tokenUrl: "https://sign-in.example.com/token" });
 * ```
 */
function windowsSignIn(options: WindowsSignInOptions): SignIn {
  const keeper = tokenKeeper(options);
  const tracker = userTracker();
  let signedOut = false;
  const held = async (notify: boolean): Promise<Held | null> => {
    if (signedOut) {
      return null;
    }
    const next = await keeper.current();
    tracker.observe(next.user, notify);
    return next;
  };
  return {
    currentUser: async () => {
      const now = await held(false);
      return now?.user ?? null;
    },
    offersSignOut: false,
    onUserChange: tracker.subscribe,
    renew: async (refused) => {
      if (signedOut) {
        return false;
      }
      // A token another request's refusal renewed already is kept.
      const renewing = keeper.holds(refused);
      keeper.drop(refused);
      const next = await (renewing ? keeper.again() : keeper.current());
      tracker.observe(next.user, true);
      return true;
    },
    signIn: async () => {
      signedOut = false;
      keeper.drop();
      const next = await keeper.again();
      tracker.observe(next.user, false);
    },
    signOut: async () => {
      signedOut = true;
      keeper.drop();
      tracker.observe(null, false);
      await Promise.resolve();
    },
    token: async () => {
      const now = await held(true);
      return now?.token ?? null;
    },
  };
}

export { defaultClaims, windowsSignIn };
export type { WindowsSignInOptions };
export type { WindowsClaims } from "./windows-token.ts";
