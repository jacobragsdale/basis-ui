/* The trades page's filters, kept in its address: its route validates them, and its page shows them in a FilterBar. */

import { defineFilters } from "@basis/ui";

const tradeFilters = defineFilters({
  desk: { kind: "choice", label: "Desk", options: ["Rates", "Credit", "Munis", "Agency"] },
  side: { kind: "choice", label: "Side", options: ["Buy", "Sell"] },
});

export { tradeFilters };
