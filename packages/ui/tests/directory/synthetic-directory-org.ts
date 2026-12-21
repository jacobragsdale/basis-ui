/* Org-chart builder, named edge-case accounts and deterministic PRNG for the synthetic directory
 * (synthetic-directory.ts). */

import { divisions, regions } from "./synthetic-directory-data.ts";

const directorySize = 4000;
const domainPrefix = "CONTOSO\\";
const mailDomain = "contoso.test";
const maxOrgDepth = 7;
const prngMultiplier = 48_271;
const prngModulus = 2_147_483_647;
const rootDivisionStep = 4;
const departmentBranchDepth = 2;

const spanZero = 0;
const spanOne = 1;
const spanTwo = 2;
const spanFour = 4;
const spanFive = 5;
const spanSix = 6;
const spanSeven = 7;
const spanEight = 8;
const spanNine = 9;

/** Park-Miller Lehmer deterministic PRNG returning floats from 0 up to 1, using pure arithmetic without bitwise ops. */
function createRng(seed: number): () => number {
  const normalized = Math.abs(Math.trunc(seed)) % (prngModulus - 1);
  let state = normalized === 0 ? 1 : normalized;
  return () => {
    state = (state * prngMultiplier) % prngModulus;
    return (state - 1) / (prngModulus - 1);
  };
}

function pick<TItem>(items: readonly TItem[], rng: () => number): TItem {
  const chosen = items[Math.floor(rng() * items.length)] ?? items[0];
  if (chosen === undefined) {
    throw new Error("Cannot pick from an empty list.");
  }
  return chosen;
}

function randomInt(min: number, max: number, rng: () => number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

interface OrgSlot {
  readonly managerIndex: number | null;
  readonly depth: number;
  readonly department: string;
  readonly desk: string;
}

const spanBoundsByDepth: readonly (readonly [number, number])[] = [
  [spanFour, spanFour],
  [spanTwo, spanFive],
  [spanTwo, spanSix],
  [spanTwo, spanSeven],
  [spanOne, spanEight],
  [spanZero, spanNine],
  [spanZero, spanEight],
  [spanZero, spanZero],
];

const deskList: readonly { readonly department: string; readonly desk: string }[] =
  divisions.flatMap((division) =>
    division.departments.flatMap((department) =>
      department.desks.map((desk) => ({ department: department.name, desk })),
    ),
  );

const locationList: readonly string[] = regions.flatMap((region) => region.locations);

function childAssignment(
  parent: OrgSlot,
  childIndex: number,
  rng: () => number,
): { readonly department: string; readonly desk: string } {
  if (parent.depth === 0) {
    return (
      deskList[(childIndex * rootDivisionStep) % deskList.length] ?? {
        department: "Rates",
        desk: "Rates-Cash",
      }
    );
  }
  if (parent.depth <= departmentBranchDepth) {
    return pick(deskList, rng);
  }
  return { department: parent.department, desk: parent.desk };
}

function appendChildren(slots: OrgSlot[], managerIndex: number, rng: () => number): void {
  const parent = slots[managerIndex];
  if (parent === undefined || parent.depth >= maxOrgDepth) {
    return;
  }
  const [minSpan, maxSpan] = spanBoundsByDepth[parent.depth] ?? [0, 0];
  const count = Math.min(directorySize - slots.length, randomInt(minSpan, maxSpan, rng));
  for (let child = 0; child < count; child += 1) {
    const assigned = childAssignment(parent, child, rng);
    slots.push({
      department: assigned.department,
      depth: parent.depth + 1,
      desk: assigned.desk,
      managerIndex,
    });
  }
}

function appendFallbackSlot(slots: OrgSlot[], rng: () => number): void {
  const half = Math.max(1, Math.floor(slots.length / 2));
  const candidate = Math.max(1, Math.floor(rng() * half));
  const parent = slots[candidate];
  if (parent !== undefined && parent.depth < maxOrgDepth) {
    slots.push({
      department: parent.department,
      depth: parent.depth + 1,
      desk: parent.desk,
      managerIndex: candidate,
    });
  }
}

/** Builds one org-chart tree of `directorySize` slots with max depth 7 (8 levels) and uneven spans of control. */
function buildOrgSlots(rng: () => number): readonly OrgSlot[] {
  const slots: OrgSlot[] = [
    { department: "Executive", desk: "Executive", depth: 0, managerIndex: null },
  ];
  for (let cursor = 0; slots.length < directorySize && cursor < slots.length; cursor += 1) {
    appendChildren(slots, cursor, rng);
  }
  while (slots.length < directorySize) {
    appendFallbackSlot(slots, rng);
  }
  return slots;
}

type EdgeKey =
  | "heavyGroups"
  | "fewGroups"
  | "noGroups"
  | "noDisplayName"
  | "noEmail"
  | "nonAscii"
  | "veryLong"
  | "disabled"
  | "caseLower"
  | "caseMixed";

interface EdgeSpec {
  readonly key: EdgeKey;
  readonly slotIndex: number;
  readonly account: string;
  readonly upn: string;
  readonly displayName?: string;
  readonly email?: string;
  readonly enabled: boolean;
}

const edgeSlotBase = 12;

const edgeDefinitions: readonly Omit<EdgeSpec, "slotIndex">[] = [
  {
    account: `${domainPrefix}nadia.voss`,
    displayName: "Nadia Voss",
    email: `nadia.voss@${mailDomain}`,
    enabled: true,
    key: "heavyGroups",
    upn: `nadia.voss@${mailDomain}`,
  },
  {
    account: `${domainPrefix}owen.brennan`,
    displayName: "Owen Brennan",
    email: `owen.brennan@${mailDomain}`,
    enabled: true,
    key: "fewGroups",
    upn: `owen.brennan@${mailDomain}`,
  },
  {
    account: `${domainPrefix}tessa.marlow`,
    displayName: "Tessa Marlow",
    email: `tessa.marlow@${mailDomain}`,
    enabled: true,
    key: "noGroups",
    upn: `tessa.marlow@${mailDomain}`,
  },
  {
    account: `${domainPrefix}calvin.dorn`,
    email: `calvin.dorn@${mailDomain}`,
    enabled: true,
    key: "noDisplayName",
    upn: `calvin.dorn@${mailDomain}`,
  },
  {
    account: `${domainPrefix}mira.kestrel`,
    displayName: "Mira Kestrel",
    enabled: true,
    key: "noEmail",
    upn: `mira.kestrel@${mailDomain}`,
  },
  {
    account: `${domainPrefix}asa.lindstrom`,
    displayName: "Åsa Lindström-Łukasz",
    email: `asa.lindstrom@${mailDomain}`,
    enabled: true,
    key: "nonAscii",
    upn: `asa.lindstrom@${mailDomain}`,
  },
  {
    account: `${domainPrefix}alexandrine.bartholomeus.schwanenfluegel.montgomery.v`,
    displayName: "Alexandrine Bartholomeus Maximilian von Schwanenflügel-Montgomery III",
    email: `alexandrine.bartholomeus.schwanenfluegel.montgomery.v@${mailDomain}`,
    enabled: true,
    key: "veryLong",
    upn: `alexandrine.bartholomeus.schwanenfluegel.montgomery.v@${mailDomain}`,
  },
  {
    account: `${domainPrefix}victor.harrow`,
    displayName: "Victor Harrow",
    email: `victor.harrow@${mailDomain}`,
    enabled: false,
    key: "disabled",
    upn: `victor.harrow@${mailDomain}`,
  },
  {
    account: `${domainPrefix}morgan.hale`,
    displayName: "Morgan Hale",
    email: `morgan.hale@${mailDomain}`,
    enabled: true,
    key: "caseLower",
    upn: `morgan.hale@${mailDomain}`,
  },
  {
    account: `${domainPrefix}Morgan.Hale`,
    displayName: "Morgan Hale (Desk B)",
    email: `Morgan.Hale@${mailDomain}`,
    enabled: true,
    key: "caseMixed",
    upn: `Morgan.Hale@${mailDomain}`,
  },
];

function buildEdgeSpecs(): readonly EdgeSpec[] {
  const result: EdgeSpec[] = [];
  for (const [offset, definition] of edgeDefinitions.entries()) {
    result.push({ ...definition, slotIndex: edgeSlotBase + offset });
  }
  return result;
}

const edgeSpecs: readonly EdgeSpec[] = buildEdgeSpecs();

function uniqueAccount(
  first: string,
  last: string,
  usedLower: Set<string>,
): { readonly account: string; readonly upn: string } {
  const base = `${first.toLowerCase()}.${last.toLowerCase()}`;
  let candidate = base;
  let suffix = 2;
  while (usedLower.has(`${domainPrefix}${candidate}`.toLowerCase())) {
    candidate = `${base}${String(suffix)}`;
    suffix += 1;
  }
  const account = `${domainPrefix}${candidate}`;
  usedLower.add(account.toLowerCase());
  return { account, upn: `${candidate}@${mailDomain}` };
}

const unknownAccount = `${domainPrefix}unknown.absent`;

export {
  buildOrgSlots,
  createRng,
  directorySize,
  domainPrefix,
  edgeSpecs,
  locationList,
  mailDomain,
  pick,
  randomInt,
  uniqueAccount,
  unknownAccount,
};
export type { EdgeKey, EdgeSpec, OrgSlot };
