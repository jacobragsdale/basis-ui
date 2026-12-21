/* Deterministic synthetic corporate directory of 4,000 invented people in one org chart, for testing Windows sign-in
 * and identity edge cases without real corporate accounts or Active Directory access. */

import { firstNames, lastNames, titlesByDepth } from "./synthetic-directory-data.ts";
import { buildGroupCatalog, expandGroups } from "./synthetic-directory-groups.ts";
import type { DirectoryGroup } from "./synthetic-directory-groups.ts";
import {
  buildOrgSlots,
  createRng,
  edgeSpecs,
  locationList,
  pick,
  randomInt,
  uniqueAccount,
  unknownAccount,
} from "./synthetic-directory-org.ts";
import type { EdgeKey, EdgeSpec, OrgSlot } from "./synthetic-directory-org.ts";

/** One person in the synthetic directory. */
interface DirectoryPerson {
  /** Windows domain account (`CONTOSO\first.last`), unique within the directory. */
  readonly account: string;
  /** User principal name (`first.last@contoso.test`). */
  readonly upn: string;
  /** Email address at `contoso.test`, or `undefined` for an account with no email. */
  readonly email?: string;
  /** Human display name, or `undefined` for an account with no display name. */
  readonly displayName?: string;
  /** Job title matching the person's level in the org chart. */
  readonly title: string;
  /** Department name. */
  readonly department: string;
  /** Desk name within the department. */
  readonly desk: string;
  /** Office location name. */
  readonly location: string;
  /** Manager's `account`, or `null` for the one head of the firm. */
  readonly manager: string | null;
  /** Zero-based depth in the org chart (`0` is the head of the firm). */
  readonly depth: number;
  /** Whether the directory account is enabled (`false` for disabled accounts). */
  readonly enabled: boolean;
  /** Direct group memberships before nesting expansion. */
  readonly directGroups: readonly string[];
  /** All groups the person belongs to transitively through group nesting. */
  readonly groups: readonly string[];
}

/** Named edge-case and benchmark accounts inside the synthetic directory. */
interface SyntheticDirectoryEdgeUsers {
  /** Named user belonging to at least 275 groups counted transitively. */
  readonly heavyGroups: DirectoryPerson;
  /** Named baseline user belonging to exactly 3 groups counted transitively. */
  readonly fewGroups: DirectoryPerson;
  /** Named user with no groups at all. */
  readonly noGroups: DirectoryPerson;
  /** Named user with no display name (`displayName` is `undefined`). */
  readonly noDisplayName: DirectoryPerson;
  /** Named user with no email address (`email` is `undefined`). */
  readonly noEmail: DirectoryPerson;
  /** Named user whose display name contains non-ASCII letters. */
  readonly nonAscii: DirectoryPerson;
  /** Named user with a very long display name and very long account. */
  readonly veryLong: DirectoryPerson;
  /** Named user whose account is disabled (`enabled: false`). */
  readonly disabled: DirectoryPerson;
  /** Two distinct accounts that differ only in letter case. */
  readonly casePair: readonly [DirectoryPerson, DirectoryPerson];
  /** An account guaranteed not to exist in the directory. */
  readonly unknownAccount: string;
}

/** Options for `syntheticDirectory`. */
interface SyntheticDirectoryOptions {
  /** Seed for deterministic generation (`20_261_212` by default). */
  readonly seed?: number;
}

/** A deterministic synthetic directory of 4,000 invented people and nested domain groups. */
interface SyntheticDirectory {
  /** The seed used to build this directory. */
  readonly seed: number;
  /** All 4,000 people in the firm's org chart. */
  readonly people: readonly DirectoryPerson[];
  /** All nested domain groups in the directory. */
  readonly groups: readonly DirectoryGroup[];
  /** The one head of the firm (`manager === null`, `depth === 0`). */
  readonly head: DirectoryPerson;
  /** Named edge-case and benchmark people, each also present in `people` (except `unknownAccount`). */
  readonly edgeUsers: SyntheticDirectoryEdgeUsers;
  /** Finds a person by exact Windows account (`CONTOSO\first.last`). */
  readonly findByAccount: (account: string) => DirectoryPerson | undefined;
  /** Finds people matching a display name or account substring (case-insensitive). */
  readonly findByName: (query: string) => readonly DirectoryPerson[];
}

const defaultSeed = 20_261_212;
const disabledPercentThreshold = 2;
const percentModulus = 100;
const targetHeavyGroupCount = 285;
const maxRandomAppGroups = 3;

interface PersonBuildContext {
  readonly catalog: ReturnType<typeof buildGroupCatalog>;
  readonly rng: () => number;
  readonly usedLower: Set<string>;
}

interface PersonBuildInput {
  readonly index: number;
  readonly slot: OrgSlot;
  readonly manager: string | null;
  readonly spec: EdgeSpec | undefined;
}

function randomGroups(
  slot: OrgSlot,
  location: string,
  context: PersonBuildContext,
): readonly string[] {
  const { catalog, rng } = context;
  const direct = [
    slot.depth > 0 ? `Desk-${slot.desk}` : "Firm-All",
    `Floor-${location}-${String(randomInt(1, 2, rng))}`,
    pick(catalog.byKind.get("project") ?? [], rng),
    pick(catalog.byKind.get("distribution") ?? [], rng),
  ];
  const appGroups = catalog.byKind.get("application") ?? [];
  const appCount = randomInt(1, maxRandomAppGroups, rng);
  for (let index = 0; index < appCount; index += 1) {
    direct.push(pick(appGroups, rng));
  }
  return [...new Set(direct)].toSorted();
}

function assignDirectGroups(
  input: Pick<PersonBuildInput, "slot" | "spec">,
  location: string,
  context: PersonBuildContext,
): readonly string[] {
  if (input.spec?.key === "noGroups") {
    return [];
  }
  if (input.spec?.key === "fewGroups") {
    return ["App-Trading-Write"];
  }
  if (input.spec?.key === "heavyGroups") {
    return context.catalog.groups
      .filter((group) => group.kind !== "firm")
      .slice(0, targetHeavyGroupCount)
      .map((group) => group.name);
  }
  return randomGroups(input.slot, location, context);
}

function buildPerson(input: PersonBuildInput, context: PersonBuildContext): DirectoryPerson {
  const location = pick(locationList, context.rng);
  const directGroups = assignDirectGroups(input, location, context);
  const base = {
    department: input.slot.department,
    depth: input.slot.depth,
    desk: input.slot.desk,
    directGroups,
    groups: expandGroups(directGroups, context.catalog.parentsByName),
    location,
    manager: input.manager,
    title: titlesByDepth[input.slot.depth] ?? "Analyst",
  };
  if (input.spec !== undefined) {
    return {
      ...base,
      account: input.spec.account,
      enabled: input.spec.enabled,
      upn: input.spec.upn,
      ...(input.spec.displayName === undefined ? {} : { displayName: input.spec.displayName }),
      ...(input.spec.email === undefined ? {} : { email: input.spec.email }),
    };
  }
  const first = pick(firstNames, context.rng);
  const last = pick(lastNames, context.rng);
  const { account, upn } = uniqueAccount(first, last, context.usedLower);
  return {
    ...base,
    account,
    displayName: `${first} ${last}`,
    email: upn,
    enabled:
      input.index === 0 || Math.floor(context.rng() * percentModulus) >= disabledPercentThreshold,
    upn,
  };
}

function collectEdges(edges: ReadonlyMap<EdgeKey, DirectoryPerson>): SyntheticDirectoryEdgeUsers {
  const get = (key: EdgeKey): DirectoryPerson => {
    const found = edges.get(key);
    if (found === undefined) {
      throw new Error(`Missing synthetic edge user: ${key}`);
    }
    return found;
  };
  return {
    casePair: [get("caseLower"), get("caseMixed")],
    disabled: get("disabled"),
    fewGroups: get("fewGroups"),
    heavyGroups: get("heavyGroups"),
    noDisplayName: get("noDisplayName"),
    noEmail: get("noEmail"),
    noGroups: get("noGroups"),
    nonAscii: get("nonAscii"),
    unknownAccount,
    veryLong: get("veryLong"),
  };
}

function appendPerson(
  out: { readonly people: DirectoryPerson[]; readonly edges: Map<EdgeKey, DirectoryPerson> },
  step: { readonly index: number; readonly slot: OrgSlot; readonly spec: EdgeSpec | undefined },
  context: PersonBuildContext,
): void {
  const { index, slot, spec } = step;
  const manager =
    slot.managerIndex === null ? null : (out.people[slot.managerIndex]?.account ?? null);
  const person = buildPerson({ index, manager, slot, spec }, context);
  out.people.push(person);
  if (spec !== undefined) {
    out.edges.set(spec.key, person);
  }
}

function populatePeople(
  slots: readonly OrgSlot[],
  context: PersonBuildContext,
): {
  readonly people: readonly DirectoryPerson[];
  readonly byAccount: ReadonlyMap<string, DirectoryPerson>;
  readonly edges: ReadonlyMap<EdgeKey, DirectoryPerson>;
} {
  const specBySlot = new Map<number, EdgeSpec>(edgeSpecs.map((spec) => [spec.slotIndex, spec]));
  const people: DirectoryPerson[] = [];
  const edges = new Map<EdgeKey, DirectoryPerson>();
  for (const [index, slot] of slots.entries()) {
    appendPerson({ edges, people }, { index, slot, spec: specBySlot.get(index) }, context);
  }
  const byAccount = new Map(people.map((person) => [person.account, person]));
  return { byAccount, edges, people };
}

/**
 * Generates a deterministic synthetic corporate directory of 4,000 invented people in one org chart, with several
 * hundred nested domain groups and named edge-case accounts (including a user in at least 275 transitive groups).
 * Test support only: no real corporate accounts or Active Directory access.
 *
 * @use In unit or browser tests of `windowsSignIn` and shell identity handling, paired with `simulatedTokenEndpoint`.
 * @see simulatedTokenEndpoint, windowsSignIn
 */
function syntheticDirectory(options: SyntheticDirectoryOptions = {}): SyntheticDirectory {
  const seed = options.seed ?? defaultSeed;
  const rng = createRng(seed);
  const catalog = buildGroupCatalog();
  const usedLower = new Set<string>(edgeSpecs.map((spec) => spec.account.toLowerCase()));
  const { byAccount, edges, people } = populatePeople(buildOrgSlots(rng), {
    catalog,
    rng,
    usedLower,
  });
  const [head] = people;
  if (head === undefined) {
    throw new Error("Synthetic directory generated no people.");
  }
  return {
    edgeUsers: collectEdges(edges),
    findByAccount: (account: string) => byAccount.get(account),
    findByName: (query: string) => {
      const needle = query.trim().toLowerCase();
      return needle === ""
        ? []
        : people.filter(
            (person) =>
              person.account.toLowerCase().includes(needle) ||
              (person.displayName?.toLowerCase().includes(needle) ?? false),
          );
    },
    groups: catalog.groups,
    head,
    people,
    seed,
  };
}

export { syntheticDirectory };
export type {
  DirectoryPerson,
  SyntheticDirectory,
  SyntheticDirectoryEdgeUsers,
  SyntheticDirectoryOptions,
};
export type { DirectoryGroup, DirectoryGroupKind } from "./synthetic-directory-groups.ts";
