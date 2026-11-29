/* MasterDetail on the workbench page: the blotter (blotter.tsx) in a router of its own in memory, as a page's would be,
 * its selection in the address's `selected`; one example opens with nothing selected, the other with a trade. */

import { RouterProvider } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { Demo } from "#pages/navigation-and-layout/demo.tsx";
import { Section } from "#pages/section.tsx";

import { blotterRouter } from "./blotter-router.ts";

const nothingSelected = blotterRouter();
const oneSelected = blotterRouter("?selected=T-1001", "Rates");

function MasterDetailSection(): ReactElement {
  return (
    <Section
      title="MasterDetail"
      description="A list of records beside the one selected, split by a handle, the selection kept in the page's address so it is a link and Back steps through it. Up and down move between the list's items."
    >
      <div className="flex flex-col gap-6">
        <Demo label="nothing selected">
          <div className="h-80 overflow-hidden rounded-xl border">
            <RouterProvider router={nothingSelected} />
          </div>
        </Demo>
        <Demo label="a trade selected">
          <div className="h-112 overflow-hidden rounded-xl border">
            <RouterProvider router={oneSelected} />
          </div>
        </Demo>
      </div>
    </Section>
  );
}

export { MasterDetailSection };
