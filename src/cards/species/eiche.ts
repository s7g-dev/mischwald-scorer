import { Card } from '../Card';
import { dataOf } from '../data';
import { eightTreeSpecies } from '../rules';

export default new Card(dataOf('eiche'), {
  rule: eightTreeSpecies,
});
