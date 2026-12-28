import { BY_SLUG } from '../cards/catalog';
import type { PartKind, PlacedCard } from '../forest/compose';

export const debug = new URLSearchParams(location.search).get('debug') === 'true';

export const KIND_DE: Record<PartKind, string> = { tree: 'Baum', sapling: 'Baumsprössling', top: 'oben', bottom: 'unten', left: 'links', right: 'rechts' };

export function $<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

export function nameOf(card: PlacedCard): string {
  if (card.kind === 'sapling') return KIND_DE.sapling;
  if (!card.species) return '?';
  return BY_SLUG.get(card.species)?.name ?? card.species;
}

/** The symbol the card counts for; a tree card shows its own species, even when the classifier missed the symbol. */
export function symbolOf(card: PlacedCard): string | undefined {
  return card.symbol ?? (card.kind === 'tree' ? card.species : undefined);
}

/** The card's name followed by a short tag of its tree symbol; saplings have none. */
export function withSymbol(card: PlacedCard): (string | Node)[] {
  if (card.kind === 'sapling') return [nameOf(card)];
  const tree = BY_SLUG.get(symbolOf(card) ?? '')?.name;
  const tag = el('span', card.unsure ? 'symbol unsure' : 'symbol', (tree?.slice(0, 3) ?? '') + (!tree || card.unsure ? '?' : ''));
  tag.role = 'img';
  tag.title = tag.ariaLabel = `Baumsymbol ${tree ?? 'unbekannt'}${card.unsure ? ', unsicher – bitte prüfen' : ''}`;
  return [nameOf(card), ' ', tag];
}

/** A button showing one of our own SVG icons. */
export function iconButton(className: string, svg: string, label: string): HTMLButtonElement {
  const button = el('button', className);
  button.type = 'button';
  button.innerHTML = svg;
  button.firstElementChild!.setAttribute('aria-hidden', 'true');
  button.ariaLabel = label;
  return button;
}

export function setStatus(text: string): void {
  $('status').textContent = text;
}

export function setError(text: string): void {
  $('error').textContent = text;
}
