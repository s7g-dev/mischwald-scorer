import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('igel'), {
  rule: perCard(2, 'Schmetterlinge', ofType('schmetterling')),
});
