import { Card } from '../Card';
import { dataOf } from '../data';
import { ofType, perCard } from '../rules';

export default new Card(dataOf('rothirsch'), {
  rule: perCard(1, 'Bäume und Pflanzen', (entry) => ofType('baum')(entry) || ofType('pflanze')(entry)),
});
