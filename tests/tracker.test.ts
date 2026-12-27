import { describe, expect, it } from 'vitest';
import { Tracker, mergeMatches, pointInQuad } from '../src/tracker';
import type { Quad } from '../src/types';

const box = (x: number, y: number, w = 100, h = 150): Quad => [
  { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
];

describe('Tracker', () => {
  it('keeps id under small movement', () => {
    const t = new Tracker();
    const [a] = t.update([box(0, 0)], 0);
    const [b] = t.update([box(5, 5)], 100);
    expect(b.id).toBe(a.id);
    expect(b.lastSeen).toBe(100);
    expect(t.tracks).toHaveLength(1);
  });

  it('creates a new track for a far quad', () => {
    const t = new Tracker();
    t.update([box(0, 0)], 0);
    t.update([box(0, 0), box(500, 500)], 100);
    expect(t.tracks.map((x) => x.id)).toEqual([1, 2]);
  });

  it('expires after 2000 ms', () => {
    const t = new Tracker();
    t.update([box(0, 0)], 0);
    t.update([], 1999);
    expect(t.tracks).toHaveLength(1);
    t.update([], 2000);
    expect(t.tracks).toHaveLength(0);
  });

  it('nextToRead needs 500 ms stability and status new', () => {
    const t = new Tracker();
    t.update([box(0, 0)], 0);
    expect(t.nextToRead(0)).toBeUndefined();
    t.update([box(0, 0)], 500);
    const tr = t.nextToRead(500)!;
    expect(tr.id).toBe(1);
    tr.status = 'reading';
    expect(t.nextToRead(500)).toBeUndefined();
  });

  it('nextToRead ignores tracks not in the latest update', () => {
    const t = new Tracker();
    t.update([box(0, 0)], 0);
    t.update([], 600);
    expect(t.nextToRead(600)).toBeUndefined();
  });
});

describe('pointInQuad', () => {
  const diamond: Quad = [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }];
  it('detects inside and outside', () => {
    expect(pointInQuad({ x: 50, y: 50 }, diamond)).toBe(true);
    expect(pointInQuad({ x: 5, y: 5 }, diamond)).toBe(false);
    expect(pointInQuad({ x: 200, y: 50 }, diamond)).toBe(false);
  });
});

describe('mergeMatches', () => {
  const m = (name: string, score = 0.9) => ({ name, slug: name.toLowerCase(), score });
  it('skips contained names and replaces shorter ones', () => {
    expect(mergeMatches([m('Großer Fuchs')], [m('Fuchs'), m('Linde')]).map((x) => x.name)).toEqual(['Großer Fuchs', 'Linde']);
    expect(mergeMatches([m('Fuchs')], [m('Großer Fuchs')]).map((x) => x.name)).toEqual(['Großer Fuchs']);
  });
});
