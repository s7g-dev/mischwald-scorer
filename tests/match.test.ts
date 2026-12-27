import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/cards/catalog';
import { matchNames } from '../src/cards/match';

const names = (t: string) => matchNames(t).map((m) => m.name);

describe('catalog', () => {
  it('loads all 108 cards', () => {
    expect(CARDS).toHaveLength(108);
    const n = CARDS.map((c) => c.name);
    expect(n).toContain('Linde');
    expect(n).toContain('Großer Fuchs');
  });
});

describe('matchNames', () => {
  it('matches exact names', () => expect(names('Linde')).toEqual(['Linde']));
  it('prefers the longer name under OCR noise', () => expect(names('Grofer Fuchs')).toEqual(['Großer Fuchs']));
  it('one n-gram yields one card', () => {
    expect(names('Fuchs')).toEqual(['Fuchs']);
    expect(names('inde')).toContain('Linde');
  });
  it('finds names across lines', () => {
    const r = names('Steinmarder\nBraunbär');
    expect(r).toContain('Steinmarder');
    expect(r).toContain('Braunbär');
  });
  it('handles hyphenated names with or without space', () => {
    expect(names('Sumpf Blutauge')).toContain('Sumpf-Blutauge');
    expect(names('SumpfBlutauge')).toContain('Sumpf-Blutauge');
  });
  it('ignores typical rule text', () => {
    expect(matchNames('je vollständig belegten Baum')).toEqual([]);
    expect(matchNames('Lege alle Karten aus der Lichtung in deine Höhle')).toEqual([]);
  });
  it('"Linden" in rule text matches Linde (accepted: the Linde card shows its name anyway)', () => {
    expect(names('falls dein Wald die meisten Linden hat')).toEqual(['Linde']);
  });
});
