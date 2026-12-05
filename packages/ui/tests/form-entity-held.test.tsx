// @vitest-environment happy-dom
/* The item a FormEntityField shows for a value its form holds that the picker did not choose: found through `search`
 * only when the value is as long as the picker's `minLength`, as typed text is, and a lookup that fails says so under
 * the field rather than showing an empty picker. The picker itself is tested in the gallery, in a browser. */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { FormEntityField } from "#components/form-entity-field.tsx";
import type { EntityFind } from "#components/form-entity-held.ts";

interface Counterparty {
  readonly id: string;
  readonly name: string;
}

/** A handler that does nothing: the test never needs what it is told. */
function ignore(): void {
  // Nothing to record.
}

afterEach(() => {
  cleanup();
});

/** A field as `form.Field` gives it, holding `value`. */
function fieldHolding(value: string): {
  readonly handleBlur: () => void;
  readonly handleChange: (value: string) => void;
  readonly name: string;
  readonly state: {
    readonly meta: { readonly errors: []; readonly isTouched: boolean };
    readonly value: string;
  };
} {
  return {
    handleBlur: ignore,
    handleChange: ignore,
    name: "counterparty_id",
    state: { meta: { errors: [], isTouched: false }, value },
  };
}

function withQueries(children: ReactElement): ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("FormEntityField's held value", () => {
  test("is not searched for while shorter than minLength, as typed text is not", async () => {
    const search = vi.fn(async (): Promise<readonly Counterparty[]> => Promise.resolve([]));
    render(
      withQueries(
        <FormEntityField
          field={fieldHolding("N")}
          label="Counterparty"
          search={search}
          minLength={2}
          itemKey={(item) => item.id}
          itemLabel={(item) => item.name}
        />,
      ),
    );
    await screen.findByText("Counterparty");
    await vi.waitFor(() => {
      expect(screen.getByRole("combobox", { name: "Counterparty" })).toBeDefined();
    });
    expect(search).not.toHaveBeenCalled();
  });

  test("says under the field when its lookup fails", async () => {
    const find = vi.fn<EntityFind<Counterparty>>(async () =>
      Promise.reject(new Error("The service is down.")),
    );
    render(
      withQueries(
        <FormEntityField
          field={fieldHolding("cp-42")}
          label="Counterparty"
          search={async () => Promise.resolve([])}
          find={find}
          itemKey={(item) => item.id}
          itemLabel={(item) => item.name}
        />,
      ),
    );
    expect(
      await screen.findByText("The item this field holds could not be found: The service is down."),
    ).toBeDefined();
  });
});
