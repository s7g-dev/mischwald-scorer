import { Card } from '../Card';
import { dataOf } from '../data';
import { butterflySets } from '../rules';

export default new Card(dataOf('schillerfalter'), {
  rule: butterflySets,
});
