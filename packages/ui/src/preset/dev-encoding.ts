import type { IncomingMessage } from "node:http";

type Encoding = "br" | "gzip";

function encodingWeights(header: string | string[] | undefined): ReadonlyMap<string, number> {
  const raw = Array.isArray(header) ? header.join(",") : (header ?? "");
  const weights = new Map<string, number>();
  for (const entry of raw.toLowerCase().split(",")) {
    const [name = "", quality = "q=1"] = entry.trim().split(/\s*;\s*/u);
    const weight = Number(quality.replace(/^q\s*=\s*/u, ""));
    weights.set(name, weight >= 0 && weight <= 1 ? weight : 0);
  }
  return weights;
}

/** The encoding the request accepts, preferring brotli over gzip, or `undefined` when neither applies. */
function acceptedEncoding(request: IncomingMessage): Encoding | undefined {
  if (
    request.method === "HEAD" ||
    request.method === "OPTIONS" ||
    request.headers.range !== undefined
  ) {
    return undefined;
  }
  const weights = encodingWeights(request.headers["accept-encoding"]);
  const fallback = weights.get("*") ?? 0;
  const brotli = weights.get("br") ?? fallback;
  const gzip = weights.get("gzip") ?? fallback;
  if (brotli === 0 && gzip === 0) {
    return undefined;
  }
  return brotli >= gzip ? "br" : "gzip";
}

export { acceptedEncoding };
export type { Encoding };
