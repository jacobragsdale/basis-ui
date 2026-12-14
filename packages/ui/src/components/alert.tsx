/* Alert and its parts, from shadcn's Base UI source, with the theme's status variants. Two things differ from shadcn:
 *
 * - The role follows the variant. shadcn gives every alert `role="alert"`, which a screen reader announces at once,
 *   interrupting the user; here only `destructive` and `warning` are alerts, and the rest are `status`, announced
 *   politely. `role` still overrides it.
 * - An AlertTitle names its alert: the title registers its id, and the alert points `aria-labelledby` at it, so a
 *   screen reader and a test find the alert by its title. */

import { cn } from "cn";
import { createContext, use, useId, useLayoutEffect, useState } from "react";
import type { ComponentProps, Dispatch, ReactElement, SetStateAction } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { cva } from "#vendor/cva/cva.ts";

/** Alert's look. In the `tinted` appearance, the default, the status variants sit on their status's `-subtle` tint
 * with the status colour as text, a pair the theme holds to 5.5:1, and their description takes the status colour too,
 * since muted text on a tint does not. In the `quiet` one an alert leaves the background clear,
 * and only its icon, its title and a 2 px rule along its start take the status's colours, so several on a page read
 * as notices rather than slabs. Show the status with an icon as well as the colour. */
const alertVariants = cva(
  "group/alert relative grid w-full justify-start gap-1 rounded-lg border px-3 py-2 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-(--control-md-icon)",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        success:
          "border-success-edge bg-success-subtle text-success *:data-[slot=alert-description]:text-success",
        warning:
          "border-warning-edge bg-warning-subtle text-warning *:data-[slot=alert-description]:text-warning",
        info: "border-info-edge bg-info-subtle text-info *:data-[slot=alert-description]:text-info",
        destructive:
          "border-destructive-edge bg-destructive-subtle text-destructive *:data-[slot=alert-description]:text-destructive",
      },
      appearance: {
        tinted: "",
        quiet:
          "rounded-none border-0 border-s-2 border-s-primary-rule bg-transparent py-1 ps-3 pe-0 text-foreground *:data-[slot=alert-description]:text-muted-foreground",
      },
    },
    compoundVariants: [
      {
        appearance: "quiet",
        variant: "success",
        class: "border-s-success *:[svg]:text-success *:data-[slot=alert-title]:text-success",
      },
      {
        appearance: "quiet",
        variant: "warning",
        class: "border-s-warning *:[svg]:text-warning *:data-[slot=alert-title]:text-warning",
      },
      {
        appearance: "quiet",
        variant: "info",
        class: "border-s-info *:[svg]:text-info *:data-[slot=alert-title]:text-info",
      },
      {
        appearance: "quiet",
        variant: "destructive",
        class:
          "border-s-destructive *:[svg]:text-destructive *:data-[slot=alert-title]:text-destructive",
      },
    ],
    defaultVariants: {
      variant: "default",
      appearance: "tinted",
    },
  },
);
type AlertVariant = NonNullable<VariantProps<typeof alertVariants>["variant"]>;

/** Each variant's role: an alert for what needs the user now, a status for the rest. */
const roles: Readonly<Record<AlertVariant, "alert" | "status">> = {
  default: "status",
  success: "status",
  info: "status",
  warning: "alert",
  destructive: "alert",
};

/** How an AlertTitle tells its Alert its id. */
const TitleIdContext = createContext<Dispatch<SetStateAction<string | undefined>> | undefined>(
  undefined,
);

/** A callout: an optional icon first, then an AlertTitle, an AlertDescription and an AlertAction. A status variant
 * pairs its colour with an icon, such as `CircleCheckIcon` for `success`. `appearance="quiet"` leaves the background
 * clear and uses the status colour for the icon, title and a rule along the start.
 *
 * @use For a message that stays on the page, such as a warning about late data. Give a notice beside others, or one
 * that does not block the work, `appearance="quiet"`; keep the tinted default for an error that stops it. For an API's error, use ErrorAlert; for
 * a passing message, a toast; for a confirmation, AlertDialog.
 * @see ErrorAlert, toast, AlertDialog, CircleCheckIcon
 *
 * @example
 * ```tsx
 * import { Alert, AlertDescription, AlertTitle } from "@basis/ui";
 *
 * <Alert variant="warning">
 *   <AlertTitle>Prices are stale</AlertTitle>
 *   <AlertDescription>The last price arrived at 09:30.</AlertDescription>
 * </Alert>;
 * ```
 */
function Alert({
  className,
  variant = "default",
  appearance = "tinted",
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants>): ReactElement {
  const [titleId, setTitleId] = useState<string>();
  return (
    <TitleIdContext value={setTitleId}>
      <div
        data-slot="alert"
        data-variant={variant}
        data-appearance={appearance}
        role={roles[variant ?? "default"]}
        aria-labelledby={titleId}
        className={cn(alertVariants({ appearance, variant }), className)}
        {...props}
      />
    </TitleIdContext>
  );
}

/** The alert's title, which also names it. */
function AlertTitle({ className, id, ...props }: ComponentProps<"div">): ReactElement {
  const generatedId = useId();
  const titleId = id ?? generatedId;
  const setTitleId = use(TitleIdContext);
  useLayoutEffect(() => {
    setTitleId?.(titleId);
    return (): void => {
      setTitleId?.(undefined);
    };
  }, [setTitleId, titleId]);
  return (
    <div
      data-slot="alert-title"
      id={titleId}
      className={cn(
        "font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** The alert's text, under its title. */
function AlertDescription({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm text-balance text-muted-foreground md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className,
      )}
      {...props}
    />
  );
}

/** A control in the alert's top right corner, such as a Button that dismisses it. */
function AlertAction({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div data-slot="alert-action" className={cn("absolute top-2 right-2", className)} {...props} />
  );
}

export { Alert, AlertAction, AlertDescription, AlertTitle };
