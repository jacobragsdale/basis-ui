import type { Table } from "apache-arrow";
import { Column } from "./source.ts";

class Source {
  public readonly table: Table;
  readonly #columns = new Map<string, Column>();

  public constructor(table: Table) {
    this.table = table;
    for (const [index, field] of table.schema.fields.entries()) {
      const vector = table.getChildAt(index);
      if (vector === null || this.#columns.has(field.name)) {
        throw new Error(`Missing or duplicate column: ${field.name}`);
      }
      this.#columns.set(field.name, new Column(field, vector));
    }
  }

  public column(name: string): Column {
    const result = this.#columns.get(name);
    if (result === undefined) {
      throw new Error(`Unknown column: ${name}`);
    }
    return result;
  }
}

export { Source };
