import { Card } from '../Card';
import { dataOf } from '../data';
import { ofSpecies, onceByTable } from '../rules';

export default new Card(dataOf('gluehwuermchen'), {
  rule: onceByTable('gluehwuermchen', [0, 10, 15, 20], (forest) => forest.count(ofSpecies('gluehwuermchen'))),
});
