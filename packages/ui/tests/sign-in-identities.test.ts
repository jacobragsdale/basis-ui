/* Simulated Windows sign-in adapter tests across representative identities, large payloads, role sanitization,
 * malformed endpoint answers, corrupt/stale/full storage, and multi-tab shared storage. */

import { describe, expect, test } from "vite-plus/test";

import { fakeSignIn, SessionEndedError, windowsSignIn } from "#index.ts";
import { allTestIdentities, simulatedTokenEndpoint, testIdentities } from "./sign-in-fixtures.ts";

const tokenUrl = "https://sign-in.contoso.test/token";

function memoryStorage(
  initial?: Readonly<Record<string, string>>,
): Pick<Storage, "getItem" | "removeItem" | "setItem"> {
  const items = new Map<string, string>(Object.entries(initial ?? {}));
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

describe("windowsSignIn across representative identities (simulated)", () => {
  test("reads every enabled fixture identity's token to the right user, including heavy-group tokens", async () => {
    const endpoint = simulatedTokenEndpoint();
    const enabledPeople = allTestIdentities.filter((person) => person.enabled);

    for (const person of enabledPeople) {
      endpoint.setAccount(person.account);
      const signIn = windowsSignIn({
        fetch: endpoint.fetch,
        storage: memoryStorage(),
        tokenUrl,
      });
      const user = await signIn.currentUser();
      expect(user).toStrictEqual({
        id: person.account,
        name: person.displayName ?? person.account,
        roles: person.groups,
        ...(person.email === undefined ? {} : { email: person.email }),
      });
    }

    endpoint.setAccount(testIdentities.heavyGroups.account);
    const heavyStart = performance.now();
    const heavySignIn = windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    });
    const heavyUser = await heavySignIn.currentUser();
    const heavyElapsedMs = performance.now() - heavyStart;

    expect(heavyUser?.roles.length).toBeGreaterThanOrEqual(275);
    expect(heavyElapsedMs).toBeLessThan(500);
  });

  test("handles disabled, unknown, and case-pair accounts accurately", async () => {
    const endpoint = simulatedTokenEndpoint({
      account: testIdentities.disabled.account,
    });
    const disabledSignIn = windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    });
    await expect(disabledSignIn.currentUser()).rejects.toBeInstanceOf(SessionEndedError);

    endpoint.setAccount(testIdentities.unknownAccount);
    const unknownSignIn = windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    });
    await expect(unknownSignIn.currentUser()).rejects.toBeInstanceOf(SessionEndedError);

    const [lower, mixed] = testIdentities.casePair;
    endpoint.setAccount(lower.account);
    const lowerUser = await windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    }).currentUser();
    endpoint.setAccount(mixed.account);
    const mixedUser = await windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    }).currentUser();
    expect(lowerUser?.id).toBe(lower.account);
    expect(mixedUser?.id).toBe(mixed.account);
    expect(lowerUser?.name).not.toBe(mixedUser?.name);
  });
});

describe("token payload, role sanitization, and storage edge cases (simulated)", () => {
  test("fakeSignIn encodes large payloads (>200 kB) without throwing a RangeError", async () => {
    const largeRoles = Array.from(
      { length: 7000 },
      (_item, index) => `App-VeryLongGroupName-${String(index).padStart(4, "0")}`,
    );
    const signIn = fakeSignIn({
      user: { id: "heavy", name: "Heavy User", roles: largeRoles },
    });
    const token = await signIn.token();
    expect(token).not.toBeNull();
    expect((token ?? "").length).toBeGreaterThan(200_000);
  });

  test("rolesClaim deduplicates roles, drops empty/whitespace/non-string entries, and malformed JSON answers do not throw SyntaxError", async () => {
    const cleanAccount = String.raw`CONTOSO\clean.roles`;
    const payload = btoa(
      JSON.stringify({
        email: "   ",
        exp: Number.NaN,
        name: "   ",
        roles: ["trader", "", "   ", "trader", 42, null, "viewer", "viewer"],
        sub: cleanAccount,
      }),
    )
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    const rawJwt = `eyJhbGciOiJub25lIn0.${payload}.sig`;
    const signIn = windowsSignIn({
      fetch: async () => Promise.resolve(new Response(rawJwt)),
      storage: memoryStorage(),
      tokenUrl,
    });
    expect(await signIn.currentUser()).toStrictEqual({
      id: cleanAccount,
      name: cleanAccount,
      roles: ["trader", "viewer"],
    });

    const emptyJsonSignIn = windowsSignIn({
      fetch: async () =>
        Promise.resolve(new Response("", { headers: { "content-type": "application/json" } })),
      storage: memoryStorage(),
      tokenUrl,
    });
    await expect(emptyJsonSignIn.currentUser()).rejects.toThrow(/answered no token/u);
  });

  test("corrupt storage, expired stale tokens, and storage quota errors all recover cleanly", async () => {
    const endpoint = simulatedTokenEndpoint({
      account: testIdentities.noDisplayName.account,
    });

    const corruptStorage = memoryStorage({ "basis-ui-token": "not-a-valid-jwt" });
    const signInCorrupt = windowsSignIn({
      fetch: endpoint.fetch,
      storage: corruptStorage,
      tokenUrl,
    });
    const userFromCorrupt = await signInCorrupt.currentUser();
    expect(userFromCorrupt?.id).toBe(testIdentities.noDisplayName.account);
    expect(userFromCorrupt?.name).toBe(testIdentities.noDisplayName.account);
    expect(corruptStorage.getItem("basis-ui-token")).not.toBe("not-a-valid-jwt");

    const stalePayload = btoa(
      JSON.stringify({ exp: 1, name: "Stale User", sub: String.raw`CONTOSO\stale.user` }),
    )
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    const staleStorage = memoryStorage({
      "basis-ui-token": `eyJhbGciOiJub25lIn0.${stalePayload}.sig`,
    });
    const signInStale = windowsSignIn({ fetch: endpoint.fetch, storage: staleStorage, tokenUrl });
    const userFromStale = await signInStale.currentUser();
    expect(userFromStale?.id).toBe(testIdentities.noDisplayName.account);

    let removals = 0;
    const fullStorage: Pick<Storage, "getItem" | "removeItem" | "setItem"> = {
      getItem: (): string | null => null,
      removeItem: (): void => {
        removals += 1;
      },
      setItem: (): void => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      },
    };
    const callsBefore = endpoint.calls.length;
    const signInFull = windowsSignIn({ fetch: endpoint.fetch, storage: fullStorage, tokenUrl });
    const userFromFull = await signInFull.currentUser();
    expect(userFromFull?.id).toBe(testIdentities.noDisplayName.account);
    expect(await signInFull.token()).toBeTruthy();
    expect(endpoint.calls.length).toBe(callsBefore + 1);
    expect(removals).toBe(1);
  });

  test("two adapters sharing one storage: when one drops the token, the other asks the endpoint again", async () => {
    const shared = memoryStorage();
    const endpoint = simulatedTokenEndpoint({
      account: testIdentities.fewGroups.account,
    });
    const tabA = windowsSignIn({ fetch: endpoint.fetch, storage: shared, tokenUrl });
    const tabB = windowsSignIn({ fetch: endpoint.fetch, storage: shared, tokenUrl });

    const firstToken = await tabA.token();
    expect(firstToken).toBeTruthy();
    expect(endpoint.calls).toHaveLength(1);
    expect(await tabB.token()).toBe(firstToken);
    expect(endpoint.calls).toHaveLength(1);

    await tabB.signOut();
    expect(shared.getItem("basis-ui-token")).toBeNull();

    const secondToken = await tabA.token();
    expect(secondToken).toBeTruthy();
    expect(secondToken).not.toBe(firstToken);
    expect(endpoint.calls).toHaveLength(2);
  });

  test("when storage holds an expired token and setItem throws, subsequent token() calls serve the in-memory renewed token without hitting the endpoint again", async () => {
    const endpoint = simulatedTokenEndpoint({
      account: testIdentities.fewGroups.account,
    });
    const expiredPayload = btoa(
      JSON.stringify({ exp: 1, name: "Expired User", sub: testIdentities.fewGroups.account }),
    )
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    const expiredToken = `eyJhbGciOiJub25lIn0.${expiredPayload}.sig`;

    let removeAttempts = 0;
    const quotaFullWithStale: Pick<Storage, "getItem" | "removeItem" | "setItem"> = {
      getItem: (): string | null => expiredToken,
      removeItem: (): void => {
        removeAttempts += 1;
        throw new DOMException("Read-only storage", "SecurityError");
      },
      setItem: (): void => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      },
    };

    const signIn = windowsSignIn({
      fetch: endpoint.fetch,
      storage: quotaFullWithStale,
      tokenUrl,
    });
    const renewed = await signIn.token();
    expect(renewed).toBeTruthy();
    expect(renewed).not.toBe(expiredToken);
    expect(endpoint.calls).toHaveLength(1);
    expect(removeAttempts).toBe(1);

    for (let call = 0; call < 10; call += 1) {
      const next = await signIn.token();
      expect(next).toBe(renewed);
    }
    expect(endpoint.calls).toHaveLength(1);
  });
});
