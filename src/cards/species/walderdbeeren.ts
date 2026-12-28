import { Card } from '../Card';
import { dataOf } from '../data';
import { eightTreeSpecies } from '../rules';

export default new Card(dataOf('walderdbeeren'), {
  rule: eightTreeSpecies,
});
