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

export function setStatus(text: string): void {
  $('status').textContent = text;
}

export function setError(text: string): void {
  $('error').textContent = text;
}
