import { Card } from '../Card';
import { dataOf } from '../data';
import { condition, ofSpecies } from '../rules';

export default new Card(dataOf('erdkroete'), {
  rule: condition(
    5,
    (self, forest) => forest.entries.some((other) => other !== self && other.tree === self.tree && other.slot === self.slot && ofSpecies('erdkroete')(other)),
    'mit einer zweiten Erdkröte',
    'keine zweite Erdkröte im Feld',
  ),
});
