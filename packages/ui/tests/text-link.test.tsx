// @vitest-environment happy-dom
/* TextLink, a link in text in the theme's look: the router's Link rendered through it is still the router's link,
 * with its address made from `to` and `params` and its navigation in the app, and wears the theme's look for a link,
 * which a class on the router's Link may no longer give (tests/preset-errors-classes.test.ts). */

import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Link, Outlet, createRootRoute, createRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { afterAll, afterEach, describe, expect, test } from "vite-plus/test";

import { TextLink } from "#index.ts";
import { renderApp } from "#testing/index.ts";
import { mockApi } from "#testing/mock-api.ts";

/** The look a link in text has, from the theme's tokens. */
const look = ["font-medium", "text-primary", "underline", "underline-offset-4"];

function Frame(): ReactElement {
  return (
    <main>
      <p>
        The 10-year note,{" "}
        <TextLink
          className="ml-1"
          render={<Link to="/bonds/$security" params={{ security: "US91282CRF04" }} />}
        >
          US91282CRF04
        </TextLink>
        , settles on Monday.
      </p>
      <Outlet />
    </main>
  );
}

function Bond(): ReactElement {
  return <h1>The bond&apos;s page</h1>;
}

const rootRoute = createRootRoute({ component: Frame });
const routeTree = rootRoute.addChildren([
  createRoute({ component: Bond, getParentRoute: () => rootRoute, path: "/bonds/$security" }),
  createRoute({ getParentRoute: () => rootRoute, path: "/" }),
]);

const api = await mockApi();

afterEach(cleanup);
afterAll(async () => {
  await api.close();
});

describe(TextLink, () => {
  test("renders the router's Link in the theme's look, keeping the classes that place it", async () => {
    renderApp(routeTree, "/");
    const link = await screen.findByRole("link", { name: "US91282CRF04" });
    expect(link.getAttribute("href")).toBe("/bonds/US91282CRF04");
    expect(link.className.split(" ")).toStrictEqual(expect.arrayContaining([...look, "ml-1"]));
    expect(link.dataset["slot"]).toBe("text-link");
  });

  test("goes to the page the router's Link names, in the app", async () => {
    renderApp(routeTree, "/");
    await userEvent.click(await screen.findByRole("link", { name: "US91282CRF04" }));
    expect(await screen.findByRole("heading", { name: "The bond's page" })).toBeTruthy();
  });

  test("is an <a> by its href, in the same look, for an address outside the app", () => {
    render(<TextLink href="https://example.com/prospectus.pdf">the prospectus</TextLink>);
    const link = screen.getByRole("link", { name: "the prospectus" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("https://example.com/prospectus.pdf");
    expect(link.className.split(" ")).toStrictEqual(expect.arrayContaining(look));
  });
});
