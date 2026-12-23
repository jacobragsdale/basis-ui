# Showcase fixtures

Made-up answers for the showcase's API, one JSON file for each exchange, in the `basis-ui-fixture/1` format described
in `packages/ui/README.md`. `vp dev` and the tests answer requests from them.

The Arrow datasets the grids, pivots and charts load are in `data/`, each named by a fixture's `body_file`.
`overview.json` holds totals of `data/positions.arrows`, so change the two together.
