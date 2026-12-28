import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, isHare } from '../rules';

export default new Card(dataOf('feldhase'), {
  rule: perCard(1, 'Hasen', isHare),
});
