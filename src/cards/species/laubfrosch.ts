import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofSpecies } from '../rules';

export default new Card(dataOf('laubfrosch'), {
  rule: perCard(5, 'Stechmücken', ofSpecies('stechmuecke')),
});
