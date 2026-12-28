import { Card } from '../Card';
import { dataOf } from '../data';
import { flat } from '../rules';

export default new Card(dataOf('douglasie'), {
  rule: flat(5),
});
