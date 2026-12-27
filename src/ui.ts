import { CARDS } from './cards/catalog';
import type { Card, ForestTree, Part, PartKind, Slot, Tree } from './forest/compose';

export const debug = new URLSearchParams(location.search).get('debug') === 'true';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const NAMES = new Map(CARDS.map((c) => [c.slug, c.name]));
const SLOTS: [Slot, string][] = [['top', 'oben'], ['bottom', 'unten'], ['left', 'links'], ['right', 'rechts']];
const KIND_DE: Record<PartKind, string> = { tree: 'Baum', sapling: 'Baumsprössling', top: 'oben', bottom: 'unten', left: 'links', right: 'rechts' };
const COLORS: Record<PartKind, string> = { tree: '#3ddc5a', sapling: '#a5d6a7', top: '#4da3ff', bottom: '#ff4d4d', left: '#e040fb', right: '#ffa726' };

export const setStatus = (s: string) => ($('status').textContent = s);
export const setError = (s: string) => ($('error').textContent = s);

const nameOf = (p: Card) => (p.kind === 'sapling' ? 'Baumsprössling' : p.species ? (NAMES.get(p.species) ?? p.species) : '?');

const el = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const sides = (t: Tree | ForestTree) => SLOTS.map(([slot, de]) => [de, t[slot].map(nameOf).join(', ')] as const);

/** The tree being scanned; the four slots lie around it like the cards on the table. */
export function renderTree(tree: Tree | undefined) {
  if (!tree) return $('current').replaceChildren(el('p', 'hint', 'Halte einen Baum mittig vor die Kamera'));
  const cell = (de: string, v: string) => {
    const c = el('div', `slot slot-${de}${v ? '' : ' empty'}`);
    c.append(el('small', '', de), v || '–');
    return c;
  };
  const grid = el('div', 'cross');
  grid.append(...sides(tree).map(([de, v]) => cell(de, v)), el('h2', 'slot-name', nameOf(tree.tree)));
  $('current').replaceChildren(grid);
}

const addBtn = $<HTMLButtonElement>('add');
let flashUntil = 0, cooldownUntil = 0;

/** Enables the add button for a tree that is ready; labels it with the tree's name. */
export function setAdd(tree: Tree | undefined, inView = false) {
  addBtn.disabled = !tree;
  if (performance.now() < flashUntil) return;
  addBtn.textContent = tree ? `${nameOf(tree.tree)} hinzufügen` : inView ? 'Wird erkannt …' : 'Kein Baum erkannt';
}

/** Call on a tap; false while the cooldown runs, so a double tap adds only once. */
export function confirmAdd() {
  const now = performance.now();
  if (now < cooldownUntil) return false;
  [flashUntil, cooldownUntil] = [now + 1000, now + 800];
  addBtn.textContent = 'Hinzugefügt';
  navigator.vibrate?.(30);
  return true;
}

/** The forest drawer: one row per tree with a remove button, and "Neues Spiel". */
export function renderForest(forest: ForestTree[], onRemove: (i: number) => void, onReset: () => void) {
  const summary = $('forest').querySelector('summary')!;
  summary.replaceChildren(el('span', 'when-closed', 'Dein Wald anzeigen'), el('span', 'when-open', 'Wald schließen'), el('span', 'pill', String(forest.length)));
  $('forest-list').replaceChildren(
    ...(forest.length ? forest.map((t, i) => {
      const li = el('li', '');
      const info = el('div', 'info');
      const filled = sides(t).filter(([, v]) => v).map(([de, v]) => `${de}: ${v}`);
      info.append(el('strong', '', `${i + 1}. ${nameOf(t.tree)}`), el('div', 'sub', filled.join(' · ') || 'ohne Karten'));
      li.append(info, Object.assign(el('button', 'rm', 'Entfernen'), { onclick: () => onRemove(i) }));
      return li;
    }) : [el('li', 'empty-note', 'Noch keine Bäume – scanne deinen ersten Baum.')]),
  );
  const reset = $<HTMLButtonElement>('reset');
  reset.hidden = !forest.length;
  reset.onclick = () => confirm('Neues Spiel starten? Alle Bäume werden gelöscht.') && onReset();
}

export function renderParts(parts: Part[]) {
  const pct = (x?: number) => (x === undefined ? '' : ` ${(x * 100).toFixed(0)} %`);
  $('debug-list').replaceChildren(
    ...parts.map((p) =>
      Object.assign(document.createElement('div'), {
        className: 'dbg',
        textContent: `${KIND_DE[p.kind]}${pct(p.score)} · ${nameOf(p)}${pct(p.speciesScore)}${p.symbol ? ` · Symbol ${p.symbol}` : ''}`,
      }),
    ),
  );
}

const overlay = $<HTMLCanvasElement>('overlay');
const octx = overlay.getContext('2d')!;

/** Outline of every part; the parts of the tree being scanned are drawn thicker. */
export function drawParts(parts: Part[], current: Tree | undefined, video: HTMLVideoElement, labels = debug) {
  const dpr = devicePixelRatio || 1;
  const cw = video.clientWidth, ch = video.clientHeight;
  if (overlay.width !== Math.round(cw * dpr) || overlay.height !== Math.round(ch * dpr)) {
    overlay.width = Math.round(cw * dpr);
    overlay.height = Math.round(ch * dpr);
  }
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.clearRect(0, 0, cw, ch);
  // object-fit: contain letterboxing
  const s = Math.min(cw / video.videoWidth, ch / video.videoHeight);
  const ox = (cw - video.videoWidth * s) / 2, oy = (ch - video.videoHeight * s) / 2;
  const mine = new Set(current ? [current.tree, ...SLOTS.flatMap(([slot]) => current[slot])] : []);
  octx.font = '14px system-ui';
  for (const p of parts) {
    octx.strokeStyle = octx.fillStyle = debug ? COLORS[p.kind] : p === current?.tree ? '#a9d46a' : '#f0c987';
    octx.lineWidth = debug ? (mine.has(p) ? 5 : 2) : p === current?.tree ? 4 : 3;
    octx.lineJoin = 'round';
    octx.beginPath();
    p.quad.forEach((q, i) => (i ? octx.lineTo(ox + q.x * s, oy + q.y * s) : octx.moveTo(ox + q.x * s, oy + q.y * s)));
    octx.closePath();
    octx.stroke();
    if (labels) octx.fillText(`${KIND_DE[p.kind]}: ${nameOf(p)}`, ox + p.quad[0].x * s + 4, oy + p.quad[0].y * s + 16);
  }
}
