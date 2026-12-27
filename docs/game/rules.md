# Mischwald: rules relevant to final scoring

Sources: `resources/mischwald_base_regeln.pdf` (base rules, "Regeln") and `resources/mischwald_anhang.pdf` (appendix, "Anhang"). Page numbers refer to those files.

## Game in one paragraph
2 to 5 players. Each player builds their own **Wald** (forest) from **Bäume** (tree cards) and **zweigeteilte Karten** (split cards: animals, plants and fungi) that are attached to the four sides of a tree. The game ends immediately when the 3rd **Winterkarte** is drawn. Then each player scores their own forest. The app only runs after the game is over, so it scores a finished forest that is no longer changing.

## Material (base game, Regeln p.1)
| Item | Count |
|---|---|
| Tree cards | 66 |
| Split cards, top/bottom (oben/unten) | 48 |
| Split cards, left/right (links/rechts) | 44 |
| Winter cards (Wintereinbruch) | 3 |
| Cave cards (Höhle) | 5, one per player |
| Help cards | 14 |
| Clearing board (Lichtung), score pad | 1 each |

Expansions covered by the appendix: **Alpin**, **Waldrand** and **Entdeckungen** (new and rare cards, including promos). See [symbols.md](symbols.md#set-markers).

## Forest structure (Regeln p.4–5)
- A **tree** (Baum) has 4 slots: `top` (oben), `bottom` (unten), `left` (links), `right` (rechts).
- A **split card** is either top/bottom or left/right. When you play it you pick one half; that half is attached to the matching side of a tree, and the **other half is slid under the tree**. **Only the visible half belongs to the forest and is scored** (Regeln p.5).
  - Top half → lies above the tree and stays visible; the bottom half is hidden under the tree.
  - Bottom half → lies below the tree; the top half is hidden.
  - Left half → lies left of the tree; the right half is hidden. Right is the mirror case.
- A slot is **frei** (free) if no card lies there. A tree is **vollständig belegt** (fully occupied) when all 4 sides have at least one card.
- Normally one card per slot. Exceptions:
  - **Feldhase**: any number of Feldhasen can share one slot (stacked).
  - **Erdkröte**: at most 2 Erdkröten per slot.
  - **Brennnessel** (Waldrand): any number of butterflies can share the top slot of the tree/shrub it is attached to.
  - **Kuckuck** (Entdeckungen): only played on top of a tree/shrub that already has a bird on top, so 2 cards lie on top.
  - **Schneehase** (Alpin): counts as a hare but always lies alone in its slot.
- **Baumsprössling** (sapling): any card played face down (card back up) instead of a tree. It acts like a tree (4 slots, counts as a tree and shows the tree type symbol, Anhang p.19) but **belongs to none of the tree species** (it is not a species of its own). **Mistel** (Entdeckungen) flips the tree it is attached to into a sapling.
- **Strauch** (shrub, Waldrand: Hasel, Holunder, Schlehe): has 4 slots like a tree but **is not a tree** and has **no tree symbol**. Shrubs do not interact with: Ahorn, Buntspecht, Eiche, Holzbiene, Moos, Parasol, Pfifferling, Rothirsch, Siebenschläfer, Steinmarder, Steinpilz, Waldameise and Walderdbeeren (Anhang p.12).
- **Höhle** (cave): every player has one cave card. Some effects put cards **under** the cave. At the end, **each card under the cave scores 1 point** (Regeln p.7).

## End of game and scoring procedure (Regeln p.7)
1. The game ends the moment the 3rd winter card is drawn (exception: Tanne "O Tannenbaum" from Entdeckungen may shuffle it back once).
2. Each player adds up the points of **all visible cards in their forest** (trees and visible halves).
3. Plus **1 point per card under the cave**.
4. Highest total wins; ties are shared.

Points depend on the whole forest (counts of types, species, positions), so the app must first recognise every card and its position, then evaluate the rules. See [scoring.md](scoring.md).

### Things that depend on other players
- **Linde**: 3 points per Linde instead of 1 if your forest has the most Linden (ties count as most).
- **Buntspecht**: 10 points only if your forest has the most trees (ties count).

A per-player app cannot see the other forests. It has to ask the user (for example "Does anyone have more Linden than your N?"), or later combine scans of all players.

### Things not visible in a photo
- **Number of cards under the cave**: the cards lie face down under the cave card. The user enters the count, or fans the cards out for the photo.
- Hidden halves (slid under trees) do not score, so they never need to be detected.

## Worked example from the rules (Regeln p.7): 85 points
Use this as the first test fixture for the scoring engine.

| Card | Points | Why |
|---|---|---|
| Großer Fuchs + Schillerfalter + Kaisermantel | 6 | one set of 3 different butterflies |
| Waldkauz | 5 | flat |
| Habicht | 6 | 2 birds × 3 |
| Waldameise | 6 | 3 cards in bottom slots × 2 |
| Fliegenpilz | 0 | |
| Hirschkäfer | 3 | 3 Pfotentier cards × 1 |
| Höhle (empty) | 0 | |
| Eiche | 0 | only 5 tree species |
| Ahorn | 5 | 5 trees |
| Douglasie | 5 | flat |
| Birke | 1 | flat |
| Tanne | 12 | 6 cards attached to it (3 Feldhasen stacked) × 2 |
| Stechmücke | 3 | 3 bats × 1 |
| Reh | 9 | 3 cards with its tree symbol × 3 |
| Braunes Langohr, Bechsteinfledermaus, Mopsfledermaus | 5 each | 3 different bats |
| Feldhase ×3 | 9 | 3 hares → 3 × 3 |
| **Total** | **85** | |

## Glossary (German → meaning in this repo)
| German | Meaning |
|---|---|
| Wald | a player's forest (all their played cards) |
| Baum / Bäume | tree card(s); `kind: tree` |
| Baumart | tree species (Ahorn, Birke, …); saplings are none |
| Baumsprössling | sapling: a face-down card acting as a tree |
| Strauch / Sträucher | shrub(s), Waldrand; `kind: shrub` |
| zweigeteilte Karte | split card; `kind: split` |
| oben / unten / links / rechts | slot `top` / `bottom` / `left` / `right` |
| Kartenplatz | slot on a tree or shrub |
| vollständig belegt | all 4 slots of a tree occupied |
| Lichtung | clearing (shared discard area); never part of a forest |
| Höhle / Höhlenkarte | cave card; cards under it = 1 point each |
| Typsymbol | type icon (Vogel, Insekt, …) |
| Baumsymbol | tree symbol (colored ribbon at top right of each card or half) |
| Kosten | cost (top left box) |
| Häufigkeit | number of copies in the game (small number at the right of the name bar) |
| Effekt / Dauereffekt / Bonus | one-time effect / lasting effect / bonus when paid with matching tree symbols; mostly irrelevant for final scoring |
| pauschal | flat points per copy |
| Set | group scored by a table on its size |
| Wintereinbruch | winter card (ends the game) |
