/* PictureWall's layout: pictures in justified rows, each at its true proportions, every row but the last filling the
 * width exactly, computed from the pictures' sizes alone, so the wall is laid out before any picture loads. A row
 * closes when its pictures overflow the width at the target height, with or without its last picture, whichever
 * brings the row nearer the target. */

interface WallTile {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

interface PlacedTile {
  readonly id: string;
  /** Where the tile is in the wall's list, for its keyboard order and its place in a viewer's sequence. */
  readonly index: number;
  /** Its distance from the wall's left edge, in pixels. */
  readonly left: number;
  readonly width: number;
}

interface WallRow {
  readonly top: number;
  readonly height: number;
  readonly tiles: readonly PlacedTile[];
}

interface WallLayout {
  readonly rows: readonly WallRow[];
  readonly height: number;
}

interface WallOptions {
  /** The width the rows fill, in pixels. */
  readonly width: number;
  /** The height a row aims for; a row is shorter when its pictures are wide, taller when they are narrow. */
  readonly rowHeight: number;
  /** The space between pictures, across and down. */
  readonly gap: number;
  /** The tallest a row may be, so that one tall narrow picture alone in a row does not fill the screen. */
  readonly maxRowHeight?: number;
}

interface WallBlock {
  readonly top: number;
  readonly height: number;
  readonly rows: readonly WallRow[];
}

/** A picture's width over its height, with a square for one whose size is missing. */
function ratioOf(tile: WallTile): number {
  return tile.width > 0 && tile.height > 0 ? tile.width / tile.height : 1;
}

function sum(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}

/** A row of `tiles` from `start` at `height`, its widths in whole pixels; when `fill` is set, the last takes what
 * rounding left, so the row ends exactly at `fill`. */
function placeRow(
  tiles: readonly WallTile[],
  ratios: readonly number[],
  geometry: {
    readonly start: number;
    readonly height: number;
    readonly fill: number | null;
    readonly top: number;
    readonly gap: number;
  },
): WallRow {
  const widths = ratios.map((ratio) => Math.max(1, Math.floor(ratio * geometry.height)));
  if (geometry.fill !== null) {
    widths[widths.length - 1] = Math.max(1, geometry.fill - sum(widths.slice(0, -1)));
  }
  return {
    height: geometry.height,
    tiles: widths.map((width, offset) => ({
      id: tiles[geometry.start + offset]?.id ?? "",
      index: geometry.start + offset,
      left: sum(widths.slice(0, offset)) + offset * geometry.gap,
      width,
    })),
    top: geometry.top,
  };
}

/** How many of the open row's pictures to close it with once they overflow the width at the target height: all of
 * them, or all but the last when leaving it for the next row brings the row's height nearer the target. */
function closingCount(ratios: readonly number[], options: Required<WallOptions>): number {
  const { gap, maxRowHeight, rowHeight, width } = options;
  const total = sum(ratios);
  const room = width - gap * (ratios.length - 1);
  const last = ratios.at(-1) ?? 1;
  if (ratios.length === 1) {
    return 1;
  }
  const without = (room + gap) / (total - last);
  return without <= maxRowHeight && without - rowHeight < rowHeight - room / total
    ? ratios.length - 1
    : ratios.length;
}

/** Lays `tiles` out in justified rows. */
function layoutWall(tiles: readonly WallTile[], options: WallOptions): WallLayout {
  const settings = { maxRowHeight: options.rowHeight * 2, ...options };
  const rows: WallRow[] = [];
  let state = { open: [] as number[], start: 0, top: 0 };
  const close = (count: number, justify: boolean): void => {
    if (count === 0) {
      return;
    }
    const ratios = state.open.slice(0, count);
    const room = settings.width - settings.gap * (ratios.length - 1);
    const fitted = Math.max(1, Math.floor(room / sum(ratios)));
    const height = justify ? fitted : Math.min(settings.rowHeight, fitted);
    rows.push(
      placeRow(tiles, ratios, {
        start: state.start,
        fill: justify ? room : null,
        gap: settings.gap,
        height,
        top: state.top,
      }),
    );
    state = {
      open: state.open.slice(count),
      start: state.start + count,
      top: state.top + height + settings.gap,
    };
  };
  for (const tile of settings.width > 0 ? tiles : []) {
    state.open.push(ratioOf(tile));
    if (
      sum(state.open) * settings.rowHeight >=
      settings.width - settings.gap * (state.open.length - 1)
    ) {
      close(closingCount(state.open, settings), true);
    }
  }
  close(state.open.length, false);
  return { height: Math.max(0, state.top - settings.gap), rows };
}

/** The rows' blocks: runs of `size` rows, which the wall draws or leaves out together as they near the screen. */
function blocksOf(layout: WallLayout, size: number): WallBlock[] {
  const blocks: WallBlock[] = [];
  for (let at = 0; at < layout.rows.length; at += size) {
    const rows = layout.rows.slice(at, at + size);
    const [first] = rows;
    const last = rows.at(-1);
    if (first !== undefined && last !== undefined) {
      blocks.push({ height: last.top + last.height - first.top, rows, top: first.top });
    }
  }
  return blocks;
}

export { blocksOf, layoutWall, ratioOf };
export type { PlacedTile, WallBlock, WallLayout, WallOptions, WallRow, WallTile };
