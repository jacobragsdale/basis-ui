/* An entity chosen in a form: EntityPicker bound to a TanStack Form field, as FormSecurityField binds SecurityPicker,
 * holding the value a generated schema declares, such as an issuer's id, rather than the item the search found. */

import type { ReactElement, ReactNode } from "react";

import type { EntitySearch } from "./entity-search.ts";
import { EntityPicker } from "./entity-picker.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field.tsx";
import { useHeldEntity, withLookupError } from "./form-entity-held.ts";
import type { EntityFind } from "./form-entity-held.ts";
import { hold, holdEmpty, useFieldParts } from "./form-field-parts.ts";
import type { FieldBinding, FormFieldProps } from "./form-field-parts.ts";

/** What FormEntityField takes of EntityPicker, and how it holds and finds an item. */
interface EntityFieldProps<TItem> {
  /** Finds the items matching the typed text; pass `signal` on to the request. */
  readonly search: EntitySearch<TItem>;
  /** An item's stable id. */
  readonly itemKey: (item: TItem) => string;
  /** An item as text, in the input once chosen and in the list. */
  readonly itemLabel: (item: TItem) => string;
  /** What the field holds for a chosen item, such as its id; `itemKey` unless set. */
  readonly itemValue?: ((item: TItem) => string) | undefined;
  /** Finds the item for a value the field holds that the picker did not choose, as an edit form opens on one, such as
   * the generated client's get by id; unless set, `search` is called with the value, and the result whose
   * `itemValue` it is shows. */
  readonly find?: EntityFind<TItem> | undefined;
  /** What a result shows in the list; its label unless set. */
  readonly renderItem?: ((item: TItem) => ReactNode) | undefined;
  /** The input's text while it is empty, such as "Search counterparties". */
  readonly placeholder?: string | undefined;
  /** The fewest characters the picker searches for, such as 2 for an API that refuses shorter text, saying "Type at
   * least 2 characters to search." until then; 1 unless set. */
  readonly minLength?: number | undefined;
}

/** FormEntityField's props: a field that holds an item's value, `""` while none is chosen unless it says `optional` or
 * `nullable`. */
type FormEntityFieldProps<TItem> = FormFieldProps & FieldBinding<string> & EntityFieldProps<TItem>;

/** An entity an API searches for, such as a counterparty or an issuer, held as the value `itemValue` gives, `""` while
 * none is chosen unless it is `optional` or `nullable`. The picker shows the form's value: an edit form opened on a
 * value finds its item through `find` or `search`, and `form.reset()` empties it. A lookup that fails says so under
 * the field.
 *
 * @use For the counterparty, issuer or account of a form on TanStack Form. For a security by its identifier, use
 * FormSecurityField; outside a form, EntityPicker.
 * @see EntityPicker, FormSecurityField, FormSelectField
 *
 * @example
 * ```tsx
 * import { FormEntityField } from "@basis/ui";
 *
 * interface Counterparty {
 *   readonly id: string;
 *   readonly name: string;
 * }
 *
 * // In a page, the field is `form.Field`'s render argument.
 * const field = {
 *   handleBlur: () => undefined,
 *   handleChange: (_value: string) => undefined,
 *   name: "counterparty_id",
 *   state: { meta: { errors: [], isTouched: false }, value: "" },
 * };
 *
 * <FormEntityField
 *   field={field}
 *   label="Counterparty"
 *   search={async () => Promise.resolve<readonly Counterparty[]>([])}
 *   itemKey={(counterparty) => counterparty.id}
 *   itemLabel={(counterparty) => counterparty.name}
 * />;
 * ```
 */
function FormEntityField<TItem>({
  label,
  description,
  id,
  size,
  search,
  itemKey,
  itemLabel,
  itemValue = itemKey,
  find,
  renderItem,
  placeholder,
  minLength,
  ...binding
}: FormEntityFieldProps<TItem>): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const lookup = { find, itemValue, minLength: minLength ?? 1, search };
  const held = useHeldEntity(lookup, binding.field.state.value);
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <EntityPicker
        id={parts.id}
        size={size}
        search={search}
        itemKey={itemKey}
        itemLabel={itemLabel}
        renderItem={renderItem}
        placeholder={placeholder}
        minLength={minLength}
        value={held.item}
        onValueChange={(item) => {
          held.choose(item);
          if (item === null) {
            holdEmpty(binding, "");
          } else {
            hold(binding, itemValue(item));
          }
          binding.field.handleBlur();
        }}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      {description === undefined ? null : (
        <FieldDescription id={`${parts.id}-description`}>{description}</FieldDescription>
      )}
      <FieldError id={`${parts.id}-error`} errors={withLookupError(parts.errors, held.error)} />
    </Field>
  );
}

export { FormEntityField };
export type { FormEntityFieldProps };
