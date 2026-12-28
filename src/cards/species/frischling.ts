import { Card } from '../Card';
import { dataOf } from '../data';
import { flat } from '../rules';

export default new Card(dataOf('frischling'), {
  rule: flat(1),
});
