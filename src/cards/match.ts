import { CARDS } from './catalog';
import type { CardMatch } from '../types';

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

const THRESHOLD = 0.8;
const names = CARDS.map((c) => ({ name: c.name, slug: c.slug, norm: normalize(c.name).replace(/ /g, '') }));

export function matchNames(text: string): CardMatch[] {
  const best = new Map<string, CardMatch>();
  for (const line of text.split('\n')) {
    const words = normalize(line).split(' ').filter(Boolean);
    const lineHits: { c: (typeof names)[number]; score: number; from: number; to: number }[] = [];
    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i + n <= words.length; i++) {
        const gram = words.slice(i, i + n).join(''); // spaces removed so "sumpf blutauge" == "sumpfblutauge"
        if (gram.length < 4) continue;
        // each n-gram yields only its single best card ("fuchs" -> Fuchs, not also Luchs)
        let top: (typeof lineHits)[number] | undefined, tie = false;
        for (const c of names) {
          if (Math.abs(gram.length - c.norm.length) > 0.3 * c.norm.length) continue;
          const score = similarity(gram, c.norm);
          if (score < THRESHOLD) continue;
          if (!top || score > top.score) { top = { c, score, from: i, to: i + n }; tie = false; }
          else if (score === top.score) tie = true; // ambiguous
        }
        if (top && !tie) lineHits.push(top);
      }
    }
    // Drop a hit whose words lie inside a longer hit's words ("Fuchs"/"Luchs" inside "Großer Fuchs").
    const kept = lineHits.filter((h) => !lineHits.some((o) => o.to - o.from > h.to - h.from && o.from <= h.from && h.to <= o.to));
    for (const { c, score } of kept) {
      if (score > (best.get(c.slug)?.score ?? 0)) best.set(c.slug, { name: c.name, slug: c.slug, score });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}
