# Card anatomy (for computer vision)

Measured from the photos in `resources/` (`Linde.png`, `Grosser_Fuchs_Maulwurf.png`, `Steinmader_Braunbär.png`) and the diagram on Regeln p.3. All cards are portrait with rounded corners, aspect ratio about **0.64 (w/h)**. Boxes are given as fractions of the **whole card**: `x0–x1, y0–y1`, origin top left. They are approximate (±0.02), taken from phone photos, and need checking on more cards.

## 1. Tree card (`kind: tree`)
Full-height illustration of one tree.

| Region | Box | Content |
|---|---|---|
| Cost | x 0.05–0.12, y 0.04–0.10 | white number on a brown square |
| Tree symbol ribbon | x 0.81–0.92, y 0.00–0.11 | colored ribbon + white circle with symbol |
| Card number | x 0.93–0.97, y 0.02–0.06 | 3 digits printed sideways (e.g. `006`) |
| Type icon | x 0.04–0.13, y 0.69–0.76 | `baum` icon |
| Name bar | x 0.00–0.54, y 0.75–0.79 | species name, e.g. "Linde" |
| Copy count | x 0.51–0.54, y 0.77–0.79 | tiny number (e.g. `9`) |
| Points / effect / bonus | x 0.00–1.00, y 0.80–1.00 | rule text and icons |

A tree is always fully visible in a finished forest (nothing lies on it, though split cards touch its edges).

## 2. Split card, top/bottom (`slot: top` or `bottom`)
Two mini-layouts stacked. Each half uses the same layout inside its own half (y relative to the half: add 0.5 for the bottom half).

| Region | Box in top half | Notes |
|---|---|---|
| Cost | x 0.04–0.12, y 0.04–0.11 | |
| Tree symbol ribbon | x 0.82–0.93, y 0.00–0.12 | bottom half has its own ribbon at y 0.50–0.62 |
| Card number | x 0.94–0.97, y 0.03–0.07 | **only on the top half** |
| Type icons | x 0.04–0.13, y 0.19–0.33 | stacked vertically, 1–2 icons |
| Name bar | x 0.00–0.73, y 0.30–0.35 | |
| Copy count | x 0.70–0.73, y 0.33–0.35 | |
| Points / effect | x 0.00–1.00, y 0.35–0.49 | for the bottom half: y 0.80–0.99 |

Note the bottom half's illustration reaches up to the middle and its text sits at the very bottom, while the top half's text sits at the middle. In play:
- **Top half played**: card lies above the tree; the visible part is y 0.00–0.50 and its text strip touches the tree's top edge.
- **Bottom half played**: card lies below the tree; the visible part is y 0.50–1.00; **the card number is hidden** under the tree.

## 3. Split card, left/right (`slot: left` or `right`)
Two portrait halves side by side (each half about w/h 0.32). Each half has the full layout:

| Region | Box in left half | Notes |
|---|---|---|
| Cost | x 0.05–0.13, y 0.03–0.10 | right half: x 0.55–0.63 |
| Tree symbol ribbon | x 0.33–0.44, y 0.00–0.11 | right half: x 0.83–0.94 |
| Card number | x 0.95–0.98, y 0.02–0.06 | **only on the right half** |
| Type icon | x 0.03–0.14, y 0.57–0.63 | |
| Name bar | x 0.00–0.45, y 0.62–0.69 | name centred |
| Copy count | x 0.42–0.45, y 0.67–0.69 | |
| Effect | x 0.00–0.49, y 0.69–0.81 | |
| Points / bonus | x 0.00–0.49, y 0.81–0.98 | bonus = colored arrow with binoculars at bottom left |

In play:
- **Left half played**: card lies left of the tree, visible part x 0.00–0.50; **the card number is hidden**.
- **Right half played**: visible part x 0.50–1.00.

## 4. Other cards
| Card | Look | Scoring |
|---|---|---|
| Baumsprössling (sapling) | **card back** face up, in a tree position, with split cards around it | counts as a tree, no species |
| Höhle (cave) | its own card design, "Höhle", "je Karte in deiner Höhle"; cards lie face down **under** it | 1 point per card under it; count not visible |
| Wintereinbruch | snowy forest, text "Ist dies die 3. Winterkarte …" | never in a forest; ignore |
| Help card | text-only reference | ignore |

## What the scanner must find per forest
1. **Trees, shrubs and saplings**: position, species (or sapling), tree symbol.
2. **Visible halves** around each: which tree, which side (top/bottom/left/right), species, tree symbol of that half.
3. **Stacks**: several Feldhasen (or 2 Erdkröten, butterflies on a Brennnessel, Kuckuck) in one slot overlap in a fan. Count the visible name bars.
4. **Cave count**: ask the user.

## Detection hints
- **Species**: the trained classifier names it from the whole visible part, illustration and name bar together. German names are unique per species.
- **Card number is not reliable**: it is hidden for bottom and left halves. Use it only as a check when visible. Numbers seen so far: Linde `006`, Großer Fuchs/Maulwurf `159`, Steinmarder/Braunbär `080`; expansion cards use letter prefixes (`A…` Alpin, `B…` Waldrand, `P…` promo, seen in the appendix images).
- **Tree symbol**: classify the ribbon color first (10+ colors), then the icon shape to separate close colors (Douglasie vs Tanne, Lärche vs Zirbelkiefer).
- **Side of a half**: follows from its position relative to the tree, which is the largest full card nearby.
- **Orientation**: in a finished forest trees are upright; the forest is a horizontal row (or grid) of trees with cards above, below and beside them. Left/right halves of adjacent trees can touch.
