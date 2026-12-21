/* Tests for the deterministic 4,000-person synthetic directory and the simulated Windows token endpoint.
 * Everything here is simulated: no Kerberos, LDAP, or Active Directory runs. */

import { describe, expect, test } from "vite-plus/test";

import { simulatedTokenEndpoint } from "./directory/simulated-token-endpoint.ts";
import { syntheticDirectory } from "./directory/synthetic-directory.ts";

describe("syntheticDirectory (simulated)", () => {
  test("is deterministic from a seed and varies across seeds", () => {
    const first = syntheticDirectory({ seed: 20_261_212 });
    const second = syntheticDirectory({ seed: 20_261_212 });
    const other = syntheticDirectory({ seed: 99_999 });

    expect(first.people).toStrictEqual(second.people);
    expect(first.groups).toStrictEqual(second.groups);
    expect(first.people[100]?.account).not.toBe(other.people[100]?.account);
  });

  test("contains exactly 4,000 people in one connected org chart of depth 6 to 9 levels with uneven spans", () => {
    const directory = syntheticDirectory();
    expect(directory.people).toHaveLength(4000);

    const heads = directory.people.filter((person) => person.manager === null);
    expect(heads).toHaveLength(1);
    expect(heads[0]).toBe(directory.head);
    expect(directory.head.depth).toBe(0);

    const accounts = new Set(directory.people.map((person) => person.account));
    expect(accounts.size).toBe(4000);

    const reportsByManager = new Map<string, number>();
    let maxDepth = 0;
    for (const person of directory.people) {
      maxDepth = Math.max(maxDepth, person.depth);
      expect(person.account.startsWith("CONTOSO\\")).toBe(true);
      expect(person.upn.endsWith("@contoso.test")).toBe(true);
      if (person.email !== undefined) {
        expect(person.email.endsWith("@contoso.test")).toBe(true);
      }
      if (person.manager !== null) {
        expect(accounts.has(person.manager)).toBe(true);
        const manager = directory.findByAccount(person.manager);
        expect(manager).toBeDefined();
        expect(person.depth).toBe((manager?.depth ?? -1) + 1);
        reportsByManager.set(person.manager, (reportsByManager.get(person.manager) ?? 0) + 1);
      }
    }

    // Both 0-based depth (7) and 1-based level count (8) fall within 6..9.
    expect(maxDepth).toBeGreaterThanOrEqual(6);
    expect(maxDepth).toBeLessThanOrEqual(8);

    const spans = new Set(reportsByManager.values());
    expect(spans.size).toBeGreaterThanOrEqual(4);
  });

  test("contains several hundred nested groups computed transitively and all required edge people", () => {
    const directory = syntheticDirectory();
    expect(directory.groups.length).toBeGreaterThanOrEqual(280);

    const { edgeUsers } = directory;
    expect(edgeUsers.heavyGroups.groups.length).toBeGreaterThanOrEqual(275);
    expect(edgeUsers.heavyGroups.enabled).toBe(true);
    expect(edgeUsers.fewGroups.groups).toHaveLength(3);
    expect(edgeUsers.noGroups.groups).toStrictEqual([]);
    expect(edgeUsers.noDisplayName.displayName).toBeUndefined();
    expect(edgeUsers.noEmail.email).toBeUndefined();
    expect(edgeUsers.nonAscii.displayName).toMatch(/[^\u0020-\u007E]/u);
    expect((edgeUsers.veryLong.displayName ?? "").length).toBeGreaterThan(50);
    expect(edgeUsers.veryLong.account.length).toBeGreaterThan(50);
    expect(edgeUsers.disabled.enabled).toBe(false);
    expect(directory.findByAccount(edgeUsers.unknownAccount)).toBeUndefined();

    const [lower, mixed] = edgeUsers.casePair;
    expect(lower.account).not.toBe(mixed.account);
    expect(lower.account.toLowerCase()).toBe(mixed.account.toLowerCase());

    // Every edge user is findable by name or account via findByName.
    expect(directory.findByName("Nadia Voss")).toContainEqual(edgeUsers.heavyGroups);
    expect(directory.findByName("tessa.marlow")).toContainEqual(edgeUsers.noGroups);
    expect(directory.findByName("calvin.dorn")).toContainEqual(edgeUsers.noDisplayName);
    expect(directory.findByName("Mira Kestrel")).toContainEqual(edgeUsers.noEmail);
    expect(directory.findByName("Åsa")).toContainEqual(edgeUsers.nonAscii);
    expect(directory.findByName("Schwanenflügel")).toContainEqual(edgeUsers.veryLong);
    expect(directory.findByName("Victor Harrow")).toContainEqual(edgeUsers.disabled);
    expect(directory.findByName("morgan.hale")).toHaveLength(2);
  });
});

describe("simulatedTokenEndpoint (simulated)", () => {
  test("answers 200 with JWT for enabled user, 401 Negotiate for nobody/unknown, 403 for disabled, and supports mapRoles and setAccount", async () => {
    const directory = syntheticDirectory();
    const endpoint = simulatedTokenEndpoint(directory, { account: null });

    const nobody = await endpoint.fetch("https://sign-in.contoso.test/token");
    expect(nobody.status).toBe(401);
    expect(nobody.headers.get("www-authenticate")).toBe("Negotiate");

    endpoint.setAccount(directory.edgeUsers.unknownAccount);
    const unknown = await endpoint.fetch("https://sign-in.contoso.test/token");
    expect(unknown.status).toBe(401);
    expect(unknown.headers.get("www-authenticate")).toBe("Negotiate");

    endpoint.setAccount(directory.edgeUsers.disabled.account);
    const disabled = await endpoint.fetch("https://sign-in.contoso.test/token");
    expect(disabled.status).toBe(403);

    endpoint.setAccount(directory.edgeUsers.heavyGroups.account);
    endpoint.setTtl(120);
    const ok = await endpoint.fetch("https://sign-in.contoso.test/token");
    expect(ok.status).toBe(200);
    const rawToken = await ok.text();
    expect(rawToken.split(".")).toHaveLength(3);
    expect(rawToken.length).toBeGreaterThan(8192);

    const mapped = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.heavyGroups.account,
      mapRoles: (groups) =>
        groups.includes("App-Trading-Write") ? ["trader", "viewer"] : ["viewer"],
    });
    const mappedResponse = await mapped.fetch("https://sign-in.contoso.test/token");
    const mappedToken = await mappedResponse.text();
    expect(mappedToken.length).toBeLessThan(512);
  });
});
