/* The shell's parts on a phone, for an app whose AppShell has `phoneTabs`: below the `md` breakpoint, where the sidebar
 * would be a sheet behind a button, a tab bar across the foot of the screen holds the places a visit starts from, and
 * on any other page a bar across the top holds the way back. Both keep clear of the notch and the home indicator
 * (`env(safe-area-inset-*)`, which the app's `viewport-fit=cover` turns on). The back bar slides away while the page
 * scrolls down and comes back the moment it scrolls up, as Safari's own bars do; the tab bar stays, so where the user
 * is stays in sight. On a wider screen neither is drawn. */

import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import type { AnyRouter, RouterHistory } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { cn } from "cn";
import { ChevronLeftIcon } from "#vendor/lucide/chevron-left.tsx";

import { holdsPath, isTabPage, upTargetOf } from "./phone-tabs.ts";
import type { BackTarget, PhoneTab } from "./phone-tabs.ts";
import { useRouteEntries } from "./route-entries.ts";

/** How far down the page must scroll before the back bar slides away, in pixels: past the bar itself. */
const hideAfter = 56;
/** A few pixels either way is a finger resting, not a direction. */
const stillWithin = 4;
/** The most a tab's count shows, past which it shows this and a plus. */
const mostCounted = 99;

function usePath(): string {
  return useRouterState({ select: (state) => state.location.pathname });
}

/** The place in the history of the page shown: 0 for the first, one more for each page pushed after it, as the router
 * keeps it in the history's state. */
function useHistoryIndex(): number {
  return useRouterState({
    select: (state) => {
      const index: unknown = Reflect.get(state.location.state, "__TSR_index");
      return typeof index === "number" ? index : 0;
    },
  });
}

/** Whether a value is a history that can go back, as the router's is. */
function isHistory(value: unknown): value is Pick<RouterHistory, "back"> {
  return (
    typeof value === "object" && value !== null && typeof Reflect.get(value, "back") === "function"
  );
}

/** The page's title, as its route names it: the last of its matches' titles. */
function titleOf(router: AnyRouter, path: string): string | undefined {
  const matches = router.matchRoutes(path);
  return matches.findLast((match) => typeof match.staticData.title === "string")?.staticData.title;
}

/** The path the user was at just before the page shown, in this visit's history: the page Back returns to. */
function usePathBefore(path: string): string | undefined {
  const index = useHistoryIndex();
  // The path at each place in the history this visit has been to, so the one before can be named.
  const [visited, setVisited] = useState<Readonly<Record<number, string>>>({});
  if (visited[index] !== path) {
    setVisited({ ...visited, [index]: path });
  }
  return index > 0 ? visited[index - 1] : undefined;
}

/** Where back goes from the page shown: the page before it in the history, named by its title, when the user came
 * from one in this visit; else the page one step up. None on a tab's own page. */
function useBackTarget(tabs: readonly PhoneTab[]): BackTarget | undefined {
  const router: AnyRouter = useRouter();
  const path = usePath();
  const before = usePathBefore(path);
  const entries = useRouteEntries();
  if (isTabPage(tabs, path)) {
    return undefined;
  }
  return before === undefined
    ? upTargetOf(path, tabs, entries)
    : { label: titleOf(router, before) ?? "Back", through: "history", to: before };
}

/** Whether the page is scrolling down, past the top: the back bar then hides, and any scroll up brings it back. */
function useScrollingDown(): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = globalThis.scrollY;
    let frame = 0;
    const onScroll = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const now = globalThis.scrollY;
        if (Math.abs(now - last) > stillWithin) {
          setDown(now > last && now > hideAfter);
          last = now;
        }
      });
    };
    globalThis.addEventListener("scroll", onScroll, { passive: true });
    return (): void => {
      cancelAnimationFrame(frame);
      globalThis.removeEventListener("scroll", onScroll);
    };
  }, []);
  return down;
}

/** The back bar's state, for what sticks to the top of a page under it: `none` on a tab's page, else shown or
 * hidden. */
type PhoneBarState = "none" | "shown" | "hidden";

function barStateOf(target: BackTarget | undefined, hidden: boolean): PhoneBarState {
  if (target === undefined) {
    return "none";
  }
  return hidden ? "hidden" : "shown";
}

/** Goes back to where the user came from, or, with nowhere to go back to, up to the page one step up. */
function useBack(target: BackTarget | undefined): () => void {
  const router: unknown = useRouter();
  const navigate = useNavigate();
  return () => {
    const history: unknown =
      typeof router === "object" && router !== null ? Reflect.get(router, "history") : undefined;
    if (target?.through === "history" && isHistory(history)) {
      history.back();
    } else if (target !== undefined) {
      navigate({ to: target.to }).catch(reportError);
    }
  };
}

/** The bar across the top of a phone's page under a tab: back to where the user came from, named after that page, or
 * up a step when there is nowhere to go back to. It tells the shell whether it shows, so a sticky part of a page sits
 * under it. */
function PhoneBackBar({
  onState,
  tabs,
}: {
  readonly onState: (state: PhoneBarState) => void;
  readonly tabs: readonly PhoneTab[];
}): ReactElement | null {
  const target = useBackTarget(tabs);
  const hidden = useScrollingDown();
  const back = useBack(target);
  const state = barStateOf(target, hidden);
  useEffect(() => {
    onState(state);
  }, [onState, state]);
  if (target === undefined) {
    return null;
  }
  return (
    <div
      className={cn(
        "sticky top-0 z-raised flex items-end border-b border-border bg-background pt-safe transition-transform duration-panel ease-out motion-reduce:transition-none md:hidden",
        hidden && "translate-y-away",
      )}
      data-slot="phone-back-bar"
    >
      <button
        className="flex h-11 min-w-11 items-center gap-0.5 pr-3 pl-2 text-base text-foreground outline-none focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring active:opacity-60"
        onClick={back}
        type="button"
      >
        <ChevronLeftIcon className="size-6" />
        {target.label}
      </button>
    </div>
  );
}

/** The count on a tab, such as the works kept on Favourites. */
function TabCount({ count }: { readonly count: ReactNode }): ReactElement {
  const shown =
    typeof count === "number" && count > mostCounted ? `${String(mostCounted)}+` : count;
  return (
    <span className="absolute top-1 left-1/2 ml-2 min-w-4 rounded-full bg-primary px-1 text-center text-2xs leading-4 text-primary-foreground">
      <span className="sr-only">, </span>
      {shown}
    </span>
  );
}

/** The tab bar across the foot of a phone's screen: each tab an icon over its name, the current one lit, with the
 * shell's badge for its page, if any. Pressing the tab already lit scrolls its page back to the top, as an iPhone's
 * tab bars do. */
function PhoneTabBar({
  badges,
  tabs,
}: {
  readonly badges: Readonly<Record<string, ReactNode>> | undefined;
  readonly tabs: readonly PhoneTab[];
}): ReactElement {
  const path = usePath();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-raised border-t border-border bg-background pb-safe-1 md:hidden"
      data-slot="phone-tab-bar"
    >
      <ul className="mx-auto flex max-w-lg">
        {tabs.map((tab) => {
          const current = holdsPath(tab, path);
          const Icon = tab.icon;
          const count = badges?.[tab.to];
          return (
            <li className="flex-1" key={tab.to}>
              <Link
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex h-13 flex-col items-center justify-center gap-1 text-2xs leading-none font-medium outline-none transition-colors focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring active:opacity-60",
                  current ? "text-foreground" : "text-muted-foreground",
                )}
                onClick={() => {
                  if (path === tab.to) {
                    globalThis.scrollTo({ behavior: "smooth", top: 0 });
                  }
                }}
                to={tab.to}
              >
                <Icon aria-hidden="true" className="size-6" />
                <span>{tab.label}</span>
                {count === undefined || count === null ? null : <TabCount count={count} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export { PhoneBackBar, PhoneTabBar };
export type { PhoneBarState };
