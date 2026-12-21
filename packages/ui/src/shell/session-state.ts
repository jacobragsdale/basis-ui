/* The sign-in state BasisApp keeps: whether the adapter has said who is signed in, the session it gives the components
 * inside it, and the answers to the sign-in problems the API names. */

import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { setTokenSource } from "#api/fetch.ts";

import type { Session } from "./session.ts";
import { answerSignInProblems } from "./sign-in-problems.ts";
import type { SignIn, User } from "./sign-in.ts";
import type { Telemetry } from "./telemetry.ts";

/** Where signing in stands: under way, failed, or settled on a user or the anonymous one. */
type SignInState =
  | { readonly status: "pending" }
  | { readonly status: "failed"; readonly error: unknown }
  | { readonly status: "ready"; readonly user: User | null };

/** The event raised on `window` when the signed-in user becomes another user or nobody, its detail the user's id, or
 * `null` for nobody, beside `basis:themechange`. Whatever holds one user's data outside the query cache, such as
 * `@basis/ui/analytics`'s datasets, drops it. It is not raised for the first user, who is signed in before anything has
 * loaded. */
const sessionChangeEvent = "basis:sessionchange";

/** Common ingress and proxy request header limit (8 kB), above which an `Authorization` header risks HTTP 431/400. */
const largeHeaderLimitBytes = 8192;
const authorizationHeaderPrefixBytes = "Authorization: Bearer ".length;
const largeTokenRecommendation =
  "Map directory groups to application roles on the token endpoint instead of sending every directory group in the JWT.";

/** `sessionChangeEvent`'s detail. */
interface SessionChangeDetail {
  readonly userId: string | null;
}

/** Raises `sessionChangeEvent` each time a settled sign-in names another user than the one before, from the one place
 * the shell records who is signed in. */
function useSessionChanges(state: SignInState): void {
  const recorded = useRef<{ readonly id: string | null } | null>(null);
  useEffect(() => {
    if (state.status !== "ready") {
      return;
    }
    const id = state.user?.id ?? null;
    if (recorded.current !== null && recorded.current.id !== id) {
      const detail: SessionChangeDetail = { userId: id };
      globalThis.dispatchEvent(new CustomEvent(sessionChangeEvent, { detail }));
    }
    recorded.current = { id };
  }, [state]);
}

/** Wires `signIn`'s token and renewal callbacks into `apiFetch`, reporting once to telemetry if a token pushes the
 * `Authorization` header past the common 8 kB proxy limit. */
function installTokenSource(signIn: SignIn, telemetry: Telemetry): () => void {
  let warnedLargeToken = false;
  return setTokenSource(
    async () => {
      const token = await signIn.token();
      if (token !== null && !warnedLargeToken) {
        const authorizationBytes = authorizationHeaderPrefixBytes + token.length;
        if (authorizationBytes > largeHeaderLimitBytes) {
          warnedLargeToken = true;
          telemetry.event("sign-in.large-token", {
            authorizationBytes,
            limitBytes: largeHeaderLimitBytes,
            recommendation: largeTokenRecommendation,
            tokenBytes: token.length,
          });
        }
      }
      return token;
    },
    async (refused) => (signIn.renew === undefined ? false : signIn.renew(refused)),
  );
}

/** Signs the user in through `signIn` once, and again after `retry`; `settle` records who is signed in after a sign-in
 * or a sign-out. It gives `apiFetch` the adapter's token first, and takes it back when the app unmounts. */
function useSignIn(
  signIn: SignIn,
  telemetry: Telemetry,
): {
  readonly state: SignInState;
  readonly retry: () => void;
  readonly settle: (user: User | null) => void;
} {
  const [state, setState] = useState<SignInState>({ status: "pending" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const restoreTokens = installTokenSource(signIn, telemetry);
    let live = true;
    const start = async (): Promise<void> => {
      try {
        const user = await signIn.currentUser();
        if (live) {
          setState({ status: "ready", user });
        }
      } catch (error) {
        if (live) {
          telemetry.error(error, { attempt, source: "sign-in" });
          setState({ error, status: "failed" });
        }
      }
    };
    const unexpected = (error: unknown): void => {
      telemetry.error(error, { source: "sign-in" });
    };
    start().catch(unexpected);
    return (): void => {
      live = false;
      restoreTokens();
    };
  }, [signIn, telemetry, attempt]);
  return {
    retry: (): void => {
      setState({ status: "pending" });
      setAttempt((previous) => previous + 1);
    },
    settle: (user: User | null): void => {
      setState({ status: "ready", user });
    },
    state,
  };
}

interface AdapterUserChangeOptions {
  readonly forgetResponses: () => Promise<void>;
  readonly settle: (user: User | null) => void;
  readonly signIn: SignIn;
  readonly state: SignInState;
  readonly telemetry: Telemetry;
}

async function clearStaleResponses(
  forgetResponses: () => Promise<void>,
  telemetry: Telemetry,
): Promise<void> {
  try {
    await forgetResponses();
  } catch (error) {
    telemetry.error(error, { source: "sign-in" });
  }
}

/** Subscribes to adapter-initiated user changes (such as a token renewal returning a different Windows account),
 * updating state and clearing cached responses when the user id changes. */
function useAdapterUserChanges(options: AdapterUserChangeOptions): void {
  const { forgetResponses, settle, signIn, state, telemetry } = options;
  const latest = useRef({ forgetResponses, settle, state });
  useEffect(() => {
    latest.current = { forgetResponses, settle, state };
  });
  useEffect(() => {
    const report = (error: unknown): void => {
      telemetry.error(error, { source: "sign-in" });
    };
    const unsubscribe = signIn.onUserChange?.((nextUser) => {
      const { current } = latest;
      if (current.state.status !== "ready") {
        return;
      }
      const previousId = current.state.user?.id ?? null;
      const nextId = nextUser?.id ?? null;
      current.settle(nextUser);
      if (previousId !== nextId) {
        clearStaleResponses(current.forgetResponses, telemetry).catch(report);
      }
    });
    return (): void => {
      unsubscribe?.();
    };
  }, [signIn, telemetry]);
}

/** The sign-in state, and the session once the user is known: `signIn` and `signOut` go through the adapter, then drop
 * every cached response, which was the last user's, and ask again for what the page shows. While it is mounted, the
 * API's sign-in problems are answered (sign-in-problems.ts). */
function useSessionState(
  signIn: SignIn,
  queryClient: QueryClient,
  telemetry: Telemetry,
): {
  readonly state: SignInState;
  readonly retry: () => void;
  readonly session: Session | null;
} {
  const { state, retry, settle } = useSignIn(signIn, telemetry);
  useSessionChanges(state);
  const forgetResponses = async (): Promise<void> => {
    queryClient.getMutationCache().clear();
    await queryClient.resetQueries();
  };
  useAdapterUserChanges({ forgetResponses, settle, signIn, state, telemetry });
  const session: Session | null =
    state.status === "ready"
      ? {
          signIn: async () => {
            await signIn.signIn();
            settle(await signIn.currentUser());
            await forgetResponses();
          },
          signOut: async () => {
            await signIn.signOut();
            settle(null);
            await forgetResponses();
          },
          offersSignIn: signIn.offersSignIn ?? true,
          offersSignOut: signIn.offersSignOut ?? true,
          user: state.user,
        }
      : null;
  // The answers outlive a render, so they read the session as it is when a request fails.
  const current = useRef(session);
  useEffect(() => {
    current.current = session;
  });
  useEffect(
    () => answerSignInProblems(queryClient, () => current.current, telemetry),
    [queryClient, telemetry],
  );
  return { retry, session, state };
}

export { sessionChangeEvent, useSessionState };
export type { SessionChangeDetail, SignInState };
