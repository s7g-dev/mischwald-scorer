---
name: "Wildschwein"
slug: wildschwein
set: base
kind: split
slot: [left, right]
count: 5
extra_copies: {}
cost: 2
types: [paarhufer]
tree_symbol: per_copy
scoring:
  kind: condition
  points: 10
  require: "count(species:frischling) >= 1"
needs_user_input: false
source: "Anhang S. 26"
verify: [types]
---
# Wildschwein
