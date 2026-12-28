import { Card } from '../Card';
import { dataOf } from '../data';
import { ofSpecies, onceByTable } from '../rules';

export default new Card(dataOf('feuersalamander'), {
  rule: onceByTable('feuersalamander', [5, 15, 25], (forest) => forest.count(ofSpecies('feuersalamander'))),
});
