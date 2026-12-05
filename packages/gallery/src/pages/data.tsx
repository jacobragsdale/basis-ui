/* The data family, the firm's own components: DataTable, for small data whose cells hold links and buttons, at its
 * row cap, with bulk actions, of the API's pages and in its states; Board, cards in columns and lanes that move by dragging or by a menu; FilterBar, a page's filters kept in its address; SavedViews, a page's views by name;
 * EntityPicker and SecurityPicker, which search as the user types; and FileImport, which reads a CSV file and checks
 * it before anything is sent. The pickers and the saved views load through a query client, as they do inside
 * BasisApp. Each section's module is under data/, with its tests beside it. */

import { createQueryClient } from "@basis/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { BoardSection } from "./data/board.tsx";
import { DataTableBulkActionsSection } from "./data/data-table-bulk.tsx";
import { DataTableServerSection } from "./data/data-table-server.tsx";
import {
  DataTableAtItsCapSection,
  DataTableSection,
  DataTableStatesSection,
} from "./data/data-table.tsx";
import { EntityPickerSection, SecurityPickerSection } from "./data/entity-picker.tsx";
import { FileImportSection } from "./data/file-import.tsx";
import { FilterBarSection } from "./data/filter-bar.tsx";
import { SavedViewsSection } from "./data/saved-views.tsx";

/** The page's query client, which BasisApp would give an app. */
const queryClient = createQueryClient();

function Data(): ReactElement {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex flex-col gap-8">
        <DataTableSection />
        <DataTableBulkActionsSection />
        <DataTableServerSection />
        <DataTableAtItsCapSection />
        <DataTableStatesSection />
        <BoardSection />
        <FilterBarSection />
        <SavedViewsSection />
        <EntityPickerSection />
        <SecurityPickerSection />
        <FileImportSection />
      </div>
    </QueryClientProvider>
  );
}

export { Data };
