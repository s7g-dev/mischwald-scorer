import { Card } from '../Card';
import { dataOf } from '../data';
import { threeBatSpecies } from '../rules';

export default new Card(dataOf('mopsfledermaus'), {
  rule: threeBatSpecies,
});
