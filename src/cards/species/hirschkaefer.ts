import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('hirschkaefer'), {
  rule: perCard(1, 'Pfotentiere', ofType('pfotentier')),
});
