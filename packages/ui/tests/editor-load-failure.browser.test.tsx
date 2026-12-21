/* CodeEditor and DiffEditor when Monaco does not download. A module that has loaded stays loaded, so this file, whose
 * page starts without Monaco, holds one test. */

import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import { cdp } from "vite-plus/test/browser";

import "#styles/styles.css";
import { CodeEditor, DiffEditor } from "#editor/index.ts";

/** Monaco's first load takes seconds on a loaded build agent, where Testing Library waits one. */
const monacoLoad = { timeout: 10_000 };

const failure = "The editor did not load, so this text is read-only.";

function readiness(slot: string): (string | undefined)[] {
  return [...document.querySelectorAll<HTMLElement>(`[data-slot="${slot}"]`)].map(
    ({ dataset }) => dataset["ready"],
  );
}

test("an editor whose Monaco did not download shows its text, and loads when asked or mounted again", async () => {
  const user = userEvent.setup();
  await cdp().send("Network.enable");
  await cdp().send("Network.setBlockedURLs", { urls: ["*features/register.all*"] });
  const page = render(
    <>
      <CodeEditor value={"desk: rates\nlimit: 50"} language="yaml" label="desk.yaml" />
      <DiffEditor original="limit 50" modified="limit 100" />
    </>,
  );
  await waitFor(() => {
    expect(screen.getAllByRole("alert", { name: failure })).toHaveLength(2);
  }, monacoLoad);
  expect(screen.getByRole("figure", { name: "desk.yaml" }).textContent).toBe(
    "desk: rates\nlimit: 50",
  );
  expect(screen.getByRole("figure", { name: "Original" }).textContent).toBe("limit 50");
  expect(screen.getByRole("figure", { name: "Modified" }).textContent).toBe("limit 100");

  // Asked while Monaco is still out of reach, it says so again.
  const [retryCode] = screen.getAllByRole("button", { name: "Try again" });
  await user.click(retryCode ?? document.body);
  await waitFor(() => {
    expect(screen.getAllByRole("alert", { name: failure })).toHaveLength(2);
  }, monacoLoad);

  await cdp().send("Network.setBlockedURLs", { urls: [] });
  const [retry] = screen.getAllByRole("button", { name: "Try again" });
  await user.click(retry ?? document.body);
  await waitFor(() => {
    expect(readiness("code-editor")).toStrictEqual(["true"]);
  }, monacoLoad);
  expect(readiness("diff-editor")).toStrictEqual(["false"]);

  page.unmount();
  render(<DiffEditor original="limit 50" modified="limit 100" />);
  await waitFor(() => {
    expect(readiness("diff-editor")).toStrictEqual(["true"]);
  }, monacoLoad);
  expect(screen.queryByRole("alert", { name: failure })).toBeNull();
});
