/* Neutral invented names, departments, desks, locations and titles for the synthetic directory
 * (synthetic-directory.ts). No real people and no real firm names appear here. */

/** Neutral invented first names. */
const firstNames: readonly string[] = [
  "Aaren",
  "Ansel",
  "Arden",
  "Bram",
  "Cael",
  "Celine",
  "Corin",
  "Dalia",
  "Darin",
  "Elara",
  "Emil",
  "Eris",
  "Farah",
  "Fenn",
  "Gale",
  "Gwen",
  "Halen",
  "Ida",
  "Ilan",
  "Jalen",
  "Jora",
  "Kael",
  "Kara",
  "Kieran",
  "Lana",
  "Leif",
  "Linden",
  "Maren",
  "Marlo",
  "Nolan",
  "Nora",
  "Orin",
  "Opal",
  "Perrin",
  "Petra",
  "Quin",
  "Rhea",
  "Rowan",
  "Sable",
  "Soren",
  "Talia",
  "Taren",
  "Toby",
  "Uma",
  "Vance",
  "Vera",
  "Wren",
  "Yael",
  "Zara",
  "Zev",
  "Alina",
  "Bryn",
  "Ciro",
  "Dena",
  "Esme",
  "Flint",
  "Greta",
  "Hollis",
  "Inez",
  "Juno",
  "Kova",
  "Lior",
  "Milo",
  "Neve",
];

/** Neutral invented surnames built from ordinary English/European-sounding syllables. */
const lastNames: readonly string[] = [
  "Alder",
  "Ashford",
  "Barrow",
  "Beckett",
  "Bramwell",
  "Calder",
  "Carver",
  "Chilton",
  "Colby",
  "Corwin",
  "Dalton",
  "Denham",
  "Draper",
  "Elden",
  "Fairfax",
  "Fenwick",
  "Garrick",
  "Grafton",
  "Halstead",
  "Harlow",
  "Hollis",
  "Ingram",
  "Kendal",
  "Kessler",
  "Langley",
  "Larkin",
  "Linden",
  "Maddox",
  "Marlowe",
  "Mercer",
  "Milner",
  "Morley",
  "Norris",
  "Oakley",
  "Orton",
  "Parrish",
  "Paxton",
  "Pember",
  "Quigley",
  "Radford",
  "Redmond",
  "Renshaw",
  "Rowland",
  "Sanford",
  "Selby",
  "Sheldon",
  "Stanton",
  "Sutton",
  "Tanner",
  "Thornton",
  "Vardon",
  "Vickers",
  "Walden",
  "Waverly",
  "Weston",
  "Whitaker",
  "Winslow",
  "Yardley",
  "Alden",
  "Barton",
  "Cromwell",
  "Devere",
  "Elliot",
  "Fulton",
];

/** Divisions, each with its departments and desks. */
interface DivisionSpec {
  readonly name: string;
  readonly departments: readonly {
    readonly name: string;
    readonly desks: readonly string[];
  }[];
}

const divisions: readonly DivisionSpec[] = [
  {
    departments: [
      { desks: ["Rates-Cash", "Rates-Swaps", "Rates-Options"], name: "Rates" },
      { desks: ["Credit-IG", "Credit-HY", "Credit-Structured"], name: "Credit" },
      { desks: ["Muni-Primary", "Muni-Secondary"], name: "Municipals" },
    ],
    name: "Markets",
  },
  {
    departments: [
      { desks: ["Treasury-Funding", "Treasury-Repo"], name: "Treasury" },
      { desks: ["SecFin-Lending", "SecFin-Collateral"], name: "Securities-Finance" },
    ],
    name: "Funding",
  },
  {
    departments: [
      { desks: ["Risk-Market", "Risk-Credit", "Risk-Model"], name: "Risk-Analytics" },
      { desks: ["Compliance-Trade", "Compliance-Policy"], name: "Compliance" },
    ],
    name: "Control",
  },
  {
    departments: [
      { desks: ["Ops-Settlements", "Ops-Confirmations", "Ops-Reconciliation"], name: "Operations" },
      { desks: ["Tech-Core", "Tech-Data", "Tech-Desktop"], name: "Technology" },
    ],
    name: "Platform",
  },
];

/** Regions and office locations inside each region. */
const regions: readonly { readonly region: string; readonly locations: readonly string[] }[] = [
  { locations: ["Chicago", "NewYork", "Boston", "Dallas"], region: "Americas" },
  { locations: ["London", "Frankfurt", "Zurich"], region: "EMEA" },
  { locations: ["Singapore", "Tokyo"], region: "APAC" },
];

/** Job titles indexed by org-chart depth (0 = head of firm). */
const titlesByDepth: readonly string[] = [
  "Chief Executive Officer",
  "Managing Director",
  "Department Head",
  "Desk Head",
  "Senior Vice President",
  "Vice President",
  "Senior Associate",
  "Associate",
  "Analyst",
];

/** Application names and permission levels for application role groups. */
const applications: readonly string[] = [
  "Trading",
  "Positions",
  "Settlements",
  "Pricing",
  "Risk",
  "Compliance",
  "Treasury",
  "Collateral",
  "Reporting",
  "Blotter",
  "Confirmations",
  "Curves",
  "Inventory",
  "Limits",
  "Reconciliation",
  "Audit",
];

const appRoles: readonly string[] = ["Read", "Write", "Approve", "Admin"];

/** Program names for nested project groups. */
const programs: readonly string[] = [
  "CoreMigration",
  "CurveEngine",
  "SettlementModernization",
  "IntradayRisk",
  "RegulatoryReporting",
  "CollateralOptimization",
  "TreasuryHub",
  "ClientPortal",
  "DataMesh",
  "ArchiveRenewal",
];

/** Distribution list topic bases. */
const distributionTopics: readonly string[] = [
  "MorningBrief",
  "MarketClose",
  "HolidaySchedule",
  "ReleaseNotes",
  "IncidentAlerts",
  "DeskRecap",
  "RiskSummary",
  "PolicyUpdates",
  "TownHall",
  "TrainingNotices",
];

export {
  appRoles,
  applications,
  distributionTopics,
  divisions,
  firstNames,
  lastNames,
  programs,
  regions,
  titlesByDepth,
};
export type { DivisionSpec };
