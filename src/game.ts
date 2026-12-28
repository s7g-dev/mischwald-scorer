import type { ForestTree } from './forest/compose';
import { score, type ForestScore, type Inputs } from './score/score';

/** One game: the scanned forest and what the user told about it. */
export class Game {
  private readonly forest: ForestTree[] = [];
  private current: Inputs = emptyInputs();

  get trees(): readonly ForestTree[] {
    return this.forest;
  }

  get inputs(): Readonly<Inputs> {
    return this.current;
  }

  add(tree: ForestTree): void {
    this.forest.push(tree);
  }

  replace(index: number, tree: ForestTree): void {
    this.forest[index] = tree;
  }

  remove(index: number): void {
    this.forest.splice(index, 1);
  }

  reset(): void {
    this.forest.length = 0;
    this.current = emptyInputs();
  }

  setCave(value: number): void {
    this.current.cave = Math.max(0, Math.floor(value) || 0);
  }

  answer(slug: string, yes: boolean): void {
    this.current.answers[slug] = yes;
  }

  score(): ForestScore {
    return score(this.forest, this.current);
  }
}

function emptyInputs(): Inputs {
  return { cave: 0, answers: {} };
}
