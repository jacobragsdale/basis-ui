/* The browser tab's title, which AppShell keeps to the page shown: the Page's dynamic breadcrumb (such as a bond's
 * CUSIP) or the route's `staticData` title, then the app's name, as "912828YV6 · Workbench", prefixed with "[DEV]" or
 * "[QA]" in non-production environments so browser tabs and taskbar previews stay distinguishable. */

import { useMatches } from "@tanstack/react-router";
import { useEffect } from "react";

type TitleEnvironment = "dev" | "qa" | "prod" | undefined;

const envPrefix: Readonly<Record<"dev" | "qa", string>> = { dev: "[DEV] ", qa: "[QA] " };

/** The tab's title for a page titled `page`, in the app named `app`, with an optional non-prod environment prefix. */
function documentTitle(
  page: string | undefined,
  app: string,
  environment?: TitleEnvironment,
): string {
  const base = page === undefined || page === "" ? app : `${page} · ${app}`;
  const prefix = environment === "dev" || environment === "qa" ? envPrefix[environment] : "";
  return `${prefix}${base}`;
}

/** Keeps `document.title` to the page shown (preferring the page's dynamic `crumb` over the route's static title),
 * while the component that calls it is mounted. */
function useDocumentTitle(appName: string, crumb?: string, environment?: TitleEnvironment): void {
  const routeTitle = useMatches({ select: (matches) => matches.at(-1)?.staticData.title });
  const page = crumb ?? routeTitle;
  useEffect(() => {
    document.title = documentTitle(page, appName, environment);
  }, [page, appName, environment]);
}

export { documentTitle, useDocumentTitle };
