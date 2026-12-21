/* `useParallaxTheme()`: the attribute that gives a component's element the canvas tokens, and the reader of them. */

import type { PageState } from "#theme/page.ts";

import { usePageState } from "./context.ts";

/** The attribute the stylesheet declares the tokens by: the page's mode. */
interface ParallaxThemeAttributes {
  readonly "data-px-scheme": PageState["mode"];
}

/**
 * What a component inside `ParallaxProvider` draws with. Spread `attributes` on the component's element, and read its
 * tokens with `read(element)` in an effect that depends on `read`, which changes whenever they may have:
 *
 *   const { attributes, read } = useParallaxTheme();
 *   useEffect(() => { paint(canvas, read(canvas)); }, [read]);
 */
function useParallaxTheme(): {
  readonly attributes: ParallaxThemeAttributes;
  readonly read: PageState["read"];
} {
  const { mode, read } = usePageState();
  return { attributes: { "data-px-scheme": mode }, read };
}

export { useParallaxTheme };
export type { ParallaxThemeAttributes };
