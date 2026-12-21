/* What a grid's painter keeps of each cell it drew, such as its text and its tooltip, by view row and then by data
 * column, so that a cell is looked up without writing a key and a row's cells are forgotten at once. */

/** The rows and data columns in view, as a scroll leaves them: the view rows from `first`, `count` of them, and the
 * columns, -2 for the checkboxes and -1 for the group column. */
interface InView {
  readonly first: number;
  readonly count: number;
  readonly columns: ReadonlySet<number>;
}

/** Values kept by cell: by view row, then by data column, -1 for the group column and -2 for the checkboxes. A row's
 * are forgotten at once, and looking one up writes no key. */
class CellMap<TValue> {
  readonly #rows = new Map<number, Map<number, TValue>>();

  /** The value kept for the cell at `row` and `column`. */
  public get(row: number, column: number): TValue | undefined {
    return this.#rows.get(row)?.get(column);
  }

  /** Keeps `value` for the cell at `row` and `column`. */
  public set(row: number, column: number, value: TValue): void {
    const known = this.#rows.get(row);
    const cells = known ?? new Map<number, TValue>();
    if (known === undefined) {
      this.#rows.set(row, cells);
    }
    cells.set(column, value);
  }

  /** Forgets the value of the cell at `row` and `column`. */
  public delete(row: number, column: number): void {
    const cells = this.#rows.get(row);
    if (cells?.delete(column) === true && cells.size === 0) {
      this.#rows.delete(row);
    }
  }

  /** Forgets the values of every cell of `row`. */
  public deleteRow(row: number): void {
    this.#rows.delete(row);
  }

  /** Forgets every value. */
  public clear(): void {
    this.#rows.clear();
  }

  /** Forgets the cells out of `view`. */
  public keepOnly(view: InView): void {
    for (const [row, cells] of this.#rows) {
      if (row < view.first || row >= view.first + view.count) {
        this.#rows.delete(row);
      } else {
        for (const column of cells.keys()) {
          if (!view.columns.has(column)) {
            cells.delete(column);
          }
        }
      }
    }
  }

  /** The cells kept, each as its row and column, for tests and measurement. */
  public cells(): (readonly [row: number, column: number])[] {
    return [...this.#rows].flatMap(([row, cells]) =>
      [...cells.keys()].map((column) => [row, column] as const),
    );
  }
}

export { CellMap };
export type { InView };
