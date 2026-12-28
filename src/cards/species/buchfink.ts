import { Card } from '../Card';
import { dataOf } from '../data';
import { condition, onTreeOfSpecies } from '../rules';

export default new Card(dataOf('buchfink'), {
  rule: condition(
    5,
    onTreeOfSpecies('buche'),
    'auf einer Buche',
    'nicht auf einer Buche',
  ),
});
