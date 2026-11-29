/* The workbench page's example data: a desk's trades, each with its figures and what has happened to it. */

/** A trade's status, as its StatusDot shows it. */
type TradeStatus = "booked" | "allocated" | "confirmed" | "settled" | "failed";

/** One thing that happened to a trade. */
interface TradeEvent {
  readonly id: string;
  /** When, as ISO 8601. */
  readonly at: string;
  readonly actor: string;
  readonly event: string;
  readonly status: TradeStatus;
  readonly detail?: string | undefined;
}

interface Trade {
  readonly id: string;
  readonly cusip: string;
  readonly issuer: string;
  readonly side: "Buy" | "Sell";
  /** Par in dollars. */
  readonly par: number;
  /** Price as a percentage of par. */
  readonly price: number;
  /** Yield as a fraction. */
  readonly yield: number;
  readonly status: TradeStatus;
  readonly history: readonly TradeEvent[];
}

/** Each status's dot and the word it is shown with. */
const statusLook = {
  allocated: { label: "Allocated", variant: "info" },
  booked: { label: "Booked", variant: "neutral" },
  confirmed: { label: "Confirmed", variant: "warning" },
  failed: { label: "Failed", variant: "destructive" },
  settled: { label: "Settled", variant: "success" },
} as const;

const trades: readonly Trade[] = [
  {
    cusip: "91282CLN9",
    history: [
      {
        actor: "A. Trader",
        at: "2026-11-04T14:30:00Z",
        event: "Booked",
        id: "e1",
        status: "booked",
      },
      {
        actor: "B. Ops",
        at: "2026-11-04T15:05:00Z",
        detail: "Three accounts, pro rata.",
        event: "Allocated",
        id: "e2",
        status: "allocated",
      },
      {
        actor: "Confirmation service",
        at: "2026-11-04T18:12:00Z",
        event: "Confirmed by the counterparty",
        id: "e3",
        status: "confirmed",
      },
      {
        actor: "Settlement service",
        at: "2026-11-05T14:02:00Z",
        event: "Settled at Fedwire",
        id: "e4",
        status: "settled",
      },
    ],
    id: "T-1001",
    issuer: "US Treasury 4.125% 2036",
    par: 25_000_000,
    price: 99.84375,
    side: "Buy",
    status: "settled",
    yield: 0.04312,
  },
  {
    cusip: "3135G0X24",
    history: [
      {
        actor: "C. Trader",
        at: "2026-11-05T15:20:00Z",
        event: "Booked",
        id: "e5",
        status: "booked",
      },
      {
        actor: "B. Ops",
        at: "2026-11-05T16:01:00Z",
        event: "Allocated",
        id: "e6",
        status: "allocated",
      },
    ],
    id: "T-1002",
    issuer: "Fannie Mae 1.875% 2030",
    par: 10_000_000,
    price: 92.5,
    side: "Sell",
    status: "allocated",
    yield: 0.03961,
  },
  {
    cusip: "3137EAEP0",
    history: [
      {
        actor: "A. Trader",
        at: "2026-11-02T13:45:00Z",
        event: "Booked",
        id: "e7",
        status: "booked",
      },
      {
        actor: "Settlement service",
        at: "2026-11-03T20:00:00Z",
        detail: "The counterparty's securities were not delivered.",
        event: "Failed to settle",
        id: "e8",
        status: "failed",
      },
    ],
    id: "T-1003",
    issuer: "Freddie Mac 1.5% 2031",
    par: 5_000_000,
    price: 88.125,
    side: "Buy",
    status: "failed",
    yield: 0.04108,
  },
];

export { statusLook, trades };
export type { Trade, TradeEvent, TradeStatus };
