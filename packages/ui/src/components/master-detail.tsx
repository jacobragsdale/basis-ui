/* MasterDetail: a resizable list beside its selected record, with roving-tabindex navigation on MasterDetailList. */

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import { useId, useLayoutEffect, useRef } from "react";
import type { ComponentProps, KeyboardEvent, ReactElement, ReactNode, RefObject } from "react";

import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./resizable.tsx";
import type { ResizableLayout, ResizeOn } from "./resizable-layout.ts";

// The panes' default sizes and limits, in percent of the component's width.
const defaultListSize = 40;
const defaultListMinimum = 20;
const defaultListMaximum = 70;
const defaultDetailMinimum = 30;

interface MasterDetailProps extends Omit<ComponentProps<"div">, "children"> {
  /** The records to select from, such as a MasterDetailList, a DataTable or a Grid. */
  readonly list: ReactNode;
  /** The selected record, such as its DescriptionList and Timeline; `empty` shows while it is null or left out. */
  readonly detail?: ReactNode;
  /** What the detail shows while nothing is selected; a line saying to select one unless set. */
  readonly empty?: ReactNode;
  /** The list's name, as its region's, such as "Trades". */
  readonly listLabel: string;
  /** The detail's name, as its region's, such as "Trade details". */
  readonly detailLabel: string;
  /** The handle's name; "Resize" and the list's name unless set. */
  readonly handleLabel?: string | undefined;
  /** The list's starting width, in percent; 40 unless set. */
  readonly listSize?: number | undefined;
  /** The list's narrowest, in percent; 20 unless set. */
  readonly listMinSize?: number | undefined;
  /** The list's widest, in percent; 70 unless set. The detail keeps at least 30 whatever it is. */
  readonly listMaxSize?: number | undefined;
  /** The sizes to start from, as `onLayoutChanged` gave them, by the panes' ids: `id` followed by `-list` and
   * `-detail`. Read once, on mount. */
  readonly defaultLayout?: ResizableLayout | undefined;
  /** Called with the new layout when the user resizes the panes: the time to store it. */
  readonly onLayoutChanged?: ((layout: ResizableLayout) => void) | undefined;
  /** `release` resizes the panes once, when a drag lets go, for a pane that holds a Grid or a Chart; `drag`, the
   * default, as the pointer moves. */
  readonly resizeOn?: ResizeOn | undefined;
}

/** The line the detail shows while nothing is selected, unless the page gives its own. */
function NothingSelected(): ReactElement {
  return (
    <p className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
      Select one to see it here.
    </p>
  );
}

/** The id given, or one React makes for the component. */
function useIdOr(given: string | undefined): string {
  const generated = useId();
  return given ?? generated;
}

/** One pane, a region named by `label`, which scrolls its content. */
function Pane({
  label,
  slot,
  children,
}: {
  readonly label: string;
  readonly slot: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section aria-label={label} data-slot={slot} className="h-full overflow-auto">
      {children}
    </section>
  );
}

/** A list of records beside the one selected, split by a handle the user drags or moves with the arrow keys.
 *
 * @use For a page where the user goes through records one at a time beside the list, such as a blotter beside a
 * trade's ticket; hold the selection with useMasterDetailSelection, so it is a link. For a record that needs the whole
 * page, link to its own route; for a quick look over the page, Sheet.
 * @see useMasterDetailSelection, ResizablePanelGroup, DataTable, DescriptionList, Timeline, Empty
 *
 * @example
 * ```tsx
 * import { MasterDetail, MasterDetailItem, MasterDetailList, useMasterDetailSelection } from "@basis/ui";
 *
 * const trades = [
 *   { id: "T-1001", issuer: "US Treasury" },
 *   { id: "T-1002", issuer: "Fannie Mae" },
 * ];
 *
 * function Blotter() {
 *   const { selected, select } = useMasterDetailSelection();
 *   const trade = trades.find((each) => each.id === selected);
 *   return (
 *     <MasterDetail
 *       listLabel="Trades"
 *       detailLabel="Trade details"
 *       list={
 *         <MasterDetailList>
 *           {trades.map((each) => (
 *             <MasterDetailItem key={each.id} selected={each.id === selected} onClick={() => select(each.id)}>
 *               {each.issuer}
 *             </MasterDetailItem>
 *           ))}
 *         </MasterDetailList>
 *       }
 *       detail={trade === undefined ? null : <p>{trade.id}</p>}
 *     />
 *   );
 * }
 *
 * <Blotter />;
 * ```
 */
function MasterDetail({
  list,
  detail,
  empty,
  listLabel,
  detailLabel,
  handleLabel,
  listSize = defaultListSize,
  listMinSize = defaultListMinimum,
  listMaxSize = defaultListMaximum,
  defaultLayout,
  onLayoutChanged,
  resizeOn,
  id: givenId,
  className,
  ...props
}: MasterDetailProps): ReactElement {
  const id = useIdOr(givenId);
  return (
    <div
      id={id}
      data-slot="master-detail"
      className={cn("flex size-full min-h-0", className)}
      {...props}
    >
      <ResizablePanelGroup
        defaultLayout={defaultLayout}
        onLayoutChanged={onLayoutChanged}
        resizeOn={resizeOn}
      >
        <ResizablePanel
          id={`${id}-list`}
          defaultSize={listSize}
          minSize={listMinSize}
          maxSize={listMaxSize}
        >
          <Pane label={listLabel} slot="master-detail-list">
            {list}
          </Pane>
        </ResizablePanel>
        <ResizableHandle withHandle aria-label={handleLabel ?? `Resize ${listLabel}`} />
        <ResizablePanel id={`${id}-detail`} minSize={defaultDetailMinimum}>
          <Pane label={detailLabel} slot="master-detail-detail">
            {detail ?? empty ?? <NothingSelected />}
          </Pane>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}

/** The items of a list that take the focus (buttons or links). */
function itemsOf(list: Element): readonly HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>("[data-slot=master-detail-item]:not(:disabled)")];
}

/** Moves the focus from the focused item to the one before or after it on the up and down arrows, and to the first or
 * last on Home and End, among the items of its list. */
function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  const list = event.currentTarget.closest("[data-slot=master-detail-list-items]");
  if (list === null) {
    return;
  }
  const items = itemsOf(list);
  const at = items.indexOf(event.currentTarget);
  const next = {
    ArrowDown: Math.min(at + 1, items.length - 1),
    ArrowUp: Math.max(at - 1, 0),
    End: items.length - 1,
    Home: 0,
  }[event.key];
  if (next === undefined || at === -1) {
    return;
  }
  event.preventDefault();
  items[next]?.focus();
}

/** Gives Tab one stop among the list's items: the current item, or the first while none is, and every other item
 * `tabIndex` -1. Kept as items come and go and the current one changes. Returns the watch. */
function watchTabStop(list: Element): MutationObserver {
  const place = (): void => {
    const items = itemsOf(list);
    const stop = items.find((item) => item.getAttribute("aria-current") === "true") ?? items[0];
    for (const item of items) {
      item.tabIndex = item === stop ? 0 : -1;
    }
  };
  place();
  const watcher = new MutationObserver(place);
  watcher.observe(list, {
    attributeFilter: ["aria-current", "disabled"],
    childList: true,
    subtree: true,
  });
  return watcher;
}

/** Keeps the list's one tab stop, before the browser paints it. */
function useOneTabStop(list: RefObject<HTMLUListElement | null>): void {
  useLayoutEffect(() => {
    const watcher = list.current === null ? null : watchTabStop(list.current);
    return (): void => {
      watcher?.disconnect();
    };
  }, [list]);
}

type MasterDetailListProps = ComponentProps<"ul">;

/** A list of records to select from, each a MasterDetailItem, which is one stop for Tab: the current item, or the
 * first while none is current. The up and down arrows, Home and End move the focus between the items. */
function MasterDetailList({ className, ...props }: MasterDetailListProps): ReactElement {
  const list = useRef<HTMLUListElement>(null);
  useOneTabStop(list);
  return useRender({
    defaultTagName: "ul",
    props: mergeProps<"ul">({ className: cn("flex flex-col", className) }, props),
    ref: list,
    state: { slot: "master-detail-list-items" },
  });
}

interface MasterDetailItemProps extends Omit<ComponentProps<"button">, "type"> {
  /** Marks it as the record the detail shows, with `aria-current` and the selection's colour. */
  readonly selected?: boolean | undefined;
  /** When set, renders a real `<a href>` so middle-click, Ctrl+click and "Open in new tab" work natively. */
  readonly href?: string | undefined;
}

const itemClasses =
  "flex min-h-target w-full flex-col items-stretch gap-1 border-b border-edge px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-disabled aria-[current=true]:bg-selection";

function handleItemKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (!event.defaultPrevented) {
    moveFocus(event);
  }
}

/** One record of a MasterDetailList: a button (or link when `href` is set) that selects it, with its lines as children. */
function MasterDetailItem({
  selected = false,
  href,
  className,
  onKeyDown,
  children,
  ...props
}: MasterDetailItemProps): ReactElement {
  return (
    <li className="flex">
      {href === undefined ? (
        <button
          type="button"
          data-slot="master-detail-item"
          aria-current={selected ? "true" : undefined}
          className={cn(itemClasses, className)}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            handleItemKeyDown(event);
          }}
          {...props}
        >
          {children}
        </button>
      ) : (
        <a
          href={href}
          data-slot="master-detail-item"
          aria-current={selected ? "true" : undefined}
          className={cn(itemClasses, className)}
          onKeyDown={handleItemKeyDown}
        >
          {children}
        </a>
      )}
    </li>
  );
}

export { MasterDetail, MasterDetailItem, MasterDetailList };
export type { MasterDetailItemProps, MasterDetailListProps, MasterDetailProps };
