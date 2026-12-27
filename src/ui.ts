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

/** The tree being scanned and what is attached to each side. */
export function renderTree(tree: Tree | undefined) {
  $('count').textContent = tree ? nameOf(tree.tree) : 'Kein Baum im Bild';
  $('results').replaceChildren(
    ...(tree ? SLOTS : []).map(([slot, de]) =>
      Object.assign(document.createElement('li'), { textContent: `${de}: ${tree![slot].map(nameOf).join(', ') || '–'}` }),
    ),
  );
}

export const setAddEnabled = (ok: boolean) => ($<HTMLButtonElement>('add').disabled = !ok);

/** The forest drawer: one row per tree with a remove button, and "Neues Spiel". */
export function renderForest(forest: ForestTree[], onRemove: (i: number) => void, onReset: () => void) {
  $('forest').querySelector('summary')!.textContent = `Wald · ${forest.length} ${forest.length === 1 ? 'Baum' : 'Bäume'}`;
  $('forest-list').replaceChildren(
    ...forest.map((t, i) => {
      const li = document.createElement('li');
      const sides = SLOTS.map(([slot, de]) => `${de}: ${t[slot].map(nameOf).join(', ') || '–'}`).join(', ');
      const rm = Object.assign(document.createElement('button'), { textContent: '×', ariaLabel: 'Baum entfernen', onclick: () => onRemove(i) });
      li.append(`${nameOf(t.tree)} – ${sides}`, rm);
      return li;
    }),
  );
  $<HTMLButtonElement>('reset').onclick = () => confirm('Neues Spiel starten? Alle Bäume werden gelöscht.') && onReset();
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
    octx.strokeStyle = octx.fillStyle = COLORS[p.kind];
    octx.lineWidth = mine.has(p) ? 5 : 2;
    octx.beginPath();
    p.quad.forEach((q, i) => (i ? octx.lineTo(ox + q.x * s, oy + q.y * s) : octx.moveTo(ox + q.x * s, oy + q.y * s)));
    octx.closePath();
    octx.stroke();
    if (labels) octx.fillText(`${KIND_DE[p.kind]}: ${nameOf(p)}`, ox + p.quad[0].x * s + 4, oy + p.quad[0].y * s + 16);
  }
}
