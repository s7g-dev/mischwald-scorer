import type { Forest, CardEntry } from '../score/Forest';
import type { CardData, CardSet, CardType } from './data';

export type Points = { points: number; reason: string };
/** `group`: scored once for the whole forest; the first copy in forest order carries the points. */
export type Result = Points & { group?: string };
export type Rule = (self: CardEntry, forest: Forest) => Result;
/** What the app does with a card. `question` asks the user for something a photo cannot show. */
export type Behaviour = { rule: Rule; question?: string };

export const UNSUPPORTED: Points = { points: 0, reason: 'noch nicht unterstützt' };

export class Card {
  constructor(
    readonly data: CardData,
    private readonly behaviour?: Behaviour,
  ) {}

  get slug(): string {
    return this.data.slug;
  }

  get name(): string {
    return this.data.name;
  }

  get set(): CardSet {
    return this.data.set;
  }

  get types(): CardType[] {
    return this.data.types;
  }

  get question(): string | undefined {
    return this.behaviour?.question;
  }

  get supported(): boolean {
    return this.behaviour !== undefined;
  }

  score(self: CardEntry, forest: Forest): Result {
    return this.behaviour?.rule(self, forest) ?? UNSUPPORTED;
  }
}
