/* Focus helpers for form validation: jump to a named field or to the first invalid control on submit. */

/** Moves focus to the control matching `name` (by `id` or `[name="..."]`) and scrolls it into view. */
function focusField(name: string): boolean {
  const byId = document.querySelector<HTMLElement>(`#${CSS.escape(name)}`);
  const target = byId ?? document.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"]`);
  if (target === null) {
    return false;
  }
  target.scrollIntoView({ block: "center" });
  target.focus();
  return true;
}

/** Moves focus to the first element marked `aria-invalid="true"` inside `container` (or `document`). Returns `true`
 * when an invalid control was found and focused. */
function focusFirstInvalidField(container: ParentNode = document): boolean {
  const first = container.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (first === null) {
    return false;
  }
  first.scrollIntoView({ block: "center" });
  first.focus();
  return true;
}

export { focusField, focusFirstInvalidField };
