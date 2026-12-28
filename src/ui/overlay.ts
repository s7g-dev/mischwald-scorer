import { SLOTS, type Part, type PartKind, type Tree } from '../forest/compose';
import { $, debug, el, KIND_DE, nameOf } from './dom';

const COLORS: Record<PartKind, string> = { tree: '#3ddc5a', sapling: '#a5d6a7', top: '#4da3ff', bottom: '#ff4d4d', left: '#e040fb', right: '#ffa726' };

/** Where the video picture lies inside its element (object-fit: contain letterboxing). */
type Transform = { scale: number; x: number; y: number };

/** Outlines over the camera picture; the parts of the tree being scanned are drawn thicker. */
export class Overlay {
  private readonly canvas = $<HTMLCanvasElement>('overlay');
  private readonly context = this.canvas.getContext('2d')!;

  constructor(private readonly video: HTMLVideoElement) {}

  /** Draws the scanned tree's parts; in debug mode all parts, with labels. */
  draw(parts: Part[], current: Tree | undefined): void {
    this.clear();
    const transform = this.videoTransform();
    const mine = new Set(current ? partsOf(current) : []);
    this.context.font = '14px system-ui';
    for (const part of debug ? parts : mine) this.drawPart(part, transform, mine.has(part), part === current?.tree);
  }

  private clear(): void {
    const ratio = devicePixelRatio || 1;
    const width = this.video.clientWidth;
    const height = this.video.clientHeight;
    this.resize(Math.round(width * ratio), Math.round(height * ratio));
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.context.clearRect(0, 0, width, height);
  }

  private resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
  }

  private videoTransform(): Transform {
    const { clientWidth, clientHeight, videoWidth, videoHeight } = this.video;
    const scale = Math.min(clientWidth / videoWidth, clientHeight / videoHeight);
    return { scale, x: (clientWidth - videoWidth * scale) / 2, y: (clientHeight - videoHeight * scale) / 2 };
  }

  private drawPart(part: Part, { scale, x, y }: Transform, isMine: boolean, isTree: boolean): void {
    const context = this.context;
    context.strokeStyle = context.fillStyle = debug ? COLORS[part.kind] : isTree ? '#a9d46a' : '#f0c987';
    context.lineWidth = debug ? (isMine ? 5 : 2) : isTree ? 4 : 3;
    context.lineJoin = 'round';
    const corners = part.quad.map((point) => ({ x: x + point.x * scale, y: y + point.y * scale }));
    context.beginPath();
    corners.forEach((corner, i) => (i ? context.lineTo(corner.x, corner.y) : context.moveTo(corner.x, corner.y)));
    context.closePath();
    context.stroke();
    if (debug) context.fillText(`${KIND_DE[part.kind]}: ${nameOf(part)}`, corners[0].x + 4, corners[0].y + 16);
  }
}

export function renderParts(parts: Part[]): void {
  $('debug-list').replaceChildren(...parts.map((part) => el('div', 'dbg', describePart(part))));
}

function partsOf(tree: Tree): Part[] {
  return [tree.tree, ...SLOTS.flatMap((slot) => tree[slot])];
}

function describePart(part: Part): string {
  const symbol = part.symbol ? ` · Symbol ${part.symbol}${percent(part.symbolScore)}` : '';
  return `${KIND_DE[part.kind]}${percent(part.score)} · ${nameOf(part)}${percent(part.speciesScore)}${symbol}`;
}

function percent(value?: number): string {
  return value === undefined ? '' : ` ${(value * 100).toFixed(0)} %`;
}
