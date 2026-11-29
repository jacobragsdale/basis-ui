/* What the workbench page's tests share: the compact density, for a check that does not wait, and WCAG 2.2's target. */

/** WCAG 2.2's minimum target, in CSS pixels. */
const minimumTarget = 24;

/** Whether the element is at least 24 px across both ways. */
function isTarget(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.width >= minimumTarget && box.height >= minimumTarget;
}

/** Runs `check` with the page in the compact density, then puts the comfortable density back. */
function inCompact(check: () => void): void {
  document.documentElement.dataset["density"] = "compact";
  try {
    check();
  } finally {
    document.documentElement.dataset["density"] = "comfortable";
  }
}

export { inCompact, isTarget };
