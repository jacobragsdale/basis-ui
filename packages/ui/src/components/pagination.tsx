/* Pagination and its parts, from shadcn's Base UI source. shadcn draws a page link as a Button rendering an `<a>`,
 * which keeps the button role; here it is a ButtonLink, which stays a link and takes `render` for the router's link
 * component, as in `<PaginationLink render={<Link to="/trades" search={{ page: 2 }} />}>2</PaginationLink>`. The
 * previous and next links lose shadcn's `pl-1.5!` and `pr-1.5!`, which would restyle the ButtonLink past
 * `shadcn/no-restyle`; their icons' `data-icon` sets that side's padding instead. `<nav>` drops shadcn's redundant
 * `role="navigation"`, and right-to-left flipping is left out, as @basis/ui does throughout.
 *
 * The previous and next links take `disabled`, at the first page and the last, which shadcn's lack. A disabled link
 * drops its address and the router's link, so it is not a stop for Tab and goes nowhere, and keeps the link role with
 * `aria-disabled="true"`, so a screen reader still finds it and hears that it is unavailable. Given `onClick` and
 * neither `href` nor `render`, one is a button, for a page the app holds rather than the address, which stays a stop
 * for Tab while disabled, so pressing through to the last page keeps the focus, and drops its click. Both look
 * disabled through Button's `aria-disabled` classes.
 *
 * PaginationLink takes Button's `size`, so it imports Button's classes as `paginationLinkVariants`: `@shadcn/lint`
 * finds a component's variants by its name followed by `Variants`, so `shadcn/no-restyle`'s errors list the sizes. */

import type { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";
import { ChevronLeftIcon } from "#vendor/lucide/chevron-left.tsx";
import { ChevronRightIcon } from "#vendor/lucide/chevron-right.tsx";
import { EllipsisIcon } from "#vendor/lucide/ellipsis.tsx";

import { ButtonLink } from "./button-link.ts";
// oxlint-disable-next-line typescript/consistent-type-imports -- `@shadcn/lint` reads no type-only import, and this value import is how its errors on PaginationLink list Button's sizes.
import { buttonVariants as paginationLinkVariants } from "./button-variants.ts";

/** The pages' links: a navigation landmark named "pagination".
 *
 * @use For links between the pages of a list that the API pages, outside a DataTable. A DataTable of the API's pages
 * takes `serverPages`, with its own Previous and Next; DataTable pages its own rows, and parallax's Grid scrolls its
 * rows instead. Keep the page in the address with `pageSearchSchema` and give each link the router's `Link`.
 * @see DataTable, ButtonLink, Grid, pageSearchSchema, usePageSearch
 *
 * @controls
 * - navigation "pagination": the links, a navigation landmark.
 * - link "Go to previous page": PaginationPrevious; PaginationNext is "Go to next page".
 * - link "{page}": each PaginationLink, named by its text; the current one has `aria-current="page"`.
 *
 * @example
 * ```tsx
 * import {
 *   Pagination,
 *   PaginationContent,
 *   PaginationItem,
 *   PaginationLink,
 *   PaginationNext,
 *   PaginationPrevious,
 * } from "@basis/ui";
 *
 * <Pagination>
 *   <PaginationContent>
 *     <PaginationItem>
 *       <PaginationPrevious href="?page=1" />
 *     </PaginationItem>
 *     <PaginationItem>
 *       <PaginationLink href="?page=1">1</PaginationLink>
 *     </PaginationItem>
 *     <PaginationItem>
 *       <PaginationLink href="?page=2" isActive>
 *         2
 *       </PaginationLink>
 *     </PaginationItem>
 *     <PaginationItem>
 *       <PaginationNext href="?page=3" disabled />
 *     </PaginationItem>
 *   </PaginationContent>
 * </Pagination>;
 * ```
 */
function Pagination({ className, ...props }: ComponentProps<"nav">): ReactElement {
  return (
    <nav
      aria-label="pagination"
      data-slot="pagination"
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  );
}

/** The row of the pagination's items. */
function PaginationContent({ className, ...props }: ComponentProps<"ul">): ReactElement {
  return (
    <ul
      data-slot="pagination-content"
      className={cn("flex items-center gap-0.5", className)}
      {...props}
    />
  );
}

/** One item of the pagination: a link, the previous or next link, or an ellipsis. */
function PaginationItem(props: ComponentProps<"li">): ReactElement {
  return <li data-slot="pagination-item" {...props} />;
}

type PaginationLinkProps = useRender.ComponentProps<"a"> & {
  /** Whether the link is to the page shown, which it marks with `aria-current="page"` and the outline look. */
  readonly isActive?: boolean;
  /** Button's size; `icon` by default, a square for a page number. */
  readonly size?: VariantProps<typeof paginationLinkVariants>["size"];
};

/** A link to one page, drawn as a ghost ButtonLink, or an outline one for the page shown. */
function PaginationLink({
  isActive = false,
  size = "icon",
  ...props
}: PaginationLinkProps): ReactElement {
  return (
    <ButtonLink
      aria-current={isActive ? "page" : undefined}
      data-active={isActive}
      variant={isActive ? "outline" : "ghost"}
      size={size}
      {...props}
    />
  );
}

/** The previous or next link's props. */
type PaginationStepProps = PaginationLinkProps & {
  /** The link's text beside its arrow: "Previous" or "Next" unless set. */
  readonly text?: string;
  /** Whether there is no page that way, as at the first page or the last: a link drops its address and its stop for
   * Tab and is `aria-disabled`; a button keeps its stop, is `aria-disabled` and drops its click. No unless set. */
  readonly disabled?: boolean | undefined;
};

/** A step's props: given neither `href` nor `render`, a button, for a page the app holds, which keeps its focus while
 * disabled and drops its click, so a page that drops its `onClick` at the last page keeps the focus there too;
 * otherwise a link, which while disabled has no address, the router's link dropped, and keeps the link role. Either is
 * `aria-disabled` while disabled. */
function stepProps(
  props: PaginationLinkProps,
  label: string,
  disabled: boolean,
): PaginationLinkProps {
  if (props.href === undefined && props.render === undefined) {
    return {
      ...props,
      "aria-disabled": disabled ? true : undefined,
      onClick: disabled ? undefined : props.onClick,
      render: <button type="button" aria-label={label} />,
    };
  }
  if (!disabled) {
    return props;
  }
  return {
    ...props,
    "aria-disabled": true,
    href: undefined,
    onClick: undefined,
    render: undefined,
    role: "link",
  };
}

/** The link to the previous page, named "Go to previous page", or `disabled` at the first page. Its text shows from the
 * `sm` breakpoint up. */
function PaginationPrevious({
  text = "Previous",
  disabled = false,
  ...props
}: PaginationStepProps): ReactElement {
  return (
    <PaginationLink
      aria-label="Go to previous page"
      size="default"
      {...stepProps(props, "Go to previous page", disabled)}
    >
      <ChevronLeftIcon data-icon="inline-start" />
      <span className="hidden sm:block">{text}</span>
    </PaginationLink>
  );
}

/** The link to the next page, named "Go to next page", or `disabled` at the last page. Its text shows from the `sm`
 * breakpoint up. */
function PaginationNext({
  text = "Next",
  disabled = false,
  ...props
}: PaginationStepProps): ReactElement {
  return (
    <PaginationLink
      aria-label="Go to next page"
      size="default"
      {...stepProps(props, "Go to next page", disabled)}
    >
      <span className="hidden sm:block">{text}</span>
      <ChevronRightIcon data-icon="inline-end" />
    </PaginationLink>
  );
}

/** Stands for the pages left out between two links. Assistive technology skips it. */
function PaginationEllipsis({ className, ...props }: ComponentProps<"span">): ReactElement {
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn(
        "flex size-8 items-center justify-center [&_svg:not([class*='size-'])]:size-(--control-md-icon)",
        className,
      )}
      {...props}
    >
      <EllipsisIcon />
      <span className="sr-only">More pages</span>
    </span>
  );
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
};
