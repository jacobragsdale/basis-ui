/* The gallery's pictures: drawn inline as SVG, in a picture's proportions, so the gallery loads nothing from the
 * network. Each is a field of its colour with a horizon and a sun, enough to tell a landscape from a portrait. */

interface Sample {
  readonly id: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly placeholder: string;
  readonly src: string;
}

/** Where the horizon, the sun and its size sit, as shares of the picture's height, width and shorter side. */
const horizonShare = 0.62;
const sunAcross = 0.7;
const sunUp = 0.55;
const sunShare = 0.09;

/** A drawn picture of `width` by `height` in the colours given: the sky, the ground and the sun. */
function drawn(width: number, height: number, colours: readonly [string, string, string]): string {
  const [sky, ground, sun] = colours;
  const horizon = Math.floor(height * horizonShare);
  const radius = Math.floor(Math.min(width, height) * sunShare);
  const sunX = Math.floor(width * sunAcross);
  const sunY = Math.floor(horizon * sunUp);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${String(width)} ${String(height)}'><rect width='${String(width)}' height='${String(height)}' fill='${sky}'/><rect y='${String(horizon)}' width='${String(width)}' height='${String(height - horizon)}' fill='${ground}'/><circle cx='${String(sunX)}' cy='${String(sunY)}' r='${String(radius)}' fill='${sun}'/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** A sample from its id, words, size as `WIDTHxHEIGHT` and three colours. */
function sample({
  alt,
  colours,
  id,
  size,
}: {
  readonly alt: string;
  readonly colours: readonly [string, string, string];
  readonly id: string;
  readonly size: string;
}): Sample {
  const [width = 1, height = 1] = size.split("x").map(Number);
  return { alt, height, id, placeholder: colours[0], src: drawn(width, height, colours), width };
}

/** Pictures of mixed proportions, as a collection has: landscapes, portraits, a panorama and a tall scroll. */
const samples: readonly Sample[] = [
  {
    alt: "Harbour at dawn, A. Painter, 1890",
    colours: ["#c9a76a", "#4a5a6a", "#f3e2b0"],
    id: "harbour",
    size: "1600x1200",
  },
  {
    alt: "Portrait of a woman, A. Painter, 1894",
    colours: ["#3e3328", "#6b4f3a", "#d8b98c"],
    id: "portrait",
    size: "1200x1600",
  },
  {
    alt: "The bay from the hill, B. Draughtsman, 1902",
    colours: ["#7fa3c0", "#3f5f3a", "#fdf3d0"],
    id: "panorama",
    size: "2400x900",
  },
  {
    alt: "Mountain stream, C. Ink, 1750",
    colours: ["#e8e0cc", "#8a8270", "#a33a2a"],
    id: "scroll",
    size: "700x2000",
  },
  {
    alt: "Field in summer, A. Painter, 1888",
    colours: ["#a8c4d8", "#c8a43a", "#ffffff"],
    id: "field",
    size: "1500x1500",
  },
  {
    alt: "The square at night, D. Nocturne, 1911",
    colours: ["#1b2440", "#2c2a2a", "#e8c860"],
    id: "night",
    size: "1800x1300",
  },
  {
    alt: "The garden wall, A. Painter, 1899",
    colours: ["#6f8a5a", "#9a7a5a", "#f0e0c0"],
    id: "garden",
    size: "1300x1700",
  },
  {
    alt: "Snow on the lane, E. Winter, 1895",
    colours: ["#d8dde4", "#f4f6f8", "#c0c8d0"],
    id: "snow",
    size: "1700x1200",
  },
].map((entry) =>
  sample({
    ...entry,
    colours: [entry.colours[0] ?? "", entry.colours[1] ?? "", entry.colours[2] ?? ""],
  }),
);

export { drawn, samples };
export type { Sample };
