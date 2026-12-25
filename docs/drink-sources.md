---
summary: Outside sources that could supply drink profiles, names and recipes (TheCocktailDB, API Ninjas, Wikipedia, Wikidata, BJCP), what each gives and on what terms, checked November 2026; the Wikidata candidates script; how cider is placed.
read_when: Adding drinks in bulk, importing recipes or style figures, or considering any third-party drink data.
---

# Where new drinks come from

A drink is placed from its style (`src/lib/drinks/placement.ts`): body,
residual sugar and structure (tannin or hop bitterness), or for a cocktail
its ingredients and amounts. Names and aliases help on their own
(`matchDrink`); a generic name is an alias of the one drink menus most often
mean by it (a plain "Spritz" is the Aperol Spritz), until the family has
drinks of its own to tell apart (Campari, Select, Cynar and other spritzes). Prose is never taken from a source (AGENTS.md, Drink and
region prose). **Nothing is called at runtime:** a source is read once, by
hand or script, and what is kept is checked and committed. Re-read terms
before relying on any of these.

## Cocktails

**TheCocktailDB** (`thecocktaildb.com/api.php`): name, category, glass,
instructions, image, up to 15 ingredient/measure pairs, optional `strIBA`;
user-contributed. Terms: API content may be copied and modified; no scraping
the site; free use is for development ("you cannot publish apps to an
appstore unless you are a paid subscriber"); paid use must credit it.
Premium is a one-off $10. Whether a website is covered free is unclear: if
its data ships, buy the key and credit it.

**API Ninjas Cocktail** (`api-ninjas.com/api/cocktail`): search by name or
ingredients, up to 10 results with ingredients and instructions; no
commercial use on the free tier. It reads like IBA specifications, so go to
the IBA directly.

Neither gives a position. Their use: candidate cocktails and ingredients, to
check against bar manuals, and amounts for any later attempt at placing
a cocktail from its recipe (Placing a cocktail, below).

**Wikipedia** (`List_of_cocktails`, `List_of_IBA_official_cocktails`): an
index, never a source. Its text is CC BY-SA, so close paraphrase would make
an entry share-alike; its recipes are often uncited and change between
edits. Use it for which drinks exist and what else they are called (names
are facts), and follow its citations to the primary sources an entry cites.
The IBA list is the trade's own canon, in three tiers (The Unforgettables,
Contemporary Classics, New Era Drinks).
Each spec is a page at `iba-world.com/iba-cocktail/<slug>/` (amounts in ml,
method, garnish, and notes on variants), read with a plain GET once
`iba-world.com` is an allowed host; it is the source most drink entries cite.
Every drink on its list is on the map (matched by `matchDrink`, some by
alias: Lemon Drop Martini, Fernandito), most placed by hand without an
entry. Not on its list, so without an entry until another primary source is found:
Batanga, Tequila Sour, Cantarito, Vampiro, Mexican Martini, Tequila & Tonic,
Michelada and Ranch Water.

**Wikidata**: structured data under CC0 (no attribution, no share-alike;
`Wikidata:Copyright`), and the better bulk source. A cocktail item carries
`P31` `Q2536409` (IBA official cocktail), `P279` `Q134768` (cocktail),
ingredients as `P186` (made from material) with amounts in parts as `P1114`
(quantity) qualifiers, and `P9056`, its TheCocktailDB id. The Negroni
(`Q1401202`) is 3 : 3 : 3; the Margarita (`Q657621`) is 3.5 : 2 : 1.5. Those
parts are the input a placement by amounts needs, and cross-check what a
spec in an entry says. Coverage beyond the well-known drinks is unchecked.

Reading them: the MediaWiki APIs (`api.php`) rate-limit the cloud sessions'
shared address. A page's raw text (`index.php?title=…&action=raw`) and an
item's JSON (`Special:EntityData/<Q>.json`) were served. A bulk pull goes
through `query.wikidata.org` (SPARQL), one class a query with the class as a
constant: through `VALUES` the service times out. Hosts must be allowed in
the environment's network settings.

**The candidates script** (`scripts/wikidata-candidates.ts`) reads cocktails,
beer styles, cider and perry, and hard seltzers and alcopops, and lists
against `matchDrink`: the other names Wikidata has for drinks on the map,
names that reach two drinks, and what is not on the map (with ingredients in
parts), brands apart. It writes nothing to `data.ts`; `--save` keeps the
answers to re-read with `--from`. Read December 2026, with an English label:
706 cocktails (153 on the map), 183 beer styles (16), 31 ciders and perries,
19 seltzers and alcopops, mostly brands. Commons (`commons.wikimedia.org`)
is photographs, each under its own licence, and not a source of data.

Its other names need reading, not importing: beside the useful ones ("cosmo",
"G and T", "Scrumpy") are wrong ones (the Caesar as "Red Eye") and typing
slips. Beer styles carry no figures (no ABV, IBU or gravity): only names and
identifiers, so a style's profile still comes from the BJCP.

RapidAPI's "Alcohol and Brewery APIs" is a marketplace, not a source; none of
it carries sensory figures.

## Placing a cocktail

How a bar's own drink is placed as a whole, and how sure we are of it, is
`docs/generation.md`, Placing any drink. This is its ingredients alone.

A house cocktail is placed from the ingredients a menu lists
(`placeDirectional`), and a wine or beer from its style (`placeStyle`,
2.9 points RMS). Placing a cocktail from its amounts, the way a style
places a wine, was tried and does not beat the first
(`scripts/placement-spike.ts`, November 2026):

- **What was tried.** A table of what each ingredient holds per ml (alcohol,
  sugar, acid, bitterness, savouriness, fat, aged character, sparkle); each
  drink's makeup after dilution by method; a ridge fit of x and y to the 94
  hand-placed cocktails with amounts in their entries, each scored held out
  of the fit. Balance terms (log sugar, sugar against acid) and a
  nearest-neighbour fit were tried too.
- **What it found.** 4.9 points RMS at best (5.0 linear, 5.4 neighbours;
  8.5 for every drink at the mean), against 4.9 for `placeDirectional` on the
  same drinks it was set from. About 3.5 points on each axis.
- **Why.** The largest misses are hand placements that carry something the
  makeup does not: the Penicillin's smoke, the Americano's crispness, the
  Cosmopolitan, Aviation and 20th Century placed rich though shaken and
  sour. Under 3 would need the hand placements revisited, not a better
  model. A menu drink named as a variation of a classic (its spec supplying
  the amounts) waits on this.

## Styles

- **Beer:** the BJCP Style Guidelines give OG, FG, IBU and ABV per style; FG
  stands in for residual sugar and IBU for structure, replacing the typical
  figures in `data.ts`. Confirm the guidelines' terms first.
- **Wine:** no API gives residual sugar or tannin. Use appellation rules (EU
  law sets sparkling sugar categories) and producers' technical sheets.
- **Cider** (December 2026) is placed as a wine is: body, residual sugar,
  and tannin as structure (the bittersweet apples of English and Norman
  cider). Nine styles, from dry to ice cider, with the figures typical for
  each; check them against the BJCP cider guidelines (dry, medium and sweet
  by gravity) and appellation rules (Québec's for ice cider, the AOP
  Pays d'Auge's) before an entry is written. No cider is in `CALIBRATION`,
  so a hand placement of one or two would show whether the wine-and-beer
  fit carries over. A plain "Cider" or "Hard Cider" on a menu is the
  off-dry kind. A canned brand is an alias of the kind nearest its
  label's sugar, not the kind on the can: Austin Eastciders Original Dry is
  8 g in 12 oz (23 g/L), so off-dry; Angry Orchard Crisp Apple (26 g in
  19.2 oz, 46 g/L) and Downeast Original Blend (14 g in 12 oz, 39 g/L) are
  sweet (retailers' label listings, December 2026). Name the flavour, since
  a brand's others differ; add one only with its label's figure, and its
  maker in `src/lib/drinks/producers.ts`, with a domain only once seen to be theirs. Cider is its own kind in the terrain (`kindOf`): a rating of
  one carries to wine and beer at `KIN_ACROSS`, as between those two.
- **Seltzer** (December 2026) is the type for what is sold by the can as its
  own kind: hard seltzer, hard lemonade and hard iced tea (Wikidata's hard
  seltzer and alcopop). Placed by style from the sugar on the can's label,
  typical for the kind (a seltzer 1–2 g a can, a lemonade or a tea 20–35 g;
  check the labels before an entry). Tannin from the tea is structure. A
  brand (White Claw, Truly, Twisted Tea) is an alias of its kind, since
  every can is ordered by its brand; a canned cocktail (a canned Negroni)
  stays the cocktail. In the terrain it is the same kind as cocktails and
  spirits: a can of seltzer is drunk as a highball is. Chu-hi waits: as
  mixed at an izakaya it is a shochu highball, a cocktail.
