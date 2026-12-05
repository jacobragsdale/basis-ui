# Agent guide

The desk UI: the screens the firm's fixed-income desks use to follow their trades, the bonds they trade and the
positions they hold, built on `@basis/ui` and `@basis/parallax`. It calls the desk API, whose document is `openapi.json`,
copied from the API's repo, `desk-api`, at v1.0.0. `vp dev` runs it in fixture mode, answered by the responses in
`fixtures/`, so it needs no API running.

## The app

- Each page is a file in `src/pages/`, with its test beside it, and a route in `src/routes.ts`: the home page, the
  bonds the desks trade, and the desks with their heads and limits.
- `fixtures/` answers every request a page makes. `fixtures/positions.json` is the positions dataset, 1,000 rows of
  Arrow in base64, whose columns the `positions` operation's description in `openapi.json` lists.
- The API sends amounts in dollars, rates as fractions (0.0425 is 4.25%) and prices per 100 of face. Pages show them by
  the display formats `openapi.json` declares for each field, through `displayFormats` in `#api/client.ts`.
