import { describe, expect, it } from 'vitest';
import type { ForestTree } from '../src/forest/compose';
import { Game } from '../src/game';

const linde = (): ForestTree => ({ tree: { kind: 'tree', species: 'linde' }, top: [], bottom: [], left: [], right: [] });

describe('Game', () => {
  it('scores what was added and removed', () => {
    const game = new Game();
    game.add(linde());
    game.add(linde());
    expect(game.score().total).toBe(2);
    game.remove(0);
    expect(game.score().total).toBe(1);
  });

  it('replaces only the edited tree, and a second Erdkröte scores for both', () => {
    const toad = { kind: 'bottom' as const, species: 'erdkroete' };
    const withToads = (n: number): ForestTree => ({ ...linde(), bottom: Array.from({ length: n }, () => ({ ...toad })) });
    const game = new Game();
    game.add(withToads(1));
    game.add(withToads(1));
    const before = game.score().total;
    const other = game.trees[0];
    game.replace(1, withToads(2));
    expect(game.trees[0]).toBe(other);
    expect(game.trees[1].bottom).toHaveLength(2);
    expect(game.score().total).toBe(before + 10);
  });

  it('uses the answer for the Linde points', () => {
    const game = new Game();
    game.add(linde());
    game.answer('linde', true);
    expect(game.score().total).toBe(3);
  });

  it('keeps the cave count a whole number of at least 0', () => {
    const game = new Game();
    for (const [value, cave] of [[2.7, 2], [-3, 0], [NaN, 0]]) {
      game.setCave(value);
      expect(game.inputs.cave).toBe(cave);
    }
  });

  it('reset clears trees, cave and answers', () => {
    const game = new Game();
    game.add(linde());
    game.setCave(4);
    game.answer('linde', true);
    game.reset();
    expect(game.trees).toEqual([]);
    expect(game.inputs).toEqual({ cave: 0, answers: {} });
  });
});
