# Showcase fixtures

Made-up answers for the showcase's API, one JSON file for each exchange, in the format
`@basis/ui/fixture-record.schema.json` describes. `vp dev` and the tests answer requests from them.

The Arrow datasets the grids, pivots and charts load are in `data/`, each named by a fixture's `body_file`.
`overview.json` holds totals of `data/positions.arrows`, so change the two together.
