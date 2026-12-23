/* Tabs and their parts, from Jacob's ui, which matches shadcn's Base UI source. Its `dark:` classes give way to
 * tokens that hold in both modes: an inactive trigger is `muted-foreground`, which the theme holds to 5.5:1, and the
 * active one sits on the background with a border, which reads as raised on the muted track in either mode. Its
 * arbitrary heights, ring width and underline offset are on the theme's scales, and a trigger keeps the 24 px target
 * in the compact density. Base UI moves between the triggers with the arrow keys. */

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cn } from "cn";
import { Activity } from "react";
import type { ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { cva } from "#vendor/cva/cva.ts";

/** TabsList's look: `default` sets the triggers on a muted track, `line` underlines the active one. */
const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-1 text-muted-foreground group-data-[orientation=horizontal]/tabs:min-h-8 group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "w-full justify-start gap-6 border-b border-border bg-transparent p-0 in-data-[slot=page-tabs]:border-b-0",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
/** Tabs' props: Base UI's, whose `value`, `defaultValue` and `onValueChange` take any value, declared here to take
 * `TValue`, each tab's value, or `null` for no tab open. */
type TabsProps<TValue extends string = string> = Omit<
  TabsPrimitive.Root.Props,
  "value" | "defaultValue" | "onValueChange"
> & {
  /** The open tab's value, while the app holds it; `null` opens none. */
  readonly value?: TValue | null | undefined;
  /** The tab open as it mounts, while Tabs holds which is open; the first unless set. */
  readonly defaultValue?: TValue | null | undefined;
  /** Called with the tab opened, or `null` when Tabs opens none since no tab it could open is left. */
  readonly onValueChange?:
    | ((value: TValue | null, eventDetails: TabsPrimitive.Root.ChangeEventDetails) => void)
    | undefined;
};

/** TabsTrigger's props: Base UI's tab, whose `value` is the `TValue` of the panel it opens. */
type TabsTriggerProps<TValue extends string = string> = Omit<TabsPrimitive.Tab.Props, "value"> & {
  /** The value of the panel it opens, which Tabs' `value` names while it is open. */
  readonly value: TValue;
};

/** TabsContent's props: Base UI's panel, whose `value` is the `TValue` of the tab that opens it. */
type TabsContentProps<TValue extends string = string> = Omit<TabsPrimitive.Panel.Props, "value"> & {
  /** The value of the tab that opens it. */
  readonly value: TValue;
};

/** A set of panels shown one at a time, horizontal by default. `defaultValue` or `value` names the open tab, and
 * `onValueChange` hands back the same type, so tabs typed `"summary" | "history"` give one of them.
 *
 * @use For panels of one subject shown one at a time, such as a security's summary, cash flows and history. For the
 * app's pages, use routes; for a choice that changes one view, ToggleGroup.
 * @see ToggleGroup, Card
 *
 * @controls
 * - tablist "{label}": the triggers, named by TabsList's `aria-label` when it has one.
 * - tab "{tab}": each TabsTrigger, named by its text; the shown one is `aria-selected`.
 * - tabpanel "{tab}": the shown TabsContent, named by its tab.
 *
 * @example
 * ```tsx
 * import { Tabs, TabsContent, TabsList, TabsTrigger } from "@basis/ui";
 *
 * <Tabs defaultValue="positions">
 *   <TabsList>
 *     <TabsTrigger value="positions">Positions</TabsTrigger>
 *     <TabsTrigger value="trades">Trades</TabsTrigger>
 *   </TabsList>
 *   <TabsContent value="positions">42 positions</TabsContent>
 *   <TabsContent value="trades">7 trades today</TabsContent>
 * </Tabs>;
 * ```
 */
function Tabs<TValue extends string>({
  className,
  orientation = "horizontal",
  ...props
}: TabsProps<TValue>): ReactElement {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      orientation={orientation}
      className={cn("group/tabs flex gap-2 data-[orientation=horizontal]:flex-col", className)}
      {...props}
    />
  );
}

/** The row of triggers, a tablist. `variant="line"` underlines the active trigger instead of raising it. */
function TabsList({
  className,
  variant = "default",
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>): ReactElement {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

/** A tab, named by its text, that opens the panel with the same `value`. */
function TabsTrigger<TValue extends string>({
  className,
  ...props
}: TabsTriggerProps<TValue>): ReactElement {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex min-h-target min-w-target flex-auto items-center justify-center gap-(--control-md-gap) self-stretch rounded-md border border-transparent px-(--control-sm-inset) py-1 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start group-data-[variant=line]/tabs-list:flex-none group-data-[variant=line]/tabs-list:px-0 hover:text-foreground focus-visible:border-ring focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-disabled has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 aria-disabled:pointer-events-none aria-disabled:opacity-disabled group-data-[variant=default]/tabs-list:data-active:shadow-sm group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--control-md-icon)",
        "data-active:border-border data-active:bg-background data-active:text-foreground",
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:border-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent",
        "after:pointer-events-none after:absolute after:opacity-0 after:transition-opacity group-data-[orientation=horizontal]/tabs:after:inset-x-0 group-data-[orientation=horizontal]/tabs:after:-bottom-px group-data-[orientation=horizontal]/tabs:after:h-0 group-data-[orientation=horizontal]/tabs:after:border-t-2 group-data-[orientation=horizontal]/tabs:after:border-primary-rule group-data-[orientation=vertical]/tabs:after:inset-y-0 group-data-[orientation=vertical]/tabs:after:-start-px group-data-[orientation=vertical]/tabs:after:w-0 group-data-[orientation=vertical]/tabs:after:border-s-2 group-data-[orientation=vertical]/tabs:after:border-primary-rule group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className,
      )}
      {...props}
    />
  );
}

/** The panel a trigger opens, a tabpanel named by its trigger. With `keepMounted`, wraps its children in React's
 * `Activity` so a hidden tab preserves state while pausing its effects and deferring background updates. */
function TabsContent<TValue extends string>({
  children,
  className,
  keepMounted,
  render,
  ...props
}: TabsContentProps<TValue>): ReactElement {
  const panelClass = cn("flex-1 text-sm outline-none", className);
  if (keepMounted === true && render === undefined) {
    return (
      <TabsPrimitive.Panel
        data-slot="tabs-content"
        keepMounted
        className={panelClass}
        render={(panelProps, state) => (
          <div {...panelProps}>
            <Activity mode={state.hidden ? "hidden" : "visible"}>{children}</Activity>
          </div>
        )}
        {...props}
      />
    );
  }
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      keepMounted={keepMounted}
      render={render}
      className={panelClass}
      {...props}
    >
      {children}
    </TabsPrimitive.Panel>
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
export type { TabsContentProps, TabsProps, TabsTriggerProps };
