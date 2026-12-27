---
name: "Sumpf-Blutauge"
slug: sumpf_blutauge
set: entdeckungen
kind: split
slot: [bottom]
count: 1
extra_copies: {}
cost: 1
types: [pflanze]
tree_symbol: per_copy
scoring:
  kind: tree_count_band
  count: "type:baum"
  bands: [{max: 5, points: 15}, {max: 10, points: 7}, {min: 11, points: 3}]
needs_user_input: false
source: "Anhang S. 23"
verify: [types]
---
# Sumpf-Blutauge

> Ob Baumsprösslinge mitzählen, sagt der Anhang nicht; angenommen ja (Baum-Symbol).
