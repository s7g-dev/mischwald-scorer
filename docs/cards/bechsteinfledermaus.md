---
name: "Bechsteinfledermaus"
slug: bechsteinfledermaus
set: base
kind: split
slot: [left, right]
count: 3
extra_copies: {}
cost: 1
types: [fledermaus]
tree_symbol: per_copy
scoring:
  kind: condition
  points: 5
  require: "distinct_bat_species >= 3"
needs_user_input: false
source: "Anhang S. 3"
verify: [types]
---
# Bechsteinfledermaus
