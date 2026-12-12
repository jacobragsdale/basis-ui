# The theme

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## The theme

The library defines the themes, each in a light mode and a dark mode, and the user picks one as they pick a mode and a
density. The firm's brand is ported onto the generator's inputs later, when the maintainer has its guidelines, and its
values stay out of this public repo. Five themes ship. The default is a grey with a faint cool
tint, its light page a clear step below white cards that an edge and a layered shadow lift, its sidebar on the page's
grey so the content comes first, its brand an ink blue that in dark mode is vivid with dark text on it, and its amber
the colour of amber where a banner fills with it. `desk` is dense and dark-first, for desks that live in the grid: a
graphite near-black page, a teal brand, type a step smaller, tighter corners and shorter controls, and a dim grey light
mode. `high-contrast` sets text near black on white and near white on black, edges and outlines dark enough to tell each
surface by its line, and a wider focus ring set off its control. `editorial` pairs a strong heading face with
a restrained palette. `ink` (step 9.27) uses navy surfaces and sky-blue actions in dark mode, white panels on cool
grey with deeper blue actions in light mode. Both modes use Barlow for headings, Inter for text and JetBrains Mono
for numeric table cells. Compact buttons measure 24, 28, 32 and 36 pixels from smallest to largest. A theme can set
`lightChromaShare` on a step to vary the tint in light mode while keeping the dark surface saturated.

A theme is one file of values and no code: `packages/ui/src/theme/themes/NAME.ts` exports a typed `ThemeInputs`
through `defineTheme`, which checks what the type cannot, and the generator, pure functions of those inputs, writes
every shipped theme into the one stylesheet, `theme.css`, whose committed copy a test compares with what the inputs
produce. The inputs are each hue's angle, chroma and curve (each step's lightness in both modes and its share of the
chroma, so a bright hue need not sit at a dark one's lightness), the neutral's tint, the step each surface takes in each
mode (the elevation steps), the pressed primary, the veil's alpha, `gain` and `loss`, the chart palettes (categorical,
sequential and diverging), the fonts for text, code, numbers and headings with the headings' weight and letter spacing, and the letter spacing of small capitals, the type scale with each step's tracking, the radius and its multiples, the
spacing unit, the control lengths and the table row heights of each density, the shadows in each mode, the focus ring and the durations.
Which ramp step each token takes, the step's job, is the library's, the same in every theme; so are WCAG 2.2's target
size, the stacking order, the pill's radius, the bundled faces, and reduced motion, which stops every transition in
every theme. The default theme sits at `:root`, with `.dark` for its dark mode and `:root[data-density="comfortable"]`
for its other density. Every other theme sits under `[data-theme="NAME"]`, on the root or on a wrapper, and declares
again every value the default declares, so that a theme on a wrapper shows whole. Its dark mode is
`[data-theme="NAME"].dark`, `.dark [data-theme="NAME"]` and `:where([data-theme="NAME"]) .dark`: the theme and the
mode's class on one element, a theme inside a dark page, and a dark panel inside a theme, where `:where` keeps a theme
on the dark element itself above a theme around it. A test with two dummy themes holds each case. `ThemeInputs`, the
shipped themes' inputs, the generator's scoped rules, `checkTheme` and `themeFile` are exported on a subpath of their
own, `@basis/ui/theming`, for the gallery's theme studio (step 6.5.8, 2026-11-11), the one code outside the package that
needs them: it edits a theme's inputs, writes their rules under `data-theme="studio"` over a preview of the components
as they change, shows `checkTheme`'s result, and exports the inputs file. No app imports it, and the demo has no studio
of its own.

Each theme has three layers, and no app can change it: apps declare no tokens, and use no `dark:` variants, since every
token already switches with the mode. `no-restyle` rejects `dark:` on a component and the preset's `basis/theme-classes`
on a plain element, while the theme still points `dark:` at the user's chosen mode, and the drift check rejects an
app's stylesheet that declares anything, since `@shadcn/lint` accepts what it declares once it reads the package's
theme.

1. **Ramps.** Twelve-step OKLCH scales for a neutral, the brand, and four status hues (red, amber, green and blue). Each
   step has one job: steps 1 and 2 are page backgrounds, 3 to 5 control fills at rest, hovered and pressed, 6 to 8
   borders, 9 and 10 solid fills, and 11 and 12 text. A dark ramp has the same steps at different lightness, so the dark
   mode is designed rather than inverted. Each hue has its own curve, so its solid sits at its own lightness: a status's
   token is its text step, 11, readable on every surface and dark enough for white text on it, while its solid, step 9,
   fills its environment banner, so amber's can be amber with dark text on it rather than brown with white. A hue's
   `ink` names the text on its solid in each mode, white or the neutral's darkest (step 6.5.7, 2026-11-11). `vp run @basis/ui#theme` generates the ramps from each theme's hues and
   curves and commits the CSS. Porting the firm's existing theme means a theme's file of inputs, which
   `vp run @basis/ui#theme new NAME` starts from the default's.
2. **Semantic tokens.** These are the only colours Tailwind exposes, and each one is a ramp step in each mode.
   Tailwind's own palette is removed, and `no-raw-colors` rejects a class such as `bg-pink-500`. A colour is drawn whole
   from its token, never faded with an opacity modifier such as `bg-primary/80`: a faded colour changes with whatever
   lies under it, so no check can measure its contrast and no theme can re-skin it, and a test fails on any colour
   class in `@basis/ui` that takes one (step 6.5.1, 2026-11-09). A hovered or pressed fill, an edge and a veil are
   tokens of their own.

   | Tokens                                                                                                                | Use                                                                                                                                                              |
   | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `background`, `card`, `popover`, `muted`, `secondary`, `accent`, each with its `-foreground`                          | Surfaces and the text on them. These are shadcn's names, so its source ports with its `dark:` classes replaced by tokens.                                        |
   | `primary`, `primary-foreground`, `border`, `input`, `ring`                                                            | The main action, lines, control outlines and focus                                                                                                               |
   | `primary-hover`, `primary-active`, `secondary-hover`, `secondary-active`                                              | A filled button hovered (step 10 for a solid) and pressed (as far again past it); a secondary fill a step and two steps further from the page                    |
   | `edge`, `overlay`                                                                                                     | The outline of a card or a popup, a step lighter than `border`; the veil behind a dialog, sheet or drawer, the page's colour at 70%, the one token with an alpha |
   | `control-off`, `disabled`                                                                                             | A control that is off, such as Switch's track, at 3:1 on every surface; the fill of a disabled field, under the fade every disabled control takes                |
   | `sidebar-*`                                                                                                           | shadcn's set for the sidebar                                                                                                                                     |
   | `success`, `warning`, `info` and `destructive`, each with `-foreground` and `-subtle`                                 | Status, always with an icon or a label as well as the colour                                                                                                     |
   | each status's `-subtle-hover` and `-edge`                                                                             | A tint hovered, a step toward the page, since a step toward its text costs the text its 5.5:1, and pressed back at rest; the outline of an alert or toast on it  |
   | `gain`, `loss`                                                                                                        | Signed values. They differ in lightness as well as hue, because red against green is the pair colour-blind readers lose, and every signed number shows its sign. |
   | `selection`, `highlight`                                                                                              | Selected rows and cells, and search matches                                                                                                                      |
   | `env-dev`, `env-qa`, `env-prod`                                                                                       | The environment banner                                                                                                                                           |
   | `chart-1` to `chart-8`, a sequential scale and a diverging scale                                                      | Chart series in order, heatmaps and conditional formatting. Parallax's canvases read the same tokens.                                                            |
   | `syntax-comment`, `syntax-keyword`, `syntax-string`, `syntax-number`, `syntax-type`, `syntax-added`, `syntax-removed` | Syntax highlighting in `CodeView` and `Markdown`, derived from existing ramp steps at 5.5:1 contrast with zero new `ThemeInputs`.                                |

3. **Scales.** Layout spacing derives from Tailwind's single `--spacing` variable, 3 pixels in the compact density and 4
   in the comfortable, so a page's gaps and paddings shrink by a quarter. Controls do not follow it: a multiple of 3
   pixels gave half pixels of padding, icons and checks of 12 pixels beside 14-pixel text, and Button's `xs`, `sm` and
   default all 24 pixels tall. So each density has control lengths of its own, in whole pixels, for four sizes, `xs` to
   `lg`: a height, a horizontal padding, a smaller padding on an icon's side, an icon and a gap, from which an item's
   indent past an icon follows (step 6.5.2, 2026-11-09). The heights are 24, 26, 28 and 30 pixels compact and 24, 28, 32
   and 36 comfortable; a table's rows take heights of their own, which its `density` picks rather than the page's, 24,
   32 and 40 pixels compact and 28, 36 and 44 comfortable (step 8.1, 2026-11-28), since compact suits the rows of data
   more than the cards and forms around them; an icon is 12 pixels beside `text-xs` and 14 or 16 beside `text-sm`. The
   rule for an icon or a check is that its glyph reaches the capitals beside it: lucide draws in 20 of its 24 units and
   Inter's capitals are 0.727 em, so the box is at least 0.873 em; its stroke is 1.75 units, where lucide's 2 reads
   heavier than the text (step 6.5.7). The heights are the default's: `desk`'s are 24, 24, 24 and 28 compact and 24, 26,
   28 and 32 comfortable. A row's height, the `md` control's, which parallax's grid takes for its rows, and each of a
   table's, is a multiple of 4 pixels in every theme and density, so that it is whole device pixels at Windows' 125 %,
   150 % and 175 % scaling: the grid scrolls by copying its canvas only then, and paints every row again otherwise,
   which a desktop that draws on the CPU feels on every frame (step 9.8, 2026-12-04). `desk`'s compact row was 26 and is
   24, the target, which its 12-pixel icon and 4-pixel gap already suited, a step below its comfortable 28 and the
   default's compact 28, so its grid stays the denser; its `xs` and `sm`, which cannot be shorter, share the 24 and
   differ by their text and padding. They are variables, read as `h-(--control-md-height)` and
   `size-(--control-md-icon)`, rather than named utilities, because `cn` merges an app's `h-9` over a variable and would
   keep both of two named classes; a gallery test measures every control in both densities for whole pixels and the
   rule. The stylesheet's base is the compact density, the default, and `data-density="comfortable"` widens it, so a
   page shows the default before the head script runs, or without it. One spacing value stays fixed, `--spacing-target`
   at 24 pixels, WCAG 2.2's minimum target size: no control's height is less (a badge is not a control, and is as tall
   as its text, 18 pixels), and `min-h-target` and `min-w-target` hold it on a control that could be shorter, such as
   Button's `xs`, and on a control drawn smaller, such as Checkbox's box. Type runs down to `text-2xs`, for axes and
   dense labels, and number components use tabular figures, as does the body, so that any number above another lines up
   by place (step 6.5.7). Cards use `shadow-sm` and popups use `shadow-md`. A theme can give buttons a separate
   shadow at rest and while pressed and give fields an inset shadow. Without those inputs buttons keep the card
   shadow and fields stay flat. In Ink a highlight marks the top edge of a raised button and the pressed state
   moves the shadow inside the edge. The focus ring is an outline in `ring`, drawn whole,
   whose width and gap are the variables `--focus-width` (2 pixels in the default) and `--focus-offset` (1 pixel;
   `high-contrast` has 3 and 2): `focus-visible:outline-solid focus-visible:outline
   focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring`. An outline rather than a ring, since an
   outline's gap is transparent on any surface where a ring's would need the surface's colour, and Windows' forced
   colours keep an outline and drop a ring; a field that is invalid takes `outline-destructive` for it. The other scales
   are named for their use: `duration-popup` and `duration-panel`, `z-raised` for a part over its siblings, `z-popup`
   for a popup or a veil and `z-notice` for the toasts, over every popup, `rounded-pill` for a badge or a switch, where
   a circle such as an avatar or a radio stays `rounded-full`, and `opacity-disabled` for a disabled control's fade.
   Citrix desktops draw on the CPU, so the theme removes the blur scale, which makes `blur-sm` and `backdrop-blur-md`
   unknown classes; the other filter utilities have no scale to remove and stay out of the components by review.
   Transitions are short and stop under `prefers-reduced-motion`: 100 ms for a popup's fade and scale, 150 ms for a
   panel that slides, such as the sidebar, a Sheet or an Accordion's content. Motion never lays the page out frame by
   frame where a grid or chart would resize with it: the sidebar's panel moves on its own while the space it holds
   changes at once, and canvases never animate. A Citrix desktop draws on the CPU and sends each frame's changes as an
   image, so motion that touches much of the screen, or never stops, costs it most, and since 2026-11-09 the components
   hold to five more rules (step 6.2c). The veil behind a Dialog, Alert Dialog, Sheet or Drawer appears at once, and
   only the popup over it fades or slides. Controls such as Button, Badge, Toggle, a tab, Switch and Progress fade their
   colours and nothing else, so no change of size is laid out frame by frame. A table's rows and a date grid's days
   change on hover at once, since the pointer crosses many. The skeleton holds still, where shadcn's pulses, so a page
   that loads sends nothing until it has loaded. And a change of theme, mode, density or motion is drawn in one frame,
   with every transition held off until it is, as the canvases change. `Resizable` resizes a pane that holds a canvas
   once, on release, with only its line following the pointer. A gallery test holds `DataTable` at its row cap, a dialog
   opening, a key in the table's filter and a change of mode to a budget of long animation frames with the CPU slowed
   four times. Fonts are bundled, so screenshots match on every desktop: Inter for text and JetBrains Mono for code,
   until the firm's fonts replace them. Inter is bundled with its optical size axis (step 8.1, 2026-11-28), so a heading
   at 24 pixels and up takes Inter's display cut, tighter and finer, with no face of its own to name, and each step of
   the type scale takes Inter's own tracking, open below 12 pixels and tighter as the size grows. A heading takes the
   theme's `tracking-heading` in its size's place, and small text set apart in capitals, an eyebrow or a menu's
   shortcut, `tracking-caps`: -0.025em and 0.1em in the default theme, Tailwind's `tracking-tight` and
   `tracking-widest`, which the components wrote until step 9.8 (2026-12-04) made them inputs. They are the only letter
   spacings a component sets: the theme removes Tailwind's, so a `tracking-*` class is unknown, and
   `basis/theme-classes` refuses one in app code, sending a heading to its Typography component. The titles that are
   headings in all but their element, a card's, a dialog's, an alert dialog's, a sheet's, a drawer's, a popover's, an
   empty state's and a section's, take the headings' face and weight, as do the figures of `StatCard` and `MetricStrip`.
   A canvas's font cannot ask for tabular figures, so `--font-num` names Inter declared again with them on, which
   parallax's canvases draw in. It is the same Latin file, with the optical size axis, that the text's face loads,
   copied beside the stylesheet, so a page loads one Latin Inter; until step 9.8 it was a second file without the axis,
   48 kB more, whose digits are the same as the text cut's at a canvas's sizes.

No app can change the theme, so this repo holds every shipped theme to `checkTheme` (step 6.5.4, 2026-11-09), a pure
function of a theme's inputs with no Node API, so that the studio of step 6.5.8 can run it in the page. Vite+'s
`vp check` runs formatting, lint and type checks and nothing else, so the repo's own lint rule, `basis-ui/check-theme`,
runs it on each file in `src/theme/themes` and reports each failure at the file's `defineTheme` call, in every
`vp check`, the commit hook's and CI's, for a few milliseconds. A failure is one line that names the mode, the token,
what it sits on or the pair, the figure and the floor, and ends with the nearest value of one input that passes: a
lightness on a hue's curve, a surface's step, `gain`'s or `loss`'s lightness, a chart colour's hex, or a row's height.
In both modes it holds:

- text, `foreground`, `muted-foreground`, `primary`, each status's colour, `gain` and `loss`, at 5.5:1 on every surface
  and fill it can sit on: the page's surfaces, the sidebar, and the fills under a row or an item that is hovered,
  focused, in a range, selected or matched, `muted`, `accent`, `secondary`, `selection`, `highlight` and
  `sidebar-accent`; each `-foreground` on its own fill, hovered and pressed; and each status on its tint, hovered.
  5.5:1 is WCAG's 4.5:1 with room for a Citrix session's dimmed, compressed screen;
- control outlines at 3:1, and the focus ring as drawn, whole, at 3:1 on what a focused control sits on and beside:
  `ring` on the page's surfaces, `muted`, `accent` and `selection`, `sidebar-ring` on the sidebar and its item, and
  `destructive` round an invalid field;
- quiet fills apart from each surface, and each hovered and pressed state from the one before, by 2 in OKLab distance
  times 100, about one just-noticeable difference;
- `chart-1` to `chart-8` at 3:1 on the page's surfaces; neighbours 15 apart to normal vision and 8 under simulated
  protanopia, deuteranopia and tritanopia; and any two series, not only neighbours, 6 apart to normal vision and under
  each simulation. The distances are OKLab times 100 under Machado, Oliveira and Fernandes' 2009 simulation at
  severity 1, as culori implements it, and the floors are those of the validator that came with the reference palette
  the series start from, calibrated to that simulation; its 6 is the floor for series that something besides colour
  tells apart, as parallax's legend and tooltip do, while a scatter or a heatmap puts any two side by side. That
  validator finds no order of its eight colours that keeps every pair apart, so the default's are re-stepped: each
  moved by the least that passes, which takes light yellow to a dark gold;
- `gain` and `loss` 0.1 apart in lightness, and 8 apart under each simulation;
- sequential heat ramps (`seq-1` to `seq-9`) monotonic in OKLCH lightness, and diverging ramps (`div-1` vs `div-11`) at
  least 8 apart in OKLab times 100 under normal vision and each colour-vision simulation (`check-heat.ts`);
- Windows High Contrast (`@media (forced-colors: active)`) outlines on cards, dialogs, menus, tables, skip links and
  status dots so surfaces and focus stay visible when backgrounds are stripped;
- and in both densities, every row's height, the `md` control's and each of a table's, a multiple of 4 pixels, ending
  with the nearest multiple that passes, never under the 24-pixel target (step 9.8, 2026-12-04).

Tests hold the rest:

- every token is defined in both modes, and nothing outside the theme defines one;
- in either density, controls stay at least 24 pixels tall, WCAG 2.2's minimum target size, and their heights,
  paddings, gaps and icons are whole pixels, with icons no shorter than the capitals beside them;
- the gallery's screenshots, in every theme, light and dark, comfortable and compact, match their baselines.

Apps' routes are screenshotted in light and dark, at the compact density, with `vp run shot` (including `--zoom` and
`--forced-colors` for desktop reflow and High Contrast checks), and compared with baselines in WSL with its `--compare`.
