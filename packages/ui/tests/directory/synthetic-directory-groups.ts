/* Builds the nested group graph for the synthetic directory (synthetic-directory.ts) and expands direct memberships
 * transitively, as a Windows Kerberos token holds them. */

import {
  appRoles,
  applications,
  distributionTopics,
  divisions,
  programs,
  regions,
} from "./synthetic-directory-data.ts";

/** The kind of directory group. */
type DirectoryGroupKind =
  | "firm"
  | "division"
  | "department"
  | "desk"
  | "location"
  | "distribution"
  | "project"
  | "application";

/** One group in the synthetic directory, with the parent groups it nests into. */
interface DirectoryGroup {
  /** The group's Windows name, such as `App-Trading-Read` or `Desk-Rates-Cash`. */
  readonly name: string;
  /** Which kind of corporate group it represents. */
  readonly kind: DirectoryGroupKind;
  /** Direct parent groups this group is a member of; membership propagates upward transitively. */
  readonly parents: readonly string[];
}

const firmAllGroup = "Firm-All";
const globalLocationGroup = "Loc-Global";
const subprojectsPerProgram = 10;
const floorsPerLocation = 3;
const distStreamsPerTopic = 8;

function orgGroups(): DirectoryGroup[] {
  const result: DirectoryGroup[] = [{ kind: "firm", name: firmAllGroup, parents: [] }];
  for (const division of divisions) {
    const divGroup = `Div-${division.name}`;
    result.push({ kind: "division", name: divGroup, parents: [firmAllGroup] });
    for (const department of division.departments) {
      const deptGroup = `Dept-${department.name}`;
      result.push({ kind: "department", name: deptGroup, parents: [divGroup] });
      for (const desk of department.desks) {
        result.push({ kind: "desk", name: `Desk-${desk}`, parents: [deptGroup] });
      }
    }
  }
  return result;
}

function locationGroups(): DirectoryGroup[] {
  const result: DirectoryGroup[] = [{ kind: "location", name: globalLocationGroup, parents: [] }];
  for (const { region, locations } of regions) {
    const regionGroup = `Region-${region}`;
    result.push({ kind: "location", name: regionGroup, parents: [globalLocationGroup] });
    for (const location of locations) {
      const locGroup = `Loc-${location}`;
      result.push({ kind: "location", name: locGroup, parents: [regionGroup] });
      for (let floor = 1; floor <= floorsPerLocation; floor += 1) {
        result.push({
          kind: "location",
          name: `Floor-${location}-${String(floor)}`,
          parents: [locGroup],
        });
      }
    }
  }
  return result;
}

function distributionGroups(): DirectoryGroup[] {
  const result: DirectoryGroup[] = [{ kind: "distribution", name: "DL-Firm-All", parents: [] }];
  for (const topic of distributionTopics) {
    const parent = `DL-${topic}`;
    result.push({ kind: "distribution", name: parent, parents: ["DL-Firm-All"] });
    for (let stream = 1; stream <= distStreamsPerTopic; stream += 1) {
      result.push({
        kind: "distribution",
        name: `DL-${topic}-Group${String(stream)}`,
        parents: [parent],
      });
    }
  }
  return result;
}

function projectGroups(): DirectoryGroup[] {
  const result: DirectoryGroup[] = [];
  for (const program of programs) {
    const parent = `Proj-${program}`;
    result.push({ kind: "project", name: parent, parents: [] });
    for (let index = 1; index <= subprojectsPerProgram; index += 1) {
      result.push({
        kind: "project",
        name: `Proj-${program}-Track${String(index)}`,
        parents: [parent],
      });
    }
  }
  return result;
}

function applicationGroups(): DirectoryGroup[] {
  const result: DirectoryGroup[] = [{ kind: "application", name: "App-All-Users", parents: [] }];
  for (const app of applications) {
    const readGroup = `App-${app}-Read`;
    result.push({ kind: "application", name: readGroup, parents: ["App-All-Users"] });
    for (const role of appRoles.slice(1)) {
      result.push({ kind: "application", name: `App-${app}-${role}`, parents: [readGroup] });
    }
  }
  return result;
}

/** Builds all domain groups and a lookup map from group name to its direct parents. */
function buildGroupCatalog(): {
  readonly groups: readonly DirectoryGroup[];
  readonly parentsByName: ReadonlyMap<string, readonly string[]>;
  readonly byKind: ReadonlyMap<DirectoryGroupKind, readonly string[]>;
} {
  const groups: DirectoryGroup[] = [
    ...orgGroups(),
    ...locationGroups(),
    ...distributionGroups(),
    ...projectGroups(),
    ...applicationGroups(),
  ];
  const parentsByName = new Map<string, readonly string[]>();
  const byKind = new Map<DirectoryGroupKind, string[]>();
  for (const group of groups) {
    parentsByName.set(group.name, group.parents);
    const list = byKind.get(group.kind) ?? [];
    list.push(group.name);
    byKind.set(group.kind, list);
  }
  return { byKind, groups, parentsByName };
}

/** Computes the transitive group closure of `direct` upward through `parentsByName`, deduplicated and sorted. */
function expandGroups(
  direct: readonly string[],
  parentsByName: ReadonlyMap<string, readonly string[]>,
): readonly string[] {
  const seen = new Set<string>();
  const stack = [...direct];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current !== undefined && !seen.has(current)) {
      seen.add(current);
      for (const parent of parentsByName.get(current) ?? []) {
        if (!seen.has(parent)) {
          stack.push(parent);
        }
      }
    }
  }
  return [...seen].toSorted();
}

export { buildGroupCatalog, expandGroups };
export type { DirectoryGroup, DirectoryGroupKind };
