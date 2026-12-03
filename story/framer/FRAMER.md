# Primordial story page in Framer: paste-in guide

Hand-over for building the judges' story page in Framer. The static build in `story/` (open `story/index.html`) is the reference for layout and motion; this guide rebuilds it in Framer with the five code components in this folder.

## Components in this folder

| File | Used in | What it does |
|---|---|---|
| `PrimordialSoup.tsx` | 1 Opening, 6 Ambition (dark) | Canvas of drifting cells that divide, dissolve and move away from the pointer |
| `WordReveal.tsx` | 1 Opening, 2 Problem, 6 Ambition | Headline that rises word by word, lime underline on the last word |
| `EvolutionScroll.tsx` | 3 Evolution | Scroll-driven evolution: 1 idea, 24 versions, best 5 on sale, buyers, winners divide |
| `CountUp.tsx` | 5 Proof | Number that counts up in view, optional "A vs B" |
| `Ticker.tsx` | 6 Ambition | Slow endless word ticker |

Each file only imports `react` and `framer`, has a default export, and has property controls for colours and counts. All honour `prefers-reduced-motion` and show a still frame on the Framer canvas (they animate in Preview and on the published site).

## Tokens

| Token | Value | Use |
|---|---|---|
| Paper | `#F3F1EA` | Page background |
| Ink | `#0E0E0C` | Text, lines, the dark Ambition section |
| Lime | `#C6FF3D` | Highlights and living things only |
| Ink dim | `rgba(14,14,12,0.38)` | Second number in "A vs B", muted labels |

Fonts:
- Boska (headlines, italic for emphasis) and General Sans (body): Fontshare, `https://api.fontshare.com/v2/css?f[]=boska@400,500,700,400i,500i,700i&f[]=general-sans@400,500,600&display=swap`. Both are also in Framer's font picker (source: Fontshare).
- JetBrains Mono (small lab labels, uppercase, letter spacing 0.12em, 11 to 12 px): Google Fonts, `https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap`.
- The code components load these stylesheets themselves, so they render correctly even before the fonts are set in the site.

Type scale (desktop / mobile): hero 176 / 54 px Boska, line height 0.9, tracking -3.5%; section headlines 112 / 44 px; big stats 150 / 56 px; body 18 / 16 px General Sans, line height 1.45; labels 11 px JetBrains Mono.

## Steps

1. Create the page. Desktop breakpoint 1440 wide, page background Paper. Add breakpoints Tablet 810 and Phone 390 (see Mobile below).
2. Site settings, General, add the fonts above if not already in the picker. Optional: in Site settings, Custom code, End of head, add the two `<link rel="stylesheet">` tags for the URLs above.
3. Add the code files. Assets panel, Code, New file; name it exactly as the file (for example `PrimordialSoup`), replace the whole content with the file in this folder, save. Repeat for all five.
4. Top bar (optional, fixed). Frame, position Fixed, top 0, width Fill, height 64, padding 0 4vw. Left: "Primordial" in Boska 26 px. Centre: "SPECIMEN 001 · FIELD NOTES FOR THE JUDGES" in mono. Right: pill button "SOURCE ↗" linking to https://github.com/termvato/arctic-hack.
5. Section 1, Opening. Frame, width Fill, height 100vh, min height 640, Paper, position Relative, overflow Hidden.
   - Drop in `PrimordialSoup`, position Absolute, pinned to all four edges (Fill both). Controls: Count 240, Mobile count 110, Lime ratio 0.12, Dark off.
   - On top, a stack (vertical, gap 32, left padding 4vw, bottom aligned or centred), with: mono label, `WordReveal` (Start: On load, Text "Don't guess what to launch.", Italic end "Evolve it."), pitch paragraph (General Sans 20 px, max width 520).
   - Bottom row in mono: figure caption left, "SCROLL" right.
   - Set the text frames to pointer events None if they block the soup's pointer repulsion; the soup listens on the window, so it works under text.
6. Section 2, Problem. Frame, width Fill, height 200vh, Paper. Inside it, a frame with position Sticky, top 0, height 100vh, content centred, padding 4vw.
   - `WordReveal` (Start: In view, Size 112, Underline off) with "Every founder bets on one version of their idea." and Italic end "By gut."
   - Under it, a second `WordReveal` (Start: In view, Delay 0.6, Underline on) with Text "Nature never bets on" and Italic end "one."
7. Section 3, Evolution. Frame, width Fill, height 400vh (four screens), Paper, overflow Visible (not Hidden, not Clip).
   - Drop in `EvolutionScroll`, size Fill width and Fill height (so it is 400vh tall). It pins its own 100vh stage inside and drives progress from scroll, so do not add Sticky to it or wrap it in a sticky frame.
   - Controls: Versions 24, On sale 5, Buyer dots 80. Captions and caption texts are editable in the Captions and Caption text groups.
   - Preview to check: Imagine (0 to 25% of scroll), Sell (25 to 50%), Learn (50 to 75%), Repeat (75 to 100%).
8. Section 4, How it is built. Frame, width Fill, height Fit, padding 160 4vw, Paper. Mono label, headline, then a 4 column grid (gap 20; 2 columns on Tablet, 1 on Phone) of cards: radius 20, border 1 px Ink at 20%, padding 22. Hover effect (Framer, Effects, Hover): lift Y -8, scale 1.02, border Ink, transition spring stiffness 300 damping 30. Optional: lime dot at top right that scales in on hover.
9. Section 5, Proof. Frame, width Fill, height Fit, padding 160 4vw, Paper.
   - Result 01: `CountUp` with Value 1222, Show vs on, Compare 1026, Prefix "$", label as in the copy below. Next to it (desktop) or under it (mobile), five bars (stack of rows: mono label, bar 14 px high, radius 99, value on the right). Bar widths as share of best possible: Best 100% hatched, Primordial 77% Lime, Tuned A/B 65% Ink, 5 most expensive 42% Ink at 35%, Random 27% Ink at 35%. Appear effect: width from 0, 1.2 s, stagger 0.1 s.
   - Dataset table: 3 rows, see copy. Primordial column bold with a Lime highlight.
   - Small print under the table.
   - Result 02: `CountUp`, Value 85, Show vs off, Prefix empty, Suffix "%", label "Of the time, its final pick is a true top 3 product." Two bars: Primordial 85% Lime, Tuned A/B 67% Ink. Small print with the three dataset rates.
   - Result 03: `CountUp`, Value 49, Prefix "EUR ", label as below, and a pill button "SEE IT ON CREEM ↗" to https://www.creem.io/product/prod_2nuHkdz5tRdztAtEPWomkA (CREEM test-mode product page).
10. Section 6, Ambition. Frame, width Fill, height 100vh min, background Ink, text Paper, overflow Hidden, position Relative.
    - `PrimordialSoup` as background, Absolute Fill, Dark on, Count 120, Lime ratio 0.2, Ink `#F3F1EA` (cells drawn light on dark).
    - Mono label in Lime, `WordReveal` (Ink set to Paper `#F3F1EA`, Start: In view) "Natural selection for the" + Italic end "economy.", body paragraph.
    - `Ticker` at the bottom, width Fill. Text colour Paper, Accent Lime, Loop 60 s.
11. Section 7, Footer. Frame, background Ink, text Paper, padding 80 4vw. Big "Team Ambition." in Boska, line below, link to the repo, mono line "SPECIMEN 001 · END OF FIELD NOTES", "BACK TO THE SOUP ↑" scrolling to section 1.
12. Mobile pass (below), then Preview, then Publish.

## Mobile breakpoint notes

- Phone 390: section padding 24 px; headline sizes fall to their "Size (min)" control automatically (components use `clamp()`), set static text sizes from the type scale above.
- PrimordialSoup switches to Mobile count (110) below 760 px wide; keep it, the canvas is costly on phones.
- EvolutionScroll: keep height 400vh. Below 760 px it shows only the current caption, so the stage is not crowded.
- Evolution caption row, cards and proof bars: stacks become one column; bars go under the big number.
- Ticker size min 48. Keep the top bar to the wordmark plus the SOURCE pill (hide the centre label).
- Test on a real phone with Reduce Motion both on and off: everything must be readable with motion off (components then show the final state).

## Copy, per section

Use as written. Do not add claims. Never write "2.2x" or any multiple against random, "real sales", "real visits", "real money", "beats an LLM" or "world model". Buyers are AI agents in test mode.

### 1 Opening
- Label: SPECIMEN 001 · PRIMORDIAL
- Headline: Don't guess what to launch. *Evolve it.*
- Pitch: Type a product idea. Primordial finds which version to launch and at what price, tested through real checkout pages (CREEM, test mode).
- Caption: FIG. 1 — PRIMORDIAL SOUP, LIVE. MOVE YOUR CURSOR THROUGH IT. TOUCH IT.
- Bottom right: SCROLL

### 2 Problem
- Label: OBSERVATION 01 — THE PROBLEM
- Line 1: Every founder bets on one version of their idea. *By gut.*
- Line 2: Nature never bets on *one.*

### 3 Evolution
- Label: EXPERIMENT 02 — THE EVOLUTION (the HUD shows ROUND 01 and VERSIONS / SURVIVORS live)
- 01 Imagine: Type one idea. Claude writes 24 versions of it: each a different price, buyer and format.
- 02 Sell: The best 5 go on sale on CREEM, each with a real checkout page in test mode. Agent buyers arrive.
- 03 Learn: The versions that sell glow. The rest dissolve. Every sale prunes the market twin.
- 04 Repeat: Winners divide into the next round, until you know which version to launch, and at what price.
- Corner note: SCHEMATIC · NOT LIVE DATA

### 4 How it is built
- Label: ANATOMY — HOW IT IS BUILT
- Headline: Four organs, *one organism.*
- ORGAN 01 · SENSE, **Keenable**: Reads the live market: what people search for, buy and complain about, before a single version is written.
- ORGAN 02 · IMAGINE, **Claude**: Writes 24 versions of your idea, each a different price, buyer and format.
- ORGAN 03 · SELL, **CREEM**: Puts the best 5 on sale with real checkout pages. Test mode, agent buyers.
- ORGAN 04 · REMEMBER, **Market twin**: 200 simulated markets, pruned by every sale, so each round starts smarter than the last.

### 5 Proof
- Label: RESULTS — THE PROOF
- Headline: Measured, *not guessed.*
- RESULT 01 · REVENUE FROM THE SAME 2,000 VISITS
  - Stat: **$1,222 vs $1,026** (count up both)
  - Label: Revenue from the same 2,000 visits: Primordial vs an A/B test tuned in hindsight.
  - Bars (cosmetics shop, Oct 2019): Best possible $1,583 · Primordial $1,222 · Tuned A/B test $1,026 · 5 most expensive $666 · At random $425
  - Table:

    | Dataset | Primordial | Tuned A/B | 5 most expensive | At random | Best possible |
    |---|---|---|---|---|---|
    | Cosmetics shop, Oct 2019 | $1,222 | $1,026 | $666 | $425 | $1,583 |
    | Cosmetics shop, Nov 2019 (hold-out) | $1,438 | $1,165 | $762 | $462 | $1,804 |
    | Second shop, multi-category | $10,663 | $8,630 | $4,912 | $2,833 | $15,447 |

    (The static page shows Primordial, Tuned A/B and Best possible; the two extra columns are optional.)
  - Small print: REES46 cosmetics shop, 1.6M sessions; visits simulated at recorded purchase rates; +19% to +24% across three datasets. Average over 3,000 trials. The rule is Thompson sampling, a standard method.
- RESULT 02 · THE RIGHT PICK
  - Stat: **85%**
  - Label: Of the time, its final pick is a true top 3 product.
  - Bars: Primordial 85% · Tuned A/B test 67%
  - Small print: Across the three datasets: 85% / 89% / 85%. A/B test tuned in hindsight: 67% / 74% / 34%.
- RESULT 03 · FIRST SPECIMEN
  - Stat: **EUR 49**
  - Label: The price it picked for our own SO-101 robot arm data, now on sale on CREEM.
  - Button: SEE IT ON CREEM ↗

### 6 Ambition (Ink background, Lime accents)
- Label: HYPOTHESIS — THE AMBITION
- Headline: Natural selection for the *economy.*
- Body: Today it evolves small digital products. Next, every product, price and market is evolved before a single unit is built.
- Ticker: checklists · templates · datasets · hardware · robots · companies

### 7 Footer
- Team Ambition.
- Built in one day at NS27 Arctic Express, Keenable x CREEM track.
- Link: github.com/termvato/arctic-hack ↗ (https://github.com/termvato/arctic-hack)
- SPECIMEN 001 · END OF FIELD NOTES
- BACK TO THE SOUP ↑
