/* The showcase's shell: AppShell, whose user menu holds mode, density and motion. */

import { AppShell } from "@basis/ui";
import type { ReactElement } from "react";

function Shell(): ReactElement {
  return <AppShell appName="Workbench" collapsible="icon" environment="dev" />;
}

export { Shell };
