import { Card } from '../Card';
import { dataOf } from '../data';
import { onceByTable } from '../rules';

export default new Card(dataOf('kastanie'), {
  rule: onceByTable('kastanie', [1, 4, 9, 16, 25, 36, 49], (forest) => forest.treesWithBees('kastanie')),
});
