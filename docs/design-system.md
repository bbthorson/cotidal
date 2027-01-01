---
summary: The design spec — every token, component pattern, navigation rule and screen (the map, its card, the return as designed, rating, a bar's menu, connections) — and how lint and tests enforce it.
read_when: Building or changing anything a person sees; check the token tables before styling and the screen sections before changing a card.
---

# Design system

Every token, component and screen, and how the rules are enforced. Why it
looks this way and how it speaks: `docs/brand.md`. A token is defined here
and in `globals.css` (mapped to Tailwind in its `@theme` block), nowhere else.

## Token Dictionary

### Palette (HSL)
| Token | HSL Value | Hex Equivalent | Role |
|---|---|---|---|
| `--background` | `47 39% 93%` | `#F4F1E6` | Warm paper ground stock |
| `--card` | `45 50% 97%` | `#FAF8F2` | Brighter specimen sheet |
| `--foreground` | `148 20% 17%` | `#23342B` | Deep forest ink (body text, dark rules) |
| `--mark` | `8 55% 40%` | `#9E3D2E` | Terracotta: what is yours, and the focus ring |
| `--action` | `140 22% 24%` | `#304B39` | Forest: acting and switching (buttons, pressed chips and segments) |
| `--accent` | `80 24% 76%` | `#C6D1B2` | Muted sage mass |
| `--border` | `41 29% 81%` | `#D6CEBA` | Tan hairline border |
| `--muted-foreground` | `125 6% 39%` | `#5D6A61` | Warm grey-green for metadata & glosses |
| `--destructive` | `0 65% 42%` | `#B12828` | Errors only |

**Colour rules.** Terracotta marks what is *yours* and nothing else: your dot, your region, your track, the first drink on your menu, a value you gave and the app records (a rating, a chosen answer), and the focus ring. Forest is for acting and switching: the primary button, a pressed filter, segment or chip. **"You are here"** — the current page, tab or step — is neither: a bold label over a heavy ink (`foreground`) rule, like a printed tab (`.tab`, below). Links are underlined in grey-green and darken to ink on hover; text that is not underlined underlines on hover. Text is full-strength ink, forest, terracotta or grey-green — de-emphasise with size and weight, never with opacity.

### The reveal ground (`reveal-*`)
Forest laid as the stock, paper as the ink. Used **only** where the product reveals something: the coordinate landing after the questions (`Reveal.tsx`) and what a pour did to the map (`Moved.tsx`). Never a theme the user switches to.

| Token | HSL Value | Hex | Role |
|---|---|---|---|
| `--reveal` | `148 20% 17%` | `#23342B` | Ground |
| `--reveal-foreground` | `47 39% 93%` | `#F4F1E6` | Text and rules |
| `--reveal-muted` | `80 24% 76%` | `#C6D1B2` | Labels (sage) |
| `--reveal-mark` | `9 55% 52%` | `#C8543F` | Your dot |
| `--reveal-rule` | `--reveal-muted` at 45% | — | The map's frame, a list's top rule |
| `--reveal-hairline` | `--reveal-muted` at 28% | — | The map's axes, rules between rows |
| `--reveal-dim` | `--reveal-foreground` at 58% | — | Drinks off your menu, your mark's crosshair |

### Translucent tokens
A colour that needs transparency gets a name here, in `globals.css`, rather than an opacity modifier (`/55`) where it is used.

| Token | Value | Role |
|---|---|---|
| `--scrim` | `--foreground` at 55% | Laid over the page behind a sheet |
| `--chart-axis` | `--foreground` at 20% | The map's axes on the cotidal chart (`ChartFigure`) |
| `--chart-ring` | `--foreground` at 40% | Its co-range rings |
| `--chart-cross` | `--card` at 70% | The crosshair on the terracotta band |
| `--leader` | `--foreground` at 30% | The dotted leader between a name and its figure |
| `--leader-reveal` | `--reveal-foreground` at 35% | The same leader on the reveal ground |
| `--shade`, `--shade-deep` | warm greys | What `shadow-bar` is cast in |

### Typography Tokens
Sizes are named for the role, not the number. Tailwind's own sizes (`text-sm`, `text-xl`…) and `tracking-wider` are not used: the lint rule below rejects them.

| Token | Font Family / Size | Tracking / Leading | Usage |
|---|---|---|---|
| `font-serif` | Playfair Display | — | Headlines, titles, drink names |
| `font-body` | PT Sans | Normal | Editorial body prose, paragraphs |
| `font-condensed` | Barlow Condensed | `tracking-label` (0.2em) | Metadata labels, coordinates, nav links |
| `label-caps` | Barlow Condensed | `text-label uppercase tracking-label text-muted-foreground` | Standard field / column label |

| `tracking-wordmark` | `0.15em` | — | Site title wordmark |
| `text-label` | 12px / 16px | — | Condensed caps: labels, links, buttons |
| `text-meta` | 13px / 1.5 | — | PT Sans small: glosses, notes |
| `text-ui` | 15px / 1.55 | — | PT Sans body; running text on the reading pages |
| `text-field` | 16px / 1.5 | — | A text field. Never smaller: iOS zooms on focus |
| `text-prose` | 17px / 1.6 | — | Playfair prose; list-item names |
| `text-plate` | 19px / 1.3 | — | Option and drink names |
| `text-heading` | 20px / 1.3 | — | A section heading |
| `text-subtitle` | 24px / 1.2 | — | A card's title; the region in the chart's cartouche |
| `text-title` | 30px / 1.15 | — | A question, a drink, a sheet title. The size of `text-subtitle` on a short upright phone (`short:`, under 640px tall), so it fits between the map and the button |
| `text-display` / `text-display-lg` | 36px / 48px, 1.05 | — | A page title (phone / from `md`) |
| `text-hero` / `text-hero-lg` | 40px / 60px, 1.05 | — | Landing headline (phone / from `md`) |
| `text-region` | 56px / 1 | — | A region, revealed (Playfair 400 italic) |

**Caps are for structure.** Condensed caps set buttons, navigation, eyebrows, field and column labels and map axes. What a reader picks from or reads — chips, tags, a pour's sender and place, a distance, a count — is sentence case in PT Sans (`text-meta`). Nothing is smaller than `text-label` (12px); the old 10px and 11px sizes are gone.

A new size is added as a `--text-<name>` in the `@theme` of `globals.css` **and** to `FONT_SIZES` in `src/lib/utils.ts` (`tests/unit/class-merge.test.ts` holds the two equal), so `cn()` does not read it as a colour.

Fonts (`fonts` in `astro.config.mjs`; `Base.astro` fetches the common cuts ahead, and a system face cut to the same widths stands in, so no line moves as they load): Playfair Display 400, 400 italic and 700; PT Sans 400/700; Barlow Condensed 400/600/700. `font-mono` resolves to Barlow — monospace is not a brand face.

### Elevation & Shadows
| Token | Definition | Intent |
|---|---|---|
| `shadow-bar` (`--elevation-lift`) | `0 1px 2px 0 hsl(var(--shade) / 0.06), 0 8px 24px -12px hsl(var(--shade-deep) / 0.18)` | A sheet lifted slightly off paper stock |
| `shadow-mcm` (`--elevation-stamp`) | `4px 4px 0 0 hsl(var(--mark))` | Hard letterpress offset in terracotta |

### Corners
Radius is 0 for sheets, plates, buttons and tabs, by name: `rounded-control` for what you press (buttons, chips, tags, segmented controls) and `rounded-surface` for what holds things (the card, plates, sheets, lists that drop down). `rounded-sm` (2px) is the one exception, for inputs. `rounded-full` stays for the dots on the map. The map's own frame is always square.

### A second look
Colours, faces, sizes, tracking, corners, shadows and the case of labels are all read from variables, so setting them again on `:root` redraws the interface with no change to a component. Cotidal has one look and ships no other; this is so another product can start from these parts. Shadows are set by `--elevation-*` and label case by `--label-case` (the `label-case` class), never `uppercase` written on a label. Copy never names a colour.

### Focus
Drawn once, by the base `:focus-visible` rule in `globals.css`: a 2px terracotta outline, 2px off the element. Nothing needs a class to get it. An outline rather than a `ring-*` box-shadow, so focusing the chosen option plate keeps its `shadow-mcm`.
- `focus-ring-inset` — cells inside a frame (segmented controls, tabs, list rows), where an outer ring would be clipped or cross a neighbour.
- `focus-ring-reveal` — on the reveal ground, in `--reveal-mark`.
- Text fields mark focus with their border instead (`focus:border-mark focus:outline-none`).

### Buttons
`.btn` is the shape — square, ink edge, condensed bold caps, 44px tall; `.btn-lg` is the large size (52px, `text-sm`) for a screen's main action. A colour class says what it is:
- `.btn-primary` — forest, deepening to ink on hover, muted when disabled.
- `.btn-outline` — the second action beside or below a primary one: an ink edge on the ground, filled forest on hover.
- `.btn-reveal` — paper on forest, for the reveal ground.

Width and padding stay with the layout (`w-full`, `px-8`).

### Component patterns

Components live in `src/components/app/` (React: the map, the card's
screens, shared pieces in `ui.tsx`, all server-rendered with no directive on
static pages) and `src/components/site/` (`.astro` pieces only a page uses).

- **Dot leader**: `.dot-leader` with a `.leader` spacer (`Name …… Amount`).
- **Rules in the card**: a heavy one under the title and one over the foot, and
  hairlines between the rows of a list. Nothing else is ruled off: a line under
  the title, a message and a list's own links are set apart by space.
- **Menu row**: `.menu-row`, a hairline over a line of a spec sheet (an
  ingredient), never something you open (that is `DrinkRow`). An ingredient
  with its amount or count is `SpecRow` (`ui.tsx`).
- **Option plate**: the whole plate is the button; chosen is an ink edge and
  `shadow-mcm`, struck through when the question asks what to push away.
- **Segmented control**: `.segmented` with `.segment` cells (`aria-pressed`
  forest; a radio's `aria-checked` terracotta, for what is yours);
  `.segmented-stack` for a column.
- **Tags**: axis (outline, forest), region (terracotta fill), status (sage).
  Static is `.tag`, a toggle `.chip` (`<Chip>`), forest when pressed. Sentence
  case, PT Sans.
- **Tab** ("you are here"): `.tab`, bold ink over a 3px `foreground` rule
  when `aria-current`.
- **Three text actions, no others:** `.btn` (`btn-primary` for the card's one
  action, `btn-outline` for a second); a caps link or text button
  on its own (44px, condensed); `.link-inline` for a link in a sentence. A
  caps link is `.link-go` (forest) when it leads on, to a page, a form or
  more, and `.link-quiet` (grey-green) when it steps back or aside (Cancel,
  Clear, Not now). `.link-caps` is the shape alone, for the reveal and a
  bar's color, where neither ink reads.
- **One readout** (`Readout`, `ui.tsx`): labelled figures side by side, ruled
  above and below, never boxed (a drink's coordinate and region, a person's
  pours).
- **One comparison** (`Comparison.tsx`, `compare.ts`): under a
  `SectionTitle` ("On your map"), a `Readout` of distance and way from the
  nearest hill, an italic line for whether it is reached for, a `text-meta`
  line for the ratings behind it, and for a person where the two part as
  `DrinkRow`s (`docs/map-first.md`, Comparing).
- **One notice** (`Notice`, `ui.tsx`): a line about the screen's state, ruled
  above and below; `alert` (destructive, announced), `status` (polite),
  `note` (quiet). A field's own error sits under the field, unruled.
- **Section title**: `SectionTitle` or `.section-title`, a bold serif line
  over an ink rule, with an optional `aside`.
- **One section** (`.card-section`): a section of a card, 32px
  (`--spacing-section`) from the one before. Rows sit straight on the title's
  rule; anything else stands 12px under it. A page that is a column of them is
  a `.card-stack`, which puts nothing over the first. A section sets no
  margin of its own.
- **One field** (`Field`, `ui.tsx`): the label over the control, a hint under
  it; `invalid` reddens the label with the field's edge.
- **One row** (`DrinkRow.tsx`): everything you can open from a list (a drink,
  a bar, a person, a pour) is one row: optional rank in the margin, the title
  in bold Playfair at `text-prose` (terracotta when it is the one shown or
  first on your menu), an optional figure on a dot leader, a `text-meta` note,
  anything else under that. The whole row is the target and carries its own
  hairline; a list is an `<ol>`/`<ul>` of rows under a `SectionTitle`.
  A rating in your log ends in an × (`RemoveRow`, the row's `foot`): it opens
  what removing it does and the button that does it, and needs no script.
- **One rating** (`RatingCells.tsx`): nine cells and the scale's two ends,
  wherever a drink is scored, the pour form included.
- **One checkbox** (`Checkbox`, `ui.tsx`): the box and its words, the whole
  line the target.
- **One icon** (`Icon`, `ui.tsx`): 24-unit line icons in one weight. The × that
  takes something away or clears a field is `.btn-remove`.
- **Text field**: `.field`, 16px, hairline border, terracotta on focus.
- **Shared** (`ui.tsx`, `ColdState.tsx`): `ScreenHeader` (how a card opens),
  `Empty` (one italic sentence, at most one action), `GuestPrompt`,
  `Loading` (blank rows in a list's place), `Chip`, `ColdState` (no coordinate yet).
- **Paper grain**: `.bar-texture`.

---

## Navigation

Signed in, the rightmost control is the menu, a native popover, so without
JavaScript it opens, and shuts on a tap anywhere else; signed out it is one link, **Sign in**. `menuFor` and
`signInLinkFor` (`src/lib/site-nav.ts`) say what each holds.

1. **The app bar** sits above the map and card: logo + brand name on the
   left (with an optional page name after a middle dot), then the menu (three
   lines), or Sign in, at far right, with the [people button](#who-a-list-is-for) before it
   on the app. Nothing sits between it and the map. The drink-type filter is
   the card's, beside the search (rule 7).
2. **The logo is the way to the map**, so the menu has no row for it. For a
   stranger it opens the front door, which offers **Look around the map**
   (`/?q=`) beside its one button. The footer is one line: Built on AT
   Protocol · Drink responsibly · For bars (`/bars`). There are no Drinks or
   Regions menu items, and the interactive map has no footer.
3. **The menu** is a member's: **Your pours** (`poursHref`, their own link),
   **Connections** and **Sign out**. A guest gets **Sign in** in its place, to
   `/sign-in`, which leaves the link out itself; a menu of one row is a tap
   for nothing. A prerendered page (not found) can't know who is reading and
   says **Account**. A guest's pours are on this device, so the way to them is
   at the foot of the list (`/?pours=1`), and **How it works**
   (`/how-it-works`) is at the foot of Your pours for everyone; a
   stranger has it as the front door's button. **Sign out** is a plain
   form post. If a finished quiz has not reached the account, it asks first
   (`/sign-out`): the device says only that there is one (`UNSAVED_COOKIE`).
4. **Current page:** bold ink in the menu.
5. **A way back:** `MapPage`'s `back`, an arrow before the page's name.
6. **The search is in the map's card**, under the title of any list, not in
   the bar: it is content. `SearchBox.tsx` is a plain GET form to `/?q=` until the island
   is up. The drink-type
   filter is the button beside it, its chips in a row under it.
8. **One main button per screen**, at the foot of the card
   ([The card's places](#the-cards-places)). Rating has no button on where to
   next: a drink is rated on its own card (its rating row), a pick from its
   strip (`WaitingPick`), a drink not on the map from the search, a chat's
   draft from its link.
9. **One page title:** every card opens with `ScreenHeader`, on `/` through
   `CardScreen`. A name in the title isn't said again under it. The page's
   eyebrow is the app bar's (`MapPage`'s `eyebrow`).
10. **One sheet per screen.** Only what is yours (the chosen option, the
    map's card from `lg`) is a sheet with `shadow-mcm`; everything else is a
    ruled section or rows. `WaitingPick` is a strip ruled in ink.
11. **Two kinds of empty:** `Empty` for a list with nothing yet; `ColdState`
    for a screen that can't start without a coordinate.
12. **One section heading:** `SectionTitle`. Small caps label a field or
    column, never a section.
13. **Nothing smaller than 13px is prose.** `text-label` (12px) is caps only.
14. **The eyebrow is the name of the way in:** the label of the item that
    opened the page (For bars, Chat assistants, Public map),
    plus the kind of item after a middle dot (`Drinks · Aperitivo`). None on
    the landing page. Sentence case in `copy/`; caps are CSS.
15. **A fixed frame.** The app bar, the map, the card and its
    title keep their places when the card changes what it holds. A control is
    on a screen only where it changes something there. `tests/map.spec.ts`
    holds the map still while a drink opens with a filter on.

## The one map

`PalateMap.tsx` is the same map everywhere, so a drink looks the same on its
own page and in the app. What each page puts on it is decided in one file,
`src/lib/views/map-layers.ts`.

- **The base never changes:** the paper, and the axes with their words.
  Regions are not named on it: "The Surf" says no more than crisp and sweet,
  which the axes say already, and the names crowded the drinks. They are said
  in words instead: the reveal, the region filter, a drink's place, share cards.
- **A taste goes on it**, if there is one: shaded ground with contour lines,
  yours, someone's, the sample's, or what the questions make so far. A second
  taste is terracotta lines over it.
- **And the drinks the view is about:** the staples, a filter's own, or a
  bar's numbered pins, with the open one ringed. What to try next is numbered
  over the staples and what you have rated, so your map is never barer than a stranger's, and
  the numbers stay whichever drink you open from home. An open region is its drinks.

Nothing else: no washes, tints or textures for a page, a region or a state. A
view with something new to show uses the taste or the drinks. Where we are
guessing, the ground is faint and its lines dashed.

## One kind of page

Every page but [a bar's site](#the-bars-site) is the map and its card (`MapScreen.tsx`), or that card alone: `MapPage.astro` with no
script, or `/`'s island. A new page says what the map draws and what the
card holds; it does not lay itself out.

There are five templates, and `tests/unit/templates.test.ts` fails on a page
that is none of them:

| Template | Pages |
|---|---|
| **The app** (`AppScreen.astro`, one island) | `/`: anywhere, a bar, a drink, a region, your pours, rating |
| **The questions** (`questions.astro`, one island) | `/questions` |
| **A page on the map** (`MapPage.astro`, no script) | The front door, a drink, a person, a bar's public page, the For bars pitch, not found |
| **A plain page** (`PlainPage.astro`, no script) | Settings and forms, and How it works, whose menu is one with no map: Sign in, Connections, Reset, Chat assistants, a claimed bar's dashboard, Shared with your bar, Sign out, an assistant asking for access |
| **A bar's site** (`BarSite.astro`) | `/bars/<handle>` |

A plain page is a page on the map without the map, for when the map would say
nothing about it. Its bar, card, places and button are the same; the card starts
under the bar on a phone, and from `lg` it is centered, `card-page` wide. On any
page the footer keeps to the bottom, however little is above it.

What is drawn to be photographed, not visited, is on `Base` alone: the share
cards and the coaster preview.

- **The map** is a `PalateMap`, [the one map](#the-one-map). Its accessible
  name says what it draws. A line the drawing can't say itself ("A sample
  palate", "Each ring is a drink") is its `caption`, lower left. Which way you lean
  is the ground's to show, so it is in words only for a screen reader.
- **The card** opens with the app bar, carrying the page's name; where that
  is the only title (Connections) it is the `h1` (`heading`). What follows has
  its places, below.
- **One size of main button:** a full-width `btn btn-primary` at the foot
  (`btn-reveal` on the two reveals); anything second is a quiet link.
- **Every page scrolls the same:** on a phone the map stays at the top and
  the card scrolls up over it, under the app bar; from `lg` the card is a
  panel that scrolls on its own. On `/`, a tap on a place on the map
  pushes the card back down; rating pulls it up.
- **The browser's bar goes first.** On a phone the first swipe up puts the
  browser's own bar away and the next moves the card; the bar returns only
  once the card is all the way down. It is CSS (`.map-screen`), so pages with
  no script do it too (`tests/card-scroll.spec.ts`). A browser without scroll
  timelines scrolls the page as usual.
- **Asking for a coordinate.** A reader with no taste (`readerHasTaste`:
  no session, no presence cookie) is asked to find theirs at the foot of the
  card, a quiet line above the footer's line, never a second button. Not on
  a page whose own action is the questions (the front door, someone's map),
  on `/sign-in`, or on a prerendered page, which cannot know (`MapPage`'s
  `asksForCoordinate`). A bar's page asks under its menu instead, for the two
  questions that rank it (`venueGuessHref`). A page that
  answers per reader and is cached publicly sends `Vary: Cookie`.
- Between pages the map holds still (`view-transition-name: map`). The card
  comes first in reading order; CSS draws the map above it.

## The card's places

A screen fills the card's places and never lays them out, so nothing moves
from one to the next (`CardScreen.tsx`, `ScreenHeader` in `ui.tsx`;
`tests/card-places.spec.ts` measures them). From the top:

1. **The title's row**, ruled off under it: the title at one size, first on every
   screen, so it stays where it was when a drink opens from the list. Beside it, at
   the right, a place has its search and filter, and anything opened over one has
   the way out: a cross, read aloud as the screen it goes to (`explore.backTo`).
   The questions have a line of their own over the question (`CardLine`): the one before, the count, and **Skip**.
2. **At most one line** under it, in plain
   body type (`line`). A drink's coordinate, or which way someone leans, sits
   under that as part of the title.
3. **The search and the filter**, over a list, on `/` alone (`CardFind`):
   icons in the title's line on a [place](#a-place-is-the-title), and the full
   box under the title where there is no coordinate yet. One drink, one person,
   your pours, the questions, rating and a reveal have neither: they are one
   thing, not a list.
4. **What the screen is about.**
5. **The foot** (`CardFoot`): the one main button, pinned to the bottom of a
   phone's screen and of the panel from `lg`. What must be read before
   tapping it, and what went wrong after, is said there too (who sees a pour,
   how much of the map is clear).

### Back

The browser's Back undoes the last thing opened, on `/` and in the questions
(`tests/browser-back.spec.ts`). The rules are `map-history.ts`:

- **Opening is a step**: a drink, a region, your pours, a bar, the places, a
  rating, a filter, someone added to the map.
- **Closing goes back that step**, so what was closed is never opened again by
  Back. Closing what a link opened, with nothing under it, takes its step.
- **A drink closes back onto the search that found it**, its words and results
  as they were, by the × or by Back. Picking it, or opening a bar, ends the search.
- **The places and a rating are passed through**: what they lead to takes their
  step. A pour that was logged is not offered again by Forward.
- **Each answer is a step**, and Forward keeps the ones after it. Where the
  answers land, the steps are gone, so nothing is answered twice.

`useMapHistory` is the only thing on `/` that adds to the history: a tap changes
what is open, and it follows.

### Who a list is for

Every list is a taste ranking a set of drinks. The two are set in different
places, so neither is mistaken for the other.

- **The taste** is yours, or yours and whoever is on the map with you. The
  people button (`People.tsx`), in the app bar beside the menu, opens a sheet
  that lists them, with a field to add one by handle. It is out of the card
  because most people look alone, and it is the one way in. Alone it is only an icon and the card says
  nothing; with people it has a count, their taste is on the map, and the line
  under the title says **Ranked for you and @sam** (`rankedForLine`). Only the
  app has it. With no taste of your own, the list is theirs, and its button
  asks [two questions](#a-first-guess) to make it yours too.
- **A list made with others ends in one drink.** Its button is **Pick** and the
  best for everyone (`HomeListView.pick`), until one of them is picked. Adding a
  menu is a link under the list, and where the two of you part comes after it.
- **The drinks** are everything or one bar's menu (the card's
  [title](#a-place-is-the-title)), of every type or one (**Filter**, which holds types and
  nothing else).

### A place is the title

A list is about a place, and its title says which: **Anywhere**, a bar's name,
or **This menu** with none named (`PlaceHeader`, the `place` prop of
`CardScreen`). Tapped, it opens the places in the same card (`PlacePicker`):
anywhere, the bar you were last at, your bars and bars near you, each saying
whether it has a menu before you choose it, and none listed twice. So home and a bar are one screen,
and neither has a way out: the title is it.

- **The title takes one line.** The search and the filter are icons in it, and
  open in place under it. A menu short enough to read (`LONG_MENU`) has no
  search, and an empty one no filter.
- **The list starts at once.** No heading over it and no line that only says how
  it is ordered: a phone shows four drinks without scrolling
  (`tests/map-bars.spec.ts`).
- **A bar put away for Anywhere is kept** (`OpenBar.away`), with its menu and
  the drink you picked, first in the places. It stays away on a reload.

### One order

Anything opened is read top to bottom in the same order, so the answer is in
the same place whatever it is. A step with nothing to say is left out, never
moved.

| | A drink | A region | A bar | A person |
|---|---|---|---|---|
| **1. What it is** (the title's place) | Type and build; coordinate and region | Gloss; the four regions | Its line; site, address, hours | Leanings; coordinate and pours |
| **2. On your map** | `Comparison`, what you said of it, its rating row | `Comparison`: how many of your top ten are here, your ratings here | The menu's order is this, said in the line under the title | `Comparison`, and where you part |
| **3. Its list** | The build | The drinks | The menu | Their menu; on your own link, your pours first |
| **4. More like it** | Near it on the map | What they share | Patrons' photos and pours | Someone to compare with |
| **5. Background** | About, On the record, Sources | About, On the record, Sources | Report | Report |

With no taste to compare, step 2 keeps its place and says what it will hold
(`NoComparison`). A page with no script (`/drinks/<slug>`) can't know who is
reading, so it always says that. A bar from OpenStreetMap has no list, only
its details.

| Screen | Its button |
|---|---|
| Anywhere | Scan a menu, or for a guest Add a menu; Rate a couple of drinks, straight after the questions; with someone on the map, Pick and the best for everyone |
| Someone's map, or their list with no taste of your own | Find one for both of us (all of us, with more) |
| No coordinate yet (the cold state, a drink, a region) | Find your coordinate |
| A bar | Pick and the open row's drink, or the best match with none open; Rate and the one you're having; Scan a menu while it is empty, to a member; Find my drink with no taste yet, and none while it asks; Keep building my map on the made-up bar's menu, after [a first guess](#a-first-guess) |
| The front door | See how it works |
| How it works | Answer two questions; Open your map, to someone with one |
| A drink | Pick this |
| Rating a pour | Log it |
| Signing in | Sign in with Bluesky, under the line saying what is saved is public |
| Drinks you already know | Save 3 ratings, once there are any |
| A drink's page, a bar's page, For bars | See where it sits for you, Rank this menu for you, Sign in as your bar (See your site, once claimed) |

A region once you have a coordinate, Your pours (with one) and the questions have none, and no foot. A page gives
its button as `MapPage`'s `action` slot. A form among others on a page (For
bars, Connections) keeps its own button beside its fields. The
questions set their title a size smaller on a phone, so that every plate fits.

## One row that opens

On a page of controls, anything not needed at once is a row that opens in
place (`DisclosureRow.tsx`): what it is, a line saying how it stands, and
one word to open it (Show, Review, Change). It is a native `<details>`, so it
needs no script, and the server sends it open when what is inside needs
another look. Connections, Reset your taste and a claimed bar's `/bars` are
built from it.

`/bars` is one address with two pages, and the server decides:

- **The pitch** (`BarPitch`), to anyone without a claimed bar: what they get,
  each thing with the made-up bar as its example. Signed in, the claim form
  follows (`ClaimBar`): name and menu, the rest in a row.
- **The dashboard** (`BarDashboard`), to a claimed bar, with no pitch: its
  name and its site's address, a row for each thing it can change with the
  menu first, then what its patrons share with it. Its button is See your site.

## The bar's site

`/bars/<handle>` (`BarSite.astro`) is the one exception to One kind of page:
it is the bar's page, for its guests, so it has no map, app bar or card.

- **One layout for every bar**, with the bar's name, words, menu, one photo
  and one color in it. No themes: a new wish is a change to the layout for
  all of them, or no change.
- **The color is a ground, never ink** (`bg-site`, `btn-site`): it fills the
  band at the top, and `inkOn` (`venue-look.ts`) picks black or white to read
  on it, so no color a bar picks can be illegible. `siteStyle` sets the two
  tokens on the page's root; with none chosen they are forest and paper.
- **No words over the photo.** Without one, a line drawing of a glass takes
  its place.
- **It says who published it** in the foot, and that Cotidal hasn't checked
  them, until the bar's domain is matched ([Verification](data-model.md#verification)).

## The app as a chart

The screens show what the model knows rather than describe it: your terrain,
what put each drink where it stands, your track, what a rating did to the drinks near it,
and the ground tightening while the questions run.

- **Signed out is one thing per screen:** a question, or the way to them. A guest with
  a coordinate sees what a member sees; what signing in keeps is said once,
  after the first pour.
- **Which way and how far, never a predicted score.** The filter's
  prediction sits near 9 for anything close, so it is never a forecast.
  Direction words are the axes': richer or crisper, sweeter or more savory.

## The questions (`/questions`)

A page of their own on the same map and card. A first visit is questions →
reveal → the map and its picks → a couple of drinks from memory. The map draws the ground the
answers so far make (`buildTerrain` with no pours), faint and wide while unsure and
tighter as they agree; at the reveal the point settles on that hill, on
the reveal ground. On an upright phone or tablet the map is
the full width (`rest="quiz"`), and the card scrolls up over it to the plates that
don't fit below (`tests/quiz-flow.spec.ts`). The address says what
they are on the way to (`?drink=`, `?region=`, `?venue=`, `?known=`), and they finish there;
someone with a coordinate already goes straight on to it. A menu left open is opened again
(`/?resume=1`). `?startover=1`, from Reset your taste, replaces the coordinate and
clears the device first. Skipping lands on the map's cold state. What follows each plate is
fetched while the question is read, so a tap rarely waits; when the next
question can't be reached, the plate stays chosen and a notice over the question
offers **Try again**.

**A later visit adds to the taste already there**, from **Answer more
questions** at the foot of the list. It asks three questions not asked before,
those that would tell the most, on your own map as it changes, what you have rated named on it. Skip becomes **Done** after
the first answer, which stops there and keeps what was said. Everything rated still
counts: the coordinate is worked out from every answer, then the pours are replayed
from it (`with-answers.ts`). It ends by saying which drinks rose and fell, as a
rating does. With none left to ask, it points to Drinks you already know. If a
member's account can't be read, nothing is asked, since new answers would leave the old ones behind.

### A first guess

Two questions, asked over an open menu, for someone with no coordinate
(`useFirstGuess`, `FirstGuess.tsx`; `tests/first-visit.spec.ts`). The menu is there to read first, and **Find my
drink** opens the questions: each answer covers a quarter of the map (`GuessPlates`), and what is asked is in the card (`GuessQuestion`); `?guess=1` opens them on
arrival, which is how a bar's page (`venueGuessHref`) and How it works
(`sampleGuessHref`) lead here. Until both are answered
no drink, no region's name and no menu shows, on the map or in the card, so an
answer is about a flavor and nothing else. Then the map comes back with the menu
ranked on it. **Not now** puts the questions away.

The same two questions are asked over a list made with someone else
(`asksOver`): the button on a friend's page (`togetherHref`) leads here. Someone
with a coordinate is asked nothing and has the list at once. The friend, and the
type of drink if one is chosen, stay through these questions and the full ones.

- **One flavor to reach for, one to send back** (`OPENER_IDS`), never a drink's
  name. The first question's four answers are where they lie on the map. The second
  rules out smoke, bitterness or licorice and says little else of where someone
  sits; it asks about sour in place of bitter to someone who just reached for
  bitter. "None of these" is no place on the map, so it is a button in the card.
  They open the full questions too.
- **It is said to be a guess.** The drink at the top is "A first guess, from two
  answers", with what is in it that they may avoid and haven't settled. Until
  more is answered or rated, every drink says how it tastes in the axes' words
  ("Rich and very savory"), not which way it lies from a taste two answers old.
- **The answers are kept as any first visit's are** (`place`), so the taste is
  there for the next bar. **Answer a few more** goes on from them: the questions
  start at the third, finish as a first visit does, on the reveal, and lead back to the menu.
- **On the made-up bar's menu nothing is picked**, since nobody is having
  anything there: its button is **Keep building my map**, and **Use a real
  menu** is the quiet link. The questions don't lead back to it.
- **Why a menu is hard to read** is a quiet link beside it, to the taste science on
  How it works. The questions here say none of it.
- **Signing in is offered once something is picked**, not before.

**The picks come before the next ask.** The reveal's button, **See my taste
map**, opens the map with what to try next (`/?placed=1`), never a form; **Add
a menu** is the quiet link beside it. There, with nothing rated yet, the card's
line and its one button ask for a couple of drinks from memory. It asks once:
opening the list, or a reload, gives the button back to **Add a menu**. Someone who came for
a drink, a region or a menu goes on to that and is not asked.

**Drinks you already know** (`KnownDrinks.tsx`, `useKnownDrinks`) is what that
button opens, and is always at `/?known=1` and at the foot of the list. It lists eight staples, the
ones whose rating would fill in the most of the map (`drinksToAsk`), with more on
request; a drink tapped on the map or found in the search joins the list, a brand
by its own name over its kind; another brand of that kind takes its row, unscored. A
tap on a drink you have had opens the nine cells under it; one you don't know
is left alone, which says nothing about it. The foot says how much of
the map is filled in, once something is: never 0%. Scores are drafts: the map
answers each at once, any can be changed or cleared, and **Save** keeps them
together as ratings from memory. Skipping is one tap and is not asked again.
A chat's link (`/?known=<slug>,<slug>`; `docs/mcp.md`, Listing drinks someone
knows) lists the drinks named there instead, the first ready to score.

Signing in is one screen, `/sign-in` (`ConnectForm.astro`), from everywhere:
a plain form post, enhanced by `<bsky-sign-in>` (remembered accounts, handle
suggestions), with its button at the card's foot. Going to Bluesky leaves the
page whatever asked for it, so a sheet over the map would keep nothing. A
sign-in that fails there comes back to `/?auth_error=`, which sends it to
`/sign-in` to say why. Above the button it says that what is saved is public
(`connect.publicNote`).

A sheet (`Sheet.tsx`, who is on the map) opens on itself rather than its field
on a touch screen, and sits above the keyboard once a field is tapped.

## Signed in, signed out

Everything works signed out, on the device; signing in moves the record into
the member's account. The server says which (`accountFor`, passed to every
island as `member`), so nothing guesses or flashes. A member's first visit
writes what they did as a guest (coordinate and answers) to the account,
unless it already has a coordinate, and brings over their pours and their
ratings from memory, each when the account has none of that kind.

| | Guest | Member |
|---|---|---|
| **The map** | Before a position: every drink, search, **Find your coordinate**. After: everything | Everything |
| **Rating** | Moves the coordinate here; pour kept on the device (`guestPours`) | Written to their repository, with detail fields and cross-posting |
| **Rating from memory** | Kept on the device (`guestRecollections`) | Written to their repository |
| **Your pours** | Track, pours and ratings from memory (each can be removed), what signing in keeps, Reset your taste | The same, on their own link, with the ways to compare and share |
| **Your link** (`/p/<handle>`) | — | Your map as others see it, then only for you: your pours, Compare palates (people you follow, or a handle via `GET /p?handle=`), sharing, Reset your taste |
| **Reset your taste** | In the card (`/?pours=reset`) | `/reset` |
| **Connections** | Sends to `/sign-in` | Chat assistants, posting to Bluesky, revoking Cotidal's access |

Signing out forgets the device's copy (`forgetDevice`) but keeps remembered
accounts (`atproto-cf-auth:recent-accounts`).

## The map (`/`, `Explore.tsx`)

**The map** (`PalateMap.tsx`, `map-marks.ts`, `map-draw.ts`): [the one map](#the-one-map), framed on a ruled
ground running to the window's edges; **your terrain** as a
wash (sage to forest where high, terracotta where you rated low, paler where
nothing supports it) with dashed contours; the drinks the view draws as rings
(the staples, or a filter's own; `docs/map-first.md`, What the map draws);
your menu named; your pours
in terracotta, filled at 7+, named with your rating ("Negroni · 9"); what you rated from memory as a fine
terracotta ring, its name in regular weight, until a pour of it fills it in. Labels
go by priority (the open drink, a bar's pins, your pours) and drop where they
would overlap. A tap takes the nearest mark within reach. Your point is not
drawn. On an upright phone the map is always the full width, on every page and however
short the screen (`tests/layout-shell.spec.ts`), and the card rests below it; from
`lg` the card is a panel down the left.

**Drawn by the server, to scale.** One SVG whose viewBox is the map; the
terrain's shading is alpha masks (`groundMasks`, `alphaMask` in `map-draw.ts`, PNGs
from `png.ts`) filled with token colours, running to the map's frame. Marks and labels are HTML over the
plane in percentages (`planePercent`) on a paper halo (`.halo-card`); the
server places labels for `NOMINAL_SIDE` and `/` re-places them once
measured. Screen geometry is CSS (`.map-screen-*`), so nothing moves when the
script arrives. `MapScreen` is `live` on `/`, `static` elsewhere.

**The card** opens as every card does ([The card's places](#the-cards-places)),
its title the [place](#a-place-is-the-title). Drink-type filters
(`Cocktails`, `Wine`, `Beer`, `Cider`, `Seltzers`, `Spirits`) open from the
filter as a row of chips (an active chip stays visible when collapsed); opening
it puts the search away, and the search it, since each says what the map draws. An empty menu
has neither. The
filter narrows what the map draws, and stays on under a drink opened from the
list, whose card doesn't show it. An open bar's menu takes the same type, and
the same people. It holds one of:

- **Anywhere:** a waiting pick, when there is one, then one list of what to try
  next (`useHomeList`, `nextDrinks`), numbered as the map's pins: three close
  to your taste, then three **Worth a shot**, further out where a rating would
  teach most and you would still likely reach. None you have rated (those are
  Your pours) until there is nothing else, and no two near enough to be the same
  suggestion (`APART`). The first four are listed and pinned, and **More
  drinks** adds the rest to both. Under them, **Bars near you**, the three
  nearest; **More bars** opens the places. With people on the map it is one
  list for all of you, with no bars. Under it all, a quiet **Rate drinks you know**, and **Your pours** beside it for a
  guest. In a menu or a search, a drink you have rated shows your rating
  (`Manhattan · 9`). The cold state before a position.
- **Your pours (`YourPours.tsx`):** reflection rather than finding, so it
  leaves the list. For a member it sits at the head of their own link
  (`/p/<handle>#yours`); a guest's live only on the device, so they open in
  the card (`/?pours=1`), with what signing in keeps, Reset your taste and How it
  works; with no coordinate and nothing rated, that address is the cold state.
  Reached from a member's menu, the foot of a guest's list, and
  **See your pours** after a rating. Both draw
  the same log, `PourLog`: figures, `TrackFigure`, `PourLedger`, `Recollections`.
- **A drink** or **a region**, in [the one order](#one-order). A drink on the
  same spot as another is first in **Near it on the map**. A drink's rating row
  is **Had it? Rate it**; with no coordinate yet, **Rate this** is a quiet
  link over the button at the foot (beside it on a short phone, `short:`), and opens the form on the drink. Nothing
  is kept until a pour is logged: only that puts a guest on the map, measured from the
  centre. Ringed on the map.
- **A bar's menu** and **rating a pour** (below).

**Ranking** is by height on your terrain (`scoreDrinks`, `relevanceOf`):
bands of `HEIGHT_BAND`, highest first, and only within a band do tags, a good
pour at this bar and trained tolerances order. One rated 3 or less comes off.
No 0–100 score, no distance in a row.

**Search** covers drinks (name, alias, ingredient) and bars (yours, near you,
any name typed), the whole library: what is ranked for you first, then
drinks your menu leaves out (one you avoid, or rated low), which a search
still finds (`searchLibrary`). While it finds drinks the map draws them,
named, in place of the staples; finding none leaves the map as it was. With a
bar open the box searches its menu. Words that say what a drink is like are
[asked about](generation.md#asking-in-your-own-words), on a tap, and the map draws what fits.

**Bars near you** come from OpenStreetMap's own search, Nominatim, which our
server asks (`POST /api/nearby`, `src/lib/drinks/osm.server.ts`): up to 40 bars and pubs within about
1.2 km, listed under home's drinks and among the [places](#a-place-is-the-title). Nothing is
asked until **Show bars near me** (unless the browser already allows it). The
point leaves the device rounded to about 100 m, goes on to OpenStreetMap without who
asked, and is not kept or logged; the list says so.

## The return (designed, not built)

**Comparing appears only when the ranking can't decide.** When two or more
drinks share the top `HEIGHT_BAND`, the list opens with them as one block
(About even for you), each saying how it differs from the others: which way
(crisper, richer), known or new, what is in it, the pour behind it. Never a
score. One drink clearly ahead: no block, and the top row is the pick. Open:
how often the top band ties (count `rankMenu` over sample menus and people
before building), and whether direction alone is enough to choose by (we hold
no price or strength).

Risks to watch: most returns may be at a bar before ordering, in which case
offer the last bar if recent (Still at …?) rather than ask for location; if
the share of picks rated falls, the inline cells shrink to a strip above the
chips; a re-ranked list can look jumpy, which naming the drink that rose
answers.

### Idea: place it yourself

After rating, the person could drag the drink to where they think it lands on
the map. Two uses: **for the person**, where they put a drink against where
we placed it says how they read the axes (their crisp may be our rich-ish),
which the terrain could correct for; **for everyone**, many placements of one
drink are a crowd check on `placeStyle` and the hand placements (2.9 points
RMS), and a placement for drinks we have never placed.

Pressure points before building:

- **Anchoring.** Asked with the ring drawn, people copy it. Ask before the
  ring shows, which means the drink's mark is hidden for that step.
- **Homework.** It is a second task after a rating; optional, occasional (a
  drink they have never placed, one where the placement is least settled),
  never every pour.
- **The map doesn't pan and a tap scrolls to the top** on `/`; a drag on a
  phone competes with the card's scroll, so it needs its own state with the
  card lowered.
- **A record holds what its author said.** A placement is that, so it fits,
  but it needs a lexicon field (integer tenths, like every coordinate) before
  any code; pooling placements is the app view's job, and moving a drink by
  the crowd would move every terrain built on it, so it informs placement and
  never edits it silently.
- **What it measures is perception, not taste,** so it calibrates the axes,
  never the hedonic model.

## Connections (`/connections`, `ConnectionsPanel.astro`)

What can use your account, and how to stop it: the chat assistants you let in
(and how to set one up), posting to Bluesky while it is not yet allowed, and
revoking Cotidal's own access, last, behind a disclosure and an explicit
checkbox. Everything about your map is on your own link instead
(`/p/<handle>`): sharing it, its permanent link, and [resetting it](#reset-your-taste).
Both are links, disclosures and form posts, with no
client script.

## Reset your taste

From the foot of Your pours, one screen drawn twice from `ResetTaste`: a
member's is a page of form posts with no script (`/reset`); a guest's is in the
card (`/?pours=reset`, `GuestReset`), since only the device has their taste.

- **Mildest first, in two groups.** Change: what you avoid, retake the
  questions. Clear: ratings from memory, pours, everything. A row with nothing
  to clear is not there.
- **Nothing goes in one tap.** Each is a row that opens on what it does, what
  stays, and that it can't be undone, with the button under that. Clearing
  everything also needs its box ticked.
- **It comes back here** and says what happened. A guest who clears everything
  is a stranger again, so they land on the front door.

What each deletes: [data-model.md](data-model.md#removing-ratings-and-resetting).

## A bar's menu (`MenuView.tsx`, `menu-rank.ts`)

A bar opened from search, the [places](#a-place-is-the-title) or its own site,
or a new menu (**Scan a menu**, `/?menu=1`), fills the card.

**One list, and the map is numbered from it.** `buildBarView` makes the rows
and the pins together, so a filter or a companion that reorders one reorders
the other. A row has the drink's number, name, price and one short reason;
what is in it is in the open row. A drink is called what the menu calls it. One
kind under two names (White Claw and Truly, two Lambruscos) is two rows and one
spot on the map, so they share its number and its pin; each opens, is picked and
shows a rating as its own (`lineKey`). Every other drink on
the map fades to a speck, and a name never covers another pin's number.

- **Ranked for you** (`rankMenu`), with the best match in terracotta and every
  row shut. **With no taste yet**, the menu as printed, every drink pinned and
  none called best.
- **Which way each drink lies from your taste**, and how much, in words on its
  row: "right around your taste", "a little crisper", "much sweeter"
  (`degreesTo`), from the nearest of your hills, so it means as much to someone
  in the middle of the map as at its edge. Not on one you have rated, which
  shows your rating. One you liked right by it says it better: **Like your
  Manhattan** (`noteFrom`, `drink-note.ts`). Never an axis to sort by: that puts the map's extremes
  first, whoever is reading.
- **One row is open at a time:** what is in it, any rating of yours behind it and the
  way to the drink's own card if it has one; the card's button picks it. A tap on the row, its pin or a
  search result opens it, and brings it into sight.
- **The bar's own drinks** are placed by an estimate (`docs/generation.md`,
  Placing any drink) and say so in the open row and on the map, where their pin
  is an open dashed ring. A line that says too little is last, unnumbered and
  marked **Not on the map**.

**Reading a menu and putting one in are apart** (`MenuEditor`). A menu you
typed, pasted or scanned has **Edit this menu** at its foot, and starts there
when empty; one the bar put up (`Venue.published`) has **Something missing?**,
which adds lines and takes off only those. A member can **Scan a menu photo**
(`/api/menu/capture`, `docs/generation.md`); a guest is offered sign-in for
it. A photo that was read can then be posted (**Post this photo**,
`PostPhoto.tsx`): what becomes public and what the bar may do is said above
the button.

**Pick this** keeps the pick on the device (`pick`, `device-store.ts`, with its
timestamp), and you stay on the menu: its row says **You're having this**, and
the button rates it. **Didn't have it** is in that row, open. The open bar stays there too (`openBar`, `OPEN_BAR_TTL_HOURS`)
until left or a few hours pass: a reload opens it again, but a link to `/` is
the whole map, with that bar first in its places (`arrivalFor`).

**Drawn once.** The server reads a bar in the address (`?venue=`) and draws its
menu with the page. It knows whether there is a taste to read but not what it is
(`tasteExpected`), so until the browser has read it the list waits
(`waiting`) instead of asking for a coordinate or changing order.

A bar picked from bars near you carries its point through the pick, the draft
link (`lat`, `lon`) and the form, and the pour records it as `venue.address`
(`community.lexicon.location.geo`, strings not floats), only while the pour is
still at that bar.

**It orders nothing.** The interface never says *order*: you pick, the
bartender takes the order.

## Rating a pour (in the card)

**A drink's rating row (`DrinkRating.tsx`)** is the same nine cells as a
waiting pick (`RatingCells.tsx`), under a choice of **Having it now** or
**From memory**. It opens on a pour at an open bar and on memory otherwise,
so someone browsing never logs a pour they didn't have.

*From memory*, one tap keeps a recollection (`useRemember`; what it counts
for is `docs/data-model.md`, Pours and recollections). There is no reveal:
the drink stays open, and the row says what the rating did in a line or two
(`rememberedLine`), as the map shows it.

*Having it now*, one tap logs the pour (`entryFromDraft`)
and shows `Moved`; **Done** returns to the drink, now with your last pour.
The row says where the pour is: at the open bar, or at home with none
open; **Somewhere else** opens the full form with the place left to say,
and **What was off** and **More detail** open it on the drink.

**A waiting pick (`WaitingPick.tsx`)**, one made at home or at a bar since put
away, leads the list with its rating: the
drink, the bar, how long ago (`pick-age.ts`), and the nine hedonic cells
inline in the strip. One tap logs the pour through `useRatePour` and shows
`Moved` directly without scrolling the card up, so on a phone the map stays
in view. **Another** logs a reorder (`wouldOrderAgain: true`) and keeps the
pick waiting for the next round; **Didn't have it** clears it with no rating.
**What was off** and **More detail** are optional and open the full
`RatePanel` (which scrolls the card up). After about 12 hours it asks in the
past tense (last night) and offers **Set it aside** instead of **Another**
and **Didn't have it**.

`RatePanel.tsx`, where you found the drink; the whole card on a phone;
the way out names it. A missing answer (drink, bar or "At home", rating) is
said under its field, which takes focus; only the server's answer sits under
**Log it**. `useRateSheet` and `useRatePour` give it its own coordinate and
pours, so a pour updates the map and card in place.

**URL contract.** `?rate=<drink>` opens it on that drink (`?rate=` alone: the
nearest); `?draft=1&drink=…` on a draft (`pour-draft.ts`; a chat's
`draft_pour` link). Read once on arrival; in-app triggers call `open()` and
load no page. Closing or logging removes the request from the address
(`history.replaceState`), keeping any other query.

One form (`PourForm.tsx`): nine cells for the 9-point hedonic scale; "What
was off" as axis tags; spirit, glass, garnish and sensory sliders under "More
detail" for members. Logging replaces it with `Moved.tsx` on the reveal
ground: **29 drinks rose** (or fell), the three that moved most, how much of
the map is now clear, and what changed on your menu. It is measured from the
terrain before and after (`ratingEffect`, `src/lib/palate/rating-effect.ts`),
never read off the score: a 7 where the map stood higher lowers its
neighbours, and the screen says why. **Held.** is a rating that moved no
other drink enough to count (`HEIGHT_BAND`). The map draws the drinks that moved in place of the staples, names
the top three. **Done** returns to the open bar's ranked menu
when the pour was rated at that bar (re-ranked by the pour, with a notice
naming which drink rose, `risenDrink` in `open-bar.ts`), or to the list
otherwise, which already shows the pour and has dropped the waiting pick.

---

## Strict Enforcement Architecture

**ESLint** (`eslint.config.mjs`), as errors in `src/pages/`, `src/layouts/`
and `src/components/`:

- No arbitrary values (`bg-[#hex]`, `text-[13px]`), raw colours, or opacity
  modifiers (`text-foreground/80`): give a translucent colour a token.
- No Tailwind type sizes (`text-xs`…`text-2xl`) or `tracking-wide*`: use the
  named roles and `tracking-label` / `tracking-wordmark`.
- No hand-built forms of a component: a spelled-out focus ring, primary or
  outline button, condensed caps (`label-caps`, `link-go`, `link-quiet`), inline link
  (`link-inline`), section heading (`SectionTitle`), labelled field (`Field`)
  or ruled state line (`Notice`).
- No words in markup: JSX text, or a literal `placeholder`, `aria-label`,
  `title` or `alt`; strings live in `src/lib/copy/`. Not covered: a sentence
  built in a variable, and the quiz questions and prose, which keep words
  beside data on purpose.
- View-model boundary: `src/components/` may only import types (never runtime
  functions) from ranking, terrain, comparison, tracking, and menu-audit
  modules (`src/lib/palate/{terrain,compare,overlays,track,palate-state,taste-reading}`,
  `src/lib/drinks/{menu-rank,menu-audit,open-bar}`). Screen views are assembled
  by pure, isomorphic functions in `src/lib/views/` (no React, no
  `device-store`, no `*.server.ts`).

**Stylelint** (`stylelint.config.mjs`), as errors in `src/**/*.css` and the
`<style>` of any `.astro` file:

- No colour written out (`#hex`, `rgb(…)`, `hsl(10 20% 30%)`, `white`) except
  where a token is defined: a custom property. Everything else is
  `hsl(var(--token))`.
- A `font-size` is a step of the scale (`var(--text-ui)`) and a
  `font-family` a face (`var(--font-body)`), both from the `@theme`.
- A media query names a breakpoint (`width >= theme(--breakpoint-lg)`), so
  it changes where `lg:` does. Container queries measure their own box.
- No `!important`.

A length the layout and the markup share is a token in the `@theme` too
(`--spacing-app-bar`, `--spacing-card-panel`, `--spacing-card-inset`), used
as a class (`min-h-app-bar`) in one and `var()` in the other.

**Static analysis** (`npm run check`): lint, `npm run lexicons`,
`astro check`, `tsc --noEmit`, `knip`.

**Tests:** `tests/landing-static.spec.ts` (no script on `/`, a drink's page or
`/sign-in`; the front door's one action on a phone's first screen; regions as
filters; sign-in with JavaScript off), `tests/visual-identity.spec.ts` (paper
`rgb(244, 241, 230)` and forest ink `rgb(35, 52, 43)` computed as tokened),
`tests/unit/class-merge.test.ts` (`FONT_SIZES` equals the `@theme`'s sizes),
`tests/unit/drink-content.test.ts`.
