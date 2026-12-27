const files = import.meta.glob('../../docs/cards/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const CARDS: { name: string; slug: string }[] = Object.values(files).map((md) => ({
  name: JSON.parse(md.match(/^name:\s*(".*")\s*$/m)![1]),
  slug: md.match(/^slug:\s*(\S+)\s*$/m)![1],
}));
