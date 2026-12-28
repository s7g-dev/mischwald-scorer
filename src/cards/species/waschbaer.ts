import { Card } from '../Card';
import { dataOf } from '../data';
import { noPoints } from '../rules';

export default new Card(dataOf('waschbaer'), {
  rule: noPoints,
});
