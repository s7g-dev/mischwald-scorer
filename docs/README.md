# Mischwald scorer: game knowledge

Everything the app needs to know about the game, extracted from `resources/` (base rules PDF, appendix PDF, card photos). The app and the ML pipeline read `cards/*.md` directly.

| File | What it holds |
|---|---|
| [game/rules.md](game/rules.md) | rules relevant to final scoring, forest structure, the 85-point worked example, German glossary |
| [game/symbols.md](game/symbols.md) | type icons, tree symbols (colors, shapes), set markers |
| [game/card-anatomy.md](game/card-anatomy.md) | where cost, tree symbol, type icons, name and text sit on each card layout, and what stays visible in play |
| [game/scoring.md](game/scoring.md) | card frontmatter schema, forest model, selectors, rule kinds, modifiers (Holzbiene, saplings, shrubs). Base scoring is implemented in `src/score/rules.ts` |
| [cards/](cards/) | one file per species (108). YAML frontmatter = formal definition, body = notes |

## Coverage
- Base game: 57 species (158 tree and split cards). Copy counts verified against the material list (66 trees, 48 top/bottom, 44 left/right).
- Expansions Alpin, Waldrand, Entdeckungen (with promos): 51 more species, plus extra copies of base species in `extra_copies`.

Using the card files later: parse the frontmatter of `cards/*.md` into `cards.json` at build time. The files are the source of truth.

## How the app should use this
1. **Detect** every stand (tree, sapling, shrub) and every visible half, with its slot. See card-anatomy.md.
2. **Identify** the species (name bar OCR, then the illustration) and read each tree symbol from its ribbon.
3. **Build** the forest model from scoring.md and evaluate each card's rule (`src/score/rules.ts` for the base game).
4. **Ask** the user for what a photo cannot show: the cave card count, and the Linde and Buntspecht majorities.

## Open questions (need physical cards)
- **Types**: most `types` come from knowledge of the game, not from the sources. Files list `types` under `verify` until checked on a card. Confirmed so far: Linde, Großer Fuchs, Maulwurf, Steinmarder, Braunbär, Waldkauz, Hirschkäfer. Sumpfschildkröte (`amphibie`) and Troll (unknown) are the least certain.
- **Tree symbol of each split-card copy** is not in the sources. It is read at scan time, so it is not needed in the data. But a full per-copy list (card number → halves → symbols) would let the app check its detections. This needs a photo of every card.
- Alpine tree symbols: which of pink/purple is Lärche and which is Zirbelkiefer; Palme symbol; Gämse, Elch and Wisent symbols per copy.
- Where the set marker sits on expansion cards.
- Sumpf-Blutauge: whether saplings count as trees (assumed yes).
- Zerr-Eiche: assumed to count as species Eiche for "8 different tree species", but not to score like an Eiche.
