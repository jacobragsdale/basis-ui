/* Breadcrumb, Pagination and TextLink on the navigation and layout page, with plain links and with a stand-in for a
 * router's link component, which renders an `<a>` of its own as TanStack Router's `Link` does. */

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  DescriptionList,
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  TextLink,
} from "@basis/ui";
import { useState } from "react";
import type { ComponentProps, ReactElement } from "react";

import { Section } from "#pages/section.tsx";
import { focused } from "#pages/shot.ts";

import { Demo } from "./demo.tsx";

/** A stand-in for a router's link component, which renders an `<a>` of its own. */
function RouterLink({
  to,
  children,
  ...props
}: ComponentProps<"a"> & { readonly to: string }): ReactElement {
  return (
    <a href={`#${to}`} data-router="true" {...props}>
      {children}
    </a>
  );
}

/** The trail from the desks to one bond's page, with the middle left out. */
function DeskBreadcrumb(): ReactElement {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#home">Home</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink render={<RouterLink to="desks" />}>Desks</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbEllipsis />
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href="#rates">Rates</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator>/</BreadcrumbSeparator>
        <BreadcrumbItem>
          <BreadcrumbPage>10-year note</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Page 2 of a ten-page blotter, the later pages left out. */
function BlotterPagination(): ReactElement {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="#page-1" />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="#page-1">1</PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="#page-2" isActive>
            2
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationLink render={<RouterLink to="page-3" />}>3</PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationEllipsis />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink href="#page-10">10</PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext href="#page-3" />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

/** The first of a ten-page blotter's pages, through the router's link: Previous is disabled, so it goes nowhere and is
 * not a stop for Tab. */
function FirstPagePagination(): ReactElement {
  return (
    <Pagination aria-label="pagination, first page">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious disabled render={<RouterLink to="page-0" />} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink render={<RouterLink to="page-1" />} isActive>
            1
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext render={<RouterLink to="page-2" />} />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

/** Three pages the component holds, stepped by buttons, opening at the last, so Next is disabled. */
function HeldPagination(): ReactElement {
  const last = 3;
  const [page, setPage] = useState(last);
  return (
    <Pagination aria-label="pagination, held by the page">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            disabled={page === 1}
            onClick={() => {
              setPage(page - 1);
            }}
          />
        </PaginationItem>
        <PaginationItem>
          <span className="px-2 text-sm tabular-nums">{`Page ${String(page)} of ${String(last)}`}</span>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext
            disabled={page === last}
            onClick={() => {
              setPage(page + 1);
            }}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

/** Links in text: one in a sentence, one in a description list's value, one through the router's link. */
function BondLinks(): ReactElement {
  return (
    <>
      <p className="max-w-xl text-sm">
        The desk rolled into the{" "}
        <TextLink href="#bonds/US91282CRF04" {...focused}>
          10-year note
        </TextLink>{" "}
        after the auction, and its hedges follow on the curves page.
      </p>
      <DescriptionList
        aria-label="Trade"
        className="max-w-md"
        items={[
          {
            description: <TextLink href="#bonds/91282CRF0">91282CRF0</TextLink>,
            term: "CUSIP",
          },
          { description: "Rates", term: "Desk" },
        ]}
      />
      <p className="text-sm">
        <TextLink render={<RouterLink to="bonds/US912810UE63" />}>US912810UE63</TextLink>
      </p>
    </>
  );
}

function BreadcrumbSection(): ReactElement {
  return (
    <Section
      title="Breadcrumb"
      description="The trail of links to the current page. A link takes render for the router's link."
    >
      <Demo label="links, an ellipsis, a custom separator and the current page">
        <DeskBreadcrumb />
      </Demo>
    </Section>
  );
}

function PaginationSection(): ReactElement {
  return (
    <Section
      title="Pagination"
      description="Links to the pages of a long list, drawn as ButtonLinks; the current page is outlined. Previous and Next are disabled at the ends: a link then goes nowhere and leaves the tab order, and a button, for pages the page holds, keeps its focus."
    >
      <Demo label="page 2 of 10">
        <BlotterPagination />
      </Demo>
      <Demo label="the first page, through the router's link">
        <FirstPagePagination />
      </Demo>
      <Demo label="buttons, at the last page">
        <HeldPagination />
      </Demo>
    </Section>
  );
}

function TextLinkSection(): ReactElement {
  return (
    <Section
      title="TextLink"
      description="A link in text, such as a CUSIP in a table's cell, in the theme's look for one: the primary colour, underlined. It takes render for the router's link."
    >
      <Demo label="in a sentence, focused; in a description list; through the router's link">
        <BondLinks />
      </Demo>
    </Section>
  );
}

export {
  BlotterPagination,
  FirstPagePagination,
  HeldPagination,
  BondLinks,
  BreadcrumbSection,
  DeskBreadcrumb,
  PaginationSection,
  TextLinkSection,
};
