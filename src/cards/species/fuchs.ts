import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, isHare } from '../rules';

export default new Card(dataOf('fuchs'), {
  rule: perCard(2, 'Hasen', isHare),
});
