import { Card } from '../Card';
import { dataOf } from '../data';
import { condition, ofType } from '../rules';
import { OPPOSITE } from '../../forest/compose';

export default new Card(dataOf('siebenschlaefer'), {
  rule: condition(
    15,
    (self, forest) => forest.entries.some((other) => other.tree === self.tree && other.slot === OPPOSITE[self.slot!] && ofType('fledermaus')(other)),
    'Fledermaus gegenüber',
    'keine Fledermaus gegenüber',
  ),
});
