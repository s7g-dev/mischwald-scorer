import { describe, expect, it } from 'vitest';
import { mixupLines, newScore, readLabel, scoreFrame } from '../eval/parts';

const square = (x: number) => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];
const part = (label: string, x = 0) => readLabel(label, square(x));

describe('eval parts', () => {
  it('orders label corners clockwise from top-left', () => {
    const { quad } = readLabel('sapling', [[10, 10], [0, 0], [0, 10], [10, 0]]);
    expect(quad).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]);
  });

  it('matches one to one, best overlap first', () => {
    const s = newScore();
    scoreFrame(s, 'a', [part('tree/linde')], [part('tree/linde', 2), part('tree/linde'), part('top/habicht', 100)]);
    expect(s.counts.tree).toMatchObject({ labels: 1, matched: 1, false: 1, corner: 0 });
    expect(s.counts.total.false).toBe(2);
  });

  it('counts a wrong part type as a type error, not a miss', () => {
    const s = newScore();
    scoreFrame(s, 'a', [part('left/wolf/tanne')], [part('right/wolf/tanne')]);
    expect(s.counts.left).toMatchObject({ matched: 1, type: 0, species: 1, symbol: 1, false: 0 });
  });

  it('skips an unlabelled symbol but counts a missing detection result as wrong', () => {
    const s = newScore();
    scoreFrame(s, 'a', [part('top/habicht')], [part('top/habicht/eiche')]);
    scoreFrame(s, 'b', [part('top/habicht/eiche', 0)], [part('top')]);
    expect(s.counts.top).toMatchObject({ species: 1, speciesOf: 2, symbol: 0, symbolOf: 1 });
    expect(mixupLines(s.symbol)).toEqual(['eiche → none: 1 (b)']);
  });

  it('lists every mix-up with its confidence', () => {
    const s = newScore();
    const wrong = (symbolScore: number, x: number) => ({ ...part('top/habicht/birke', x), symbolScore });
    scoreFrame(s, 'a', [part('top/habicht/eiche'), part('top/habicht/eiche', 100)], [wrong(0.74, 0), wrong(0.4, 100)]);
    expect(mixupLines(s.symbol)).toEqual(['eiche → birke: 2 (a 0.74, a 0.40)']);
  });
});
