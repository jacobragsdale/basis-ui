# Changing @basis/ui

[The design](../../docs/design.md) says how the package is built and why. [The guide](README.md) is for people building
an app.

## Add or change a component

1. Start from shadcn's Base UI version and keep its names and props. Put it in `src/components/NAME.tsx`, with any `cva`
   classes in `NAME-variants.ts`.
2. Take every colour and size from the theme's tokens in `src/styles/theme.css`. The lint checks this package as it
   checks an app.
3. Export it by name from `src/index.ts`, with its props' type.
4. Give it a doc comment that says when to use it, with one short `@example`. Agents read these in the built types.
5. Test its role, its accessible name and what it does with the keyboard. Show it on the
   showcase's `/components` page.
6. Run `vp run @basis/ui#build`, `vp check` and `vp run @basis/ui#test`.

Before adding a component, check that a real app needs it. Before removing one, check that none does.

## Release

Apps pin a version, so each change an app can see needs one.

1. Add an entry under the new version in `CHANGELOG.md`: what changed and, for anything that breaks, the old code and the
   new. Raise the version in `package.json` to match; a test compares the two.
2. Merge once CI passes, then pack the tarball from `main`.

`vp run @basis/ui#check-pack` builds twice and compares every file, so one commit always packs to the same bytes.

`vp run @basis/ui#check-install` packs the tarball, installs it in a copy of the showcase outside the workspace, and
checks, tests and builds that. It finds what the workspace hides: a file the tarball leaves out, a wrong published export
or a missing dependency. Build Parallax first.

## Copied code and generated fixtures

`src/vendor` holds small pieces of other packages, each with its licence and version. `tests/fixtures/numbers.json` comes
from `uv run tests/fixtures/generate_numbers.py`; commit both when the generator changes.
