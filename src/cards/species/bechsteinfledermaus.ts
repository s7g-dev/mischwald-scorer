import { Card } from '../Card';
import { dataOf } from '../data';
import { threeBatSpecies } from '../rules';

export default new Card(dataOf('bechsteinfledermaus'), {
  rule: threeBatSpecies,
});
