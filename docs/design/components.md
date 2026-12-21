# Components

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## Components

`@basis/ui` ships its components, and apps import them. shadcn's usual model copies each component's source into the
app, which suits a team that wants to own every line, but across the firm's repos it means as many copies drifting
apart, and a fix that reaches none of them. Here a fix or a new variant lands once and reaches every app through `vp run
upgrade`, and `no-restyle` keeps each component looking the same everywhere. When no variant fits, the variant is added
to `@basis/ui`, never restyled in an app. For the same reason `@basis/ui` exports no `*Variants` helpers, through which
an app could style a plain element past the lint: an element that must look like another component is a component of
its own, such as `ButtonLink`.

Each component starts from shadcn's source for Base UI, which is MIT-licensed, and keeps shadcn's names, props and parts
(`Card`, `CardHeader`, `CardContent`), so what agents already know about shadcn applies here. From shadcn, `@basis/ui`
takes the components a business app uses:

- **Forms and inputs:** Button, Button Group, Input, Input Group, Textarea, Field, Label, Checkbox, Radio Group,
  Switch, Slider, Select, Native Select, Combobox, Toggle and Toggle Group.
- **Overlays and menus:** Dialog, Alert Dialog, Sheet, Drawer, Popover, Hover Card, Tooltip, Dropdown Menu, Context
  Menu, Menubar and Command.
- **Navigation and layout:** Sidebar, Navigation Menu, Tabs, Breadcrumb, Pagination, Accordion, Collapsible, Resizable,
  Scroll Area, Separator, Aspect Ratio, Card and Item.
- **Feedback and display:** Alert, Toast (Base UI's, not Sonner), Badge, Avatar, Kbd, Progress, Spinner, Skeleton,
  Empty, Table and Typography.

It leaves out shadcn's chat and AI components (Attachment, Bubble, Message, Message Scroller, Trace, Code Block, Marker
and Questionnaire), Carousel, Input OTP, Direction, Calendar and Date Picker, whose react-day-picker brings date-fns
(the as-of date picker, in [Numbers, dates and forms](numbers.md), is built on Temporal instead), and Chart, since
[every chart is parallax's](parallax.md#charts).

The firm's own components cover what shadcn does not:

- **Data.** `DataTable`, on TanStack Table, is for small data whose cells hold links and buttons; it shows 50 rows a
  page unless told otherwise, its state can be the app's, and past its row cap it fails with a message that points to
  parallax's grid. Rows the API sends a page at a time are its `serverPages`: the page, from 1, lives in the address
  through `pageSearchSchema` and `usePageSearch`, the status line counts by the API's total, and the table sorts,
  filters and exports nothing locally. Selection covers the current page. The app can supply
  `serverPages.onExport` for all matching rows. Enter follows the explicit row link even when a custom cell
  has another link. The table prefetches the next page on hover. `Board` lays cards out in columns, and in a lane per person or desk across them, moved by the
  browser's own drag and drop, by Ctrl with an arrow key, or by one "Move to" menu for the whole board, each move
  said in a status line; it is one tab stop, draws again only the cards a key or a drag touches, and has no motion,
  each card laid out only in view, for the CPU-drawn desktop. `EntityPicker` searches through the generated client, and
  `SecurityPicker` sends only a valid CUSIP, ISIN or SEDOL. `FileImport` reads CSV and Excel workbooks (.xlsx), previews
  the rows, and checks them against a schema before anything is sent; a workbook's cells read as the text Excel shows,
  with dates in ISO 8601, and a workbook with several sheets offers a choice of sheet, each read when it is chosen. An .xls,
  .xlsb or .ods is refused with how to save it as .xlsx ([the reader's spike](../spikes/xlsx-reader.md)). `FilterBar`
  filters a page's rows by text, a choice, several choices, a range of days or a range of numbers, with a chip for each
  active filter, and keeps them in the page's search parameters, typed by TanStack Router through a Zod schema made
  from the filters, so a filtered view is a link and Back and Forward step through it; typing is one history entry,
  not one a key. A value a stale link holds that a filter cannot take opens as no filter rather than failing the page.
  Its values are plain JSON, which a saved view stores and restores as they are and a table takes. Its range of days
  and range of numbers load only when a filter of either kind is in the bar, in one chunk, since the calendar and the
  amount parser were a third of a bar's 41 kB of JavaScript gzipped: a bar of text and choices weighs 13.6 kB less,
  and the app's other routes about 2 kB more, as its shared chunks divide.
- **States.** One component (`QueryState`) shows a query's loading skeleton, its empty state (with optional
  `emptyAction`), its non-retryable 403 forbidden state, its error read from problem details, and its staleness with
  timestamp, zone and background-refresh indicator; `useLivePolling` pauses periodic polling on hover, focus, or manual
  toggle. `MarketStatusBadge` surfaces live SIFMA, NYSE, and TARGET2 hours.
- **Small charts and heat.** `Sparkline` (with optional `baseline` reference line and `showMinMax` markers), `CellBar`,
  and `HeatCell` (whose diverging polarity aligns with Parallax: negative = red, positive = blue, with `invert`).
- **Desk safety and workflow.** `TypedConfirmDialog` supports async `onConfirm` with inline error handling, optional
  `summary`, `variant`, and `cancelLabel`; `Button` supports `pending` and `disabledReason`; `toast.add` persists error
  toasts (`timeout: 0`) and `toastUndo` delays reversible actions with an inline Undo action; `FormErrorSummary`,
  `focusFirstInvalidField`, and `useFormDraft` protect long tickets; `DataTable` supports `rowHref`, `onRowActivate`,
  and roving-tabindex keyboard navigation; `MasterDetailItem` supports native `href` links; `FileImport` supports Excel
  clipboard paste, problem-row CSV export, `allowPartial`, and CSV formula-prefix warnings; `SavedViews` syncs across
  tabs via `storage`; `useInstrumentChannel` bridges tabs via `BroadcastChannel` and FDC3; and `HelpTooltip`,
  `AuditDiff`, and `MakerCheckerBanner` cover inline definitions and four-eyes approvals.
- **Documents (`@basis/ui/markdown`).** Read-only `Markdown` (GitHub-Flavored Markdown, frontmatter strip, GitHub
  Alerts, footnotes, `<details>`, safe link/image URL policies, authenticated archive images via `loadImage`, and lazy
  opt-in Mermaid diagrams via `diagrams={() => import("mermaid")}`) and `CodeView` (lazy `lowlight` syntax highlighting
  over 15 curated grammars with a copy button and optional line numbers). Shipped on a subpath export so apps that do
  not import it pay zero bytes of bundle weight.

The components for numbers, dates and forms are in [Numbers, dates and forms](numbers.md), the shell's parts in [The app
shell](shell.md#the-shells-parts), and the gallery that shows them all in [Seeing the UI and
testing](testing.md#the-gallery).
