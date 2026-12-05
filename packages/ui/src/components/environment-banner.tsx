/* The banner that names the environment an app runs in, so no one mistakes a test system for production. Its colours
 * are the theme's env tokens (docs/design/theme.md, The theme). It comes as a labelled bar, loud, for production, where
 * loudness protects the user; as a stripe, a thin rule in the environment's colour with no text, for development and
 * QA, where a full bar would be the most saturated thing on every page; and as a badge, the environment's name in its
 * colour, which AppShell sets in the sidebar's header beside a stripe. */

import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

const environmentClasses = {
  dev: "bg-env-dev text-env-dev-foreground",
  prod: "bg-env-prod text-env-prod-foreground",
  qa: "bg-env-qa text-env-qa-foreground",
} as const;

const environmentNames = { dev: "Development", prod: "Production", qa: "QA" } as const;

/** Each look's classes. */
const variantClasses = {
  badge: "inline-flex w-fit shrink-0 items-center rounded-pill px-2 py-px text-xs font-medium",
  bar: "block w-full px-3 py-0.5 text-center text-xs font-medium",
  stripe: "block h-1 w-full",
} as const;

interface EnvironmentBannerProps extends Omit<ComponentProps<"output">, "children"> {
  /** The environment: `dev`, `qa` or `prod`. */
  readonly environment: keyof typeof environmentClasses;
  /** What it says after the environment's name, such as the API it calls; a stripe shows it only in its
   * tooltip on hover. */
  readonly detail?: string | undefined;
  /** `bar`, a labelled bar across the page; `stripe`, a thin rule across it in the environment's colour, with no
   * text; or `badge`, the environment's name in a small pill, for a header beside a stripe.
   * @default "bar" */
  readonly variant?: keyof typeof variantClasses | undefined;
}

/** A thin bar across the top of the page naming the environment, in its own colour: development, QA or production.
 * `variant="stripe"` draws it as a rule with no text, and `variant="badge"` as a pill with the name.
 *
 * @use AppShell shows one: a stripe, with a badge in the sidebar's header, for development and QA, and the labelled
 * bar for production. Use it alone only in a layout of the app's own, so no one takes QA for production.
 * @see AppShell
 *
 * @example
 * ```tsx
 * import { EnvironmentBanner } from "@basis/ui";
 *
 * <EnvironmentBanner environment="qa" detail="positions-api, QA cluster" />;
 * ```
 */
function EnvironmentBanner({
  environment,
  detail,
  variant = "bar",
  className,
  ...props
}: EnvironmentBannerProps): ReactElement {
  const name = environmentNames[environment];
  const text = detail === undefined ? name : `${name}: ${detail}`;
  return (
    <output
      aria-label={`${name} environment`}
      title={variant === "stripe" ? text : undefined}
      data-slot="environment-banner"
      data-variant={variant}
      className={cn(variantClasses[variant], environmentClasses[environment], className)}
      {...props}
    >
      {variant === "stripe" ? null : text}
    </output>
  );
}

export { EnvironmentBanner };
