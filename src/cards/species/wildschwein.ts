import { Card } from '../Card';
import { dataOf } from '../data';
import { condition, ofSpecies } from '../rules';

export default new Card(dataOf('wildschwein'), {
  rule: condition(
    10,
    (_self, forest) => forest.count(ofSpecies('frischling')) >= 1,
    'mit Frischling',
    'kein Frischling',
  ),
});
