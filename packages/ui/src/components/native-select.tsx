/* NativeSelect and its parts, from shadcn's Base UI source in its nova style: the browser's own `<select>`, in Input's
 * look with a chevron, for long or simple lists where the platform's picker serves best.
 *
 * Changed from shadcn: the size is `nativeSelectVariants`, and the small size keeps the 24 px target; the chevron
 * takes its colour from the wrapper, since `shadcn/no-restyle` keeps colours off an icon; options and groups take the
 * popover's tokens where shadcn used the system colours `Canvas` and `CanvasText` as arbitrary values, and the page's
 * `color-scheme` already follows the mode. */

import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { cva } from "#vendor/cva/cva.ts";

/** A native select, at Input's height (`default`) or a step smaller (`sm`), which keeps the 24 px target in the
 * compact density. */
const nativeSelectVariants = cva(
  "w-full min-w-0 appearance-none border border-input bg-transparent shadow-inset pr-8 pl-(--control-md-inset) text-sm transition-colors outline-none select-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring disabled:pointer-events-none disabled:cursor-not-allowed aria-invalid:border-destructive aria-invalid:outline-destructive",
  {
    variants: {
      size: {
        default: "h-(--control-md-height) rounded-lg py-1",
        sm: "h-(--control-sm-height) min-h-target min-w-target rounded-md py-0",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);
type NativeSelectProps = Omit<ComponentProps<"select">, "size"> &
  VariantProps<typeof nativeSelectVariants>;

/** A native `<select>`. `className` places its wrapper; name it with a `Label` whose `htmlFor` is its `id`.
 *
 * @use For a short list of options where the browser's own control serves, such as on a touch screen. For the theme's
 * popup, or items with icons or descriptions, use Select.
 * @see Select, Field, FieldLabel, Label
 *
 * @example
 * ```tsx
 * import { NativeSelect, NativeSelectOption } from "@basis/ui";
 *
 * <NativeSelect aria-label="Currency" defaultValue="USD">
 *   <NativeSelectOption value="USD">USD</NativeSelectOption>
 *   <NativeSelectOption value="EUR">EUR</NativeSelectOption>
 * </NativeSelect>;
 * ```
 */
function NativeSelect({ className, size = "default", ...props }: NativeSelectProps): ReactElement {
  return (
    <div
      className={cn(
        "group/native-select relative w-fit has-[select:disabled]:opacity-disabled [&>svg]:text-muted-foreground",
        className,
      )}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className={nativeSelectVariants({ size })}
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-2.5 size-(--control-md-icon) -translate-y-1/2 select-none"
        data-slot="native-select-icon"
      />
    </div>
  );
}

/** One `<option>`. */
function NativeSelectOption({ className, ...props }: ComponentProps<"option">): ReactElement {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-popover text-popover-foreground", className)}
      {...props}
    />
  );
}

/** An `<optgroup>` of options under a label. */
function NativeSelectOptGroup({ className, ...props }: ComponentProps<"optgroup">): ReactElement {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-popover text-popover-foreground", className)}
      {...props}
    />
  );
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };
export type { NativeSelectProps };
