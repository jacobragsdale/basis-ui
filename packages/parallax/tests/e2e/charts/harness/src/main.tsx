/* The end-to-end harness: the React chart's pages, which the Playwright specs beside it drive. `?page=` picks the
 * page (`charts`, `technical`, `breakdowns` or `fixed-income`), `?theme=` the mode (`light` or `dark`), `?ui=` one of
 * @basis/ui's `themeNames`, Ink by default. The charts draw in parallax's basis theme, the one every app has. */

import { themeNames } from "@basis/ui";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { basisTheme, ParallaxProvider } from "#index.ts";

import { Page } from "./page.tsx";

/** Starts the engine's real worker, from the package's source. */
function startParallax(): Worker {
  return new Worker(new URL("../../../../../src/worker.ts", import.meta.url), {
    name: "parallax",
    type: "module",
  });
}

const search = new URLSearchParams(globalThis.location.search);
const scheme = search.get("theme") === "dark" ? "dark" : "light";
// @basis/ui's mode is the `dark` class on the root, as its preferences set it.
document.documentElement.classList.toggle("dark", scheme === "dark");
// @basis/ui's theme, as `?ui=NAME` names it.
document.documentElement.dataset["theme"] =
  themeNames.find((name) => name === search.get("ui")) ?? themeNames[0];

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("The harness's index.html has no #root element.");
}
createRoot(root).render(
  <StrictMode>
    <ParallaxProvider worker={startParallax} prewarm theme={basisTheme} scheme={scheme}>
      <Page name={search.get("page")} />
    </ParallaxProvider>
  </StrictMode>,
);
