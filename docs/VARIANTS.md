# Launch versions: combinations, not a price sweep

A launch version is one combination of four parameters: **audience** (who it is for), **format** (what is included, or the
product type for a digital idea), **pitch** (the angle the wording stresses) and **price**. Code: `src/variants/`.

## First generation: a balanced design
1. Levels per axis, grounded in the idea. Live, one model call (`variants.levels`) gives 3-4 audiences (taken from the
   tree's buyer types when they are known), 3 formats (offer: condition, bundle, warranty, service level; digital: three
   product types) and 3 named pitch angles with one line on what the wording stresses. Mock uses fixed templates.
2. Prices are computed, never asked for: 0.6x, 0.8x, 1x and 1.25x the anchor (the typed price for an offer, else the
   model's typical price, else EUR 3 / 9 / 19 / 49), whole euros, at most `MAX_PRICE_CENTS`.
3. `balancedDesign` assigns the 24 versions: every level of every axis appears equally often (within 1), and every pair of
   axes co-occurs as evenly as 24 rows allow (4 x 4 cells hold 1 or 2 each, 3 x 3 cells 2 or 3). Seeded by need and
   generation, so mock runs repeat exactly; the exchange search finds an orthogonal array when one exists.
4. Copy is written per combination (`variants.copy`, 6 versions per call). An offer always sells the founder's product
   (product type `other`, the product named in every title).
5. Each variant stores `levels` (`{id, label}` per axis); older stored ones have none and `levelsOf` derives them.

## Later generations
- Children of a winner, in order: a **cross** (its audience and format, a surviving partner's pitch and price), a
  **single-axis** change on the axis with the largest spread so far (live: the model proposes the new level), then a
  **two-axis** change. Each child records `changed_axes` and a readable `mutation` ("cross: pitch -> saves money, price 200 -> 250").
- Population, kill and breed rules are unchanged (`RULES`). Fresh top-ups are a new balanced design.

## Reading the result: `axisEffects(variants, observations)`
Per axis and level: versions, visits, buys, buy rate; per axis the main-effect spread (best minus worst level rate), and the `top` axis. Takes agent decisions or sales with exposures; only versions with stored levels count.

## Why balanced combinations
In a price sweep (or one-axis-at-a-time children) only price varies, so nothing is learned about audience, format or
wording, and a change of audience that happens to come with a low price looks like an audience effect. In a balanced
design each level of one axis is seen against the same mix of the other three, so its average buy rate compares like with
like: four effects are estimated from the same 24 versions, with about 6 to 8 versions behind every level.

## Limits
- Main effects only: with 24 of 144 combinations, interactions (this audience likes this pitch) are not identified.
- Only launched versions get visits (5 per generation), so the visited subset is not balanced; spreads from few visits are
  noisy. The world model's scores stay the basis for picking launches.
- Gen-0 audiences come from the model or templates (buyer types are drawn in parallel); later ones from the buyer types.
- Children and new levels break balance over the whole tree; read `axisEffects` per generation for a clean comparison.
