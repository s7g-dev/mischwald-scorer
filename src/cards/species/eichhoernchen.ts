import { Card } from '../Card';
import { dataOf } from '../data';
import { condition, onTreeOfSpecies } from '../rules';

export default new Card(dataOf('eichhoernchen'), {
  rule: condition(
    5,
    onTreeOfSpecies('eiche'),
    'auf einer Eiche',
    'nicht auf einer Eiche',
  ),
});
