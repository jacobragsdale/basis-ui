/* The bonds page's filters, kept in its address. */

import { defineFilters } from "@basis/ui";

const bondFilters = defineFilters({
  sector: {
    kind: "choice",
    label: "Sector",
    options: ["Treasury", "Agency", "Corporate", "Municipal"],
  },
});

export { bondFilters };
