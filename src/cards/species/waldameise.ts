import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard } from '../rules';

export default new Card(dataOf('waldameise'), {
  rule: perCard(2, 'Karten unten am Baum', (entry) => entry.slot === 'bottom'),
});
