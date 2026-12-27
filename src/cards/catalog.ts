const files = import.meta.glob('../../docs/cards/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export type CardInfo = { name: string; slug: string; set: string; kind: string; types: string[] };

export const CARDS: CardInfo[] = Object.values(files).map((md) => ({
  name: JSON.parse(md.match(/^name:\s*(".*")\s*$/m)![1]),
  slug: md.match(/^slug:\s*(\S+)\s*$/m)![1],
  set: md.match(/^set:\s*(\S+)\s*$/m)![1],
  kind: md.match(/^kind:\s*(\S+)\s*$/m)![1],
  types: md.match(/^types:\s*\[(.*)\]\s*$/m)![1].split(',').map((t) => t.trim()).filter(Boolean),
}));

export const BY_SLUG = new Map(CARDS.map((c) => [c.slug, c]));
