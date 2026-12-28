import { Card } from '../Card';
import { dataOf } from '../data';
import { condition, ofSpecies } from '../rules';

export default new Card(dataOf('luchs'), {
  rule: condition(
    10,
    (_self, forest) => forest.count(ofSpecies('reh')) >= 1,
    'mit Reh',
    'kein Reh',
  ),
});
