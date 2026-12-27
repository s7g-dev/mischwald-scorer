---
name: "Wisent"
slug: wisent
set: waldrand
kind: split
slot: [left, right]
count: 3
extra_copies: {entdeckungen: 1}
cost: 3
types: [paarhufer]
tree_symbol: {symbols: [buche, eiche]}
scoring:
  kind: per_card
  points: 2
  count: "tree_symbol:any_own"
needs_user_input: false
source: "Anhang S. 27"
verify: [types, tree_symbol]
---
# Wisent

> Ob alle Wisente dieselben zwei Symbole zeigen, ist offen.
