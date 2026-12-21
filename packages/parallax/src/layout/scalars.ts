/* The values a layout is made of. */

import { z } from "zod";

/** A column's name. */
const name = z.string();
/** A count or an index, from 0. */
const count = z.int().nonnegative();
// The engine's bound, as the Rust types state it.
const maxWidth = 4_294_967_295;
/** A column's width in CSS pixels. */
const width = z.int().min(0).max(maxWidth);
/** A JSON scalar: filter operands and group-path values. */
const scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** The filter operators. */
const filterOps = [
  "eq",
  "ne",
  "lt",
  "le",
  "gt",
  "ge",
  "in",
  "not_in",
  "is_null",
  "is_not_null",
  "contains",
  "not_contains",
  "starts_with",
  "ends_with",
] as const;

/** A filter operator. */
type FilterOp = (typeof filterOps)[number];

export { count, filterOps, name, scalar, width };
export type { FilterOp };
