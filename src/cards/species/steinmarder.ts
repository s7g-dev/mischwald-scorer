import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard } from '../rules';
import { SLOTS } from '../../forest/compose';

export default new Card(dataOf('steinmarder'), {
  rule: perCard(5, 'vollständig belegte Bäume', (entry) => !entry.slot && SLOTS.every((slot) => entry.tree[slot].length > 0)),
});
