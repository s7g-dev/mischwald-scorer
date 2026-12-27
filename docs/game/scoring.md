# Scoring model

This file defines the format of every `docs/cards/*.md` file and the semantics of the scoring rules.

**Base-game scoring lives in code**: `src/score/rules.ts` has one rule per species slug, `src/score/score.ts` evaluates a forest. The base card files no longer carry a `scoring:` block. Expansion cards still do, as a formal description for when their rules are ported to code. The selectors and rule kinds below document the semantics both use.

## Card frontmatter schema
```yaml
name: Feldhase              # German name as printed in the name bar (OCR target)
slug: feldhase              # ASCII id: lowercase, ä→ae ö→oe ü→ue ß→ss, spaces→_
set: base                   # base | alpin | waldrand | entdeckungen
kind: split                 # tree | shrub | split
slot: [left, right]         # tree/shrub: [] ; split: [top] | [bottom] | [left, right]
count: 11                   # copies in that set
extra_copies: {}            # copies added by other sets, e.g. {entdeckungen: 1}
cost: 0
types: [pfotentier]         # type icons, see symbols.md
tree_symbol: per_copy       # trees: their own symbol id; split: per_copy (read at scan time); shrubs: none
                            # {options: [...]}: each copy shows one of these (Reh, Gämse)
                            # {symbols: [...]}: the card prints these symbols for its own rule (Elch, Wisent)
scoring: {kind: ...}        # expansion cards only, see "Rule kinds"
needs_user_input: false     # true if the score depends on something not in the photo
source: Anhang S. 9
verify: []                  # fields that come from game knowledge, not from the sources
---
```
The body holds notes.

## Forest model the engine works on
```
Forest
  stands[]          one per tree, sapling or shrub, in any order
    kind            tree | sapling | shrub
    species         slug (null for sapling)
    tree_symbol     symbol id (null for sapling and shrub)
    slots
      top[]         visible halves in this slot (usually 0..1; Kuckuck, Brennnessel make 2+)
      bottom[]
      left[]        Feldhase stacks: n items; Erdkröte: up to 2
      right[]
  cave_count        integer, from the user
  others            answers about other players (majorities), from the user
Half (visible card half)
  species, tree_symbol, types (from the card file), set
```
"Cards in the forest" = all stands + all visible halves. Each counts once.

## Selectors
Used by rule kinds to count cards. Strings so they stay readable in YAML:

| Selector | Matches |
|---|---|
| `type:<id>` | cards showing that type icon. `type:baum` = trees **and saplings** (saplings show the tree icon); shrubs never match |
| `species:<slug>` | cards of that species |
| `group:hase` | `species:feldhase` + `species:schneehase` |
| `group:fledermaus` | all bat species (same as `type:fledermaus`) |
| `tree_symbol:<id>` | cards (stands or halves) showing that tree symbol |
| `tree_symbol:own` | cards showing the same tree symbol as **this** copy (Reh, Gämse) |
| `tree_symbol:any_own` | cards showing any of the symbols printed on this copy (Elch, Wisent) |
| `set:<id>` | cards from that expansion |
| `slot:bottom` | halves lying in a bottom slot of a **tree** (not a shrub) |
| `sapling` | saplings |
| `distinct(<selector>)` | number of **different species** among the matches (Alpenmurmeltier, Heidelbeere, Fingerhut) |
| `tree_count` | trees + saplings + Holzbienen lying on trees (Buntspecht, Moos) |
| `count_with_holzbiene(species:<tree>)` | trees of that species + Holzbienen lying on them (Buche, Kastanie, Linde) |
| `fully_occupied_trees` | trees and saplings whose 4 slots each hold ≥1 card (Steinmarder) |

`including_self: true` is documentation only: the card matches its own selector anyway (Damhirsch is a `paarhufer`).

## Rule kinds
Unless stated, a rule is evaluated **per copy** and the results added up ("Hast du mehr als einen …, bekommst du die Punkte entsprechend mehrfach").

| kind | Parameters | Value per copy |
|---|---|---|
| `none` | | 0 |
| `flat` | `points` | `points` |
| `per_card` | `points`, `count` (selector or list of selectors, added up) | `points × count` |
| `table_per_copy` | `table`, `count` | `table[count - 1]`, last entry for anything above (Fingerhut) |
| `group_table` | `group` (selector), `table`, optional `count` (defaults to the group size) | scored **once for the whole group**, not per copy: `table[count - 1]`, last entry for anything above |
| `butterfly_sets` | `table` | once for all butterflies, see below |
| `condition` | `points`, `require` | `points` if `require` holds, else 0 |
| `position` | `points`, `require` | `points` if this copy's placement satisfies `require` |
| `majority` | `points_most`, `points_else`, `compare` | needs the other players' counts |
| `per_attached` | `points` | `points × number of halves attached to this tree` (Tanne) |
| `cave` | `points` | `points × cave_count` (Bartgeier) |
| `tree_count_band` | `count`, `bands` | first band whose `max` (or `min`) fits the count (Sumpf-Blutauge) |

Hares need no special kind: Feldhase and Schneehase are `per_card` with `points: 1, count: group:hase`, so n hares give n × n.

Buche is a `condition` per copy (5 points if `count_with_holzbiene(species:buche) >= 4`). This reproduces the appendix table and its footnotes: 2 Buchen + 2 Holzbienen = 10, 3 Buchen + 1 Holzbiene = 15.

### `require` predicates
| Predicate | Meaning |
|---|---|
| `count(<selector>) >= n` | e.g. `count(species:reh) >= 1` |
| `distinct_tree_species >= 8` | different tree species among trees (saplings and shrubs excluded) |
| `distinct_bat_species >= 3` | |
| `on_tree:<species>` | this half lies on a tree of that species (Buchfink, Eichhörnchen) |
| `on_shrub` | this half lies on a shrub (Nachtigall) |
| `opposite_slot_has:<selector>` | the opposite slot of the same stand holds a match (Siebenschläfer: left↔right) |
| `alone_on_stand` | no other halves on this stand at all (Waldiltis) |
| `shares_slot_with:<species>` | another copy lies in the same slot (Erdkröte) |
| `tree_count >= n` | see selector `tree_count` (Moos) |
| `count_with_holzbiene(species:<tree>) >= n` | see selector (Buche) |

### Butterfly sets
All butterfly halves (`type:schmetterling`) are split into sets of **different** species, each card in exactly one set. Each set scores by its size: `0, 3, 6, 12, 20, 35, 55, 80` for 1 … 8 different butterflies. Every butterfly card prints this rule; the engine scores it **once** for the forest. To maximise points, build sets greedily: repeatedly take one of each remaining species. (Greedy layering is optimal here because the table is convex.)

Example (Anhang p.1): Alpen-Apollofalter ×2, Tagpfauenauge ×2, Schillerfalter ×1 → sets {A,T,S}=6 and {A,T}=3 → 9.

## Modifiers that change counts
| Card | Effect on scoring |
|---|---|
| **Holzbiene** | +1 to the count of the tree species it is attached to, but only where the **number of trees of a species** matters: Buche threshold, Kastanie set, Linde majority, and the total tree count for Buntspecht and Moos. It never scores itself and never counts as that species for anything else (3 Eichen + Holzbiene still score 3 × 10). Has no effect on a shrub. |
| **Sapling** | counts as a tree (`type:baum`, tree count, Ahorn, Troll, Moos, Buntspecht, fully occupied trees), never as a species. |
| **Shrub** | not a tree; ignored by the cards listed in rules.md. Waldiltis and Nachtigall do count shrubs. |
| **Mistel** | the tree it lies on has become a sapling: scan it as a sapling. |
| **Schneehase** | counts as a hare for Feldhase, Schneehase and Fuchs scoring. |
| **Zerr-Eiche** | shows the `eiche` symbol and counts as tree species Eiche for distinct tree species. Its own points are 1 per `paarhufer`; it does not score like an Eiche (assumption, verify). |

## Order of evaluation
1. Build counts: trees (+ Holzbiene where relevant), species, types, symbols, slots.
2. Score every stand and visible half by its rule.
3. Score once-per-forest groups: butterflies, Feuersalamander, Glühwürmchen, Kastanie, hares.
4. Add `cave_count`.

## Inputs the user must give
| Input | Used by |
|---|---|
| cave count | cave points, Bartgeier |
| "most Linden?" (yes/no, ties = yes) | Linde |
| "most trees?" (yes/no, ties = yes) | Buntspecht |
