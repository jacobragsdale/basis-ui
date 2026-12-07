/* Safe URL parsing and archive-relative path resolution for Markdown links and images. Every URL is parsed with
 * `new URL(href, base)` so control characters inside schemes (`java\tscript:`) cannot bypass checks. Relative paths
 * are resolved against `basePath` and clamped at the archive root so `..` never escapes. */

const sentinelOrigin = "https://basis-archive.invalid";
const asciiControlMax = 0x1f;
const asciiDel = 0x7f;

/** Schemes a Markdown link allows by default. */
const defaultLinkProtocols: readonly string[] = ["http:", "https:", "mailto:"];

/** Raster image data-URL prefix allowed inline (excludes SVG and HTML data URLs). */
const safeDataImagePattern = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/=\s]+$/iu;

/** Schemes that name an external URL rather than a relative archive path. */
const hasSchemePattern = /^[A-Za-z][A-Za-z0-9+.-]*:/u;

type LinkTarget =
  | { readonly kind: "fragment"; readonly fragment: string }
  | { readonly kind: "external"; readonly href: string }
  | { readonly kind: "archive"; readonly path: string; readonly fragment: string | undefined }
  | { readonly kind: "blocked" };

type ImageTarget =
  | { readonly kind: "data"; readonly src: string }
  | { readonly kind: "archive"; readonly path: string }
  | { readonly kind: "external"; readonly src: string }
  | { readonly kind: "blocked-external"; readonly href: string }
  | { readonly kind: "blocked" };

/** Removes ASCII control characters before inspecting a URL, matching browser URL parsing. */
function stripControls(raw: string): string {
  const trimmed = raw.trim();
  let out = "";
  for (let idx = 0; idx < trimmed.length; idx += 1) {
    const code = trimmed.codePointAt(idx) ?? 0;
    if (code > asciiControlMax && code !== asciiDel) {
      out += trimmed.charAt(idx);
    }
  }
  return out;
}

/** Percent-decodes one path segment safely, returning the raw segment on malformed sequences. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Applies one decoded segment onto `stack`, clamping `..` at the archive root. */
function pushSegment(stack: string[], rawPart: string): void {
  const decoded = decodeSegment(rawPart);
  if (decoded === "..") {
    stack.pop();
  } else if (decoded !== "" && decoded !== ".") {
    stack.push(decoded);
  }
}

/** Resolves `relative` against `basePath` (such as `"skills/pdf/SKILL.md"`), clamping `..` at the archive root. */
function resolveArchivePath(basePath: string | undefined, relative: string): string | undefined {
  const clean = relative.replaceAll("\\", "/");
  const baseParts =
    basePath === undefined || clean.startsWith("/")
      ? []
      : basePath.replaceAll("\\", "/").split("/").slice(0, -1);
  const stack: string[] = [];
  for (const part of [...baseParts, ...clean.split("/")]) {
    pushSegment(stack, part);
  }
  return stack.length === 0 ? undefined : stack.join("/");
}

/** Parses `raw` safely with `new URL`, returning `undefined` on invalid URLs. */
function parseUrl(raw: string, base?: string): URL | undefined {
  try {
    return new URL(raw, base);
  } catch {
    return undefined;
  }
}

/** Classifies an explicit-scheme link against `protocols`. */
function classifyExternalLink(href: string, protocols: readonly string[] | undefined): LinkTarget {
  const parsed = parseUrl(href, sentinelOrigin);
  const allowed = new Set(
    (protocols ?? defaultLinkProtocols).map((proto) => {
      const lower = proto.toLowerCase();
      return lower.endsWith(":") ? lower : `${lower}:`;
    }),
  );
  return parsed !== undefined && allowed.has(parsed.protocol)
    ? { href: parsed.href, kind: "external" }
    : { kind: "blocked" };
}

/** Classifies a relative archive link with optional `#fragment`. */
function classifyArchiveLink(href: string, basePath: string | undefined): LinkTarget {
  const [pathPart = "", fragmentPart] = href.split("#", 2);
  const cleanPath = pathPart.split("?", 1)[0] ?? "";
  const resolved = resolveArchivePath(basePath, cleanPath);
  if (resolved === undefined) {
    return { kind: "blocked" };
  }
  return {
    fragment: fragmentPart === undefined ? undefined : decodeSegment(fragmentPart),
    kind: "archive",
    path: resolved,
  };
}

/** Classifies a Markdown link target into an in-document fragment, allowed external URL, archive path, or blocked. */
function classifyLink(
  rawHref: string,
  options: {
    readonly basePath?: string | undefined;
    readonly protocols?: readonly string[] | undefined;
  },
): LinkTarget {
  const href = stripControls(rawHref);
  if (href === "") {
    return { kind: "blocked" };
  }
  if (href.startsWith("#")) {
    return { fragment: decodeSegment(href.slice(1)), kind: "fragment" };
  }
  if (hasSchemePattern.test(href) || href.startsWith("//")) {
    return classifyExternalLink(href, options.protocols);
  }
  return classifyArchiveLink(href, options.basePath);
}

/** Classifies an external `http:`/`https:` image according to `externalImages`. */
function classifyExternalImage(src: string, externalImages: "allow" | "block"): ImageTarget {
  const parsed = parseUrl(src, sentinelOrigin);
  if (parsed === undefined || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
    return { kind: "blocked" };
  }
  return externalImages === "allow"
    ? { kind: "external", src: parsed.href }
    : { href: parsed.href, kind: "blocked-external" };
}

/** Classifies a Markdown image source: inline raster data, relative archive path, external, or blocked. */
function classifyImage(
  rawSrc: string,
  options: { readonly basePath?: string | undefined; readonly externalImages: "allow" | "block" },
): ImageTarget {
  const src = stripControls(rawSrc);
  if (src === "") {
    return { kind: "blocked" };
  }
  if (safeDataImagePattern.test(src)) {
    return { kind: "data", src };
  }
  if (hasSchemePattern.test(src) || src.startsWith("//")) {
    return classifyExternalImage(src, options.externalImages);
  }
  const cleanPath = (src.split("#", 1)[0] ?? "").split("?", 1)[0] ?? "";
  const resolved = resolveArchivePath(options.basePath, cleanPath);
  return resolved === undefined ? { kind: "blocked" } : { kind: "archive", path: resolved };
}

export { classifyImage, classifyLink, defaultLinkProtocols, resolveArchivePath };
export type { ImageTarget, LinkTarget };
