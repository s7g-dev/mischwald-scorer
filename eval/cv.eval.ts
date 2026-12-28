// Offline eval on resources/fixtures. Env: CV_EVAL_FPS (2), CV_EVAL_SIDE (1920, longest side fed to the pipeline),
// CV_EVAL_MODELS (public/models).
import { it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';
import * as ort from 'onnxruntime-web/wasm';
import { PNG } from 'pngjs';
import { loadOpenCV } from '../src/cv/opencv';
import { detectParts, loadModels } from '../src/ml/models';
import { CARDS } from '../src/cards/catalog';
import { compose } from '../src/forest/compose';
import { mixupLines, newScore, readLabel, scoreFrame, scoreRows } from './parts';

/* eslint-disable @typescript-eslint/no-explicit-any */
// With several threads onnxruntime fetches its worker script from a file:// URL, which Node cannot do. Timings are single-threaded.
ort.env.wasm.numThreads = 1;

const FIX = 'resources/fixtures';
const REAL = 'resources/ml/real/test/frames';
const FPS = Number(process.env.CV_EVAL_FPS ?? 2);
const MODELS = process.env.CV_EVAL_MODELS ?? 'public/models';
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z]+/g, ' ')
    .trim();
const nameOf = (slug: string) => normalize(CARDS.find((c) => c.slug === slug)?.name ?? slug);
const MAX_SIDE = Number(process.env.CV_EVAL_SIDE ?? 1920), DBG_SIDE = 960;
const cache = (n: string) => `node_modules/.cache/cv-eval/${n}`;

const toImage = (png: PNG) => ({ data: new Uint8ClampedArray(png.data), width: png.width, height: png.height }) as ImageData;

function frames(file: string, name: string): ImageData[] {
  const dir = cache(name);
  if (/\.(jpe?g|png)$/i.test(file)) {
    const out = `${dir}@${MAX_SIDE}.png`;
    mkdirSync(cache(''), { recursive: true });
    if (!existsSync(out) || statSync(out).mtimeMs < statSync(file).mtimeMs)
      spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', file, '-vf', scale(), out], { stdio: 'inherit' });
    return [toImage(PNG.sync.read(readFileSync(out)))];
  }
  const stamp = `${dir}/.mtime`, mt = String(statSync(file).mtimeMs) + `@${FPS}@${MAX_SIDE}`;
  if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== mt) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${FPS},${scale()}`, `${dir}/%04d.png`], { stdio: 'inherit' });
    if (r.status) throw new Error('ffmpeg failed');
    writeFileSync(stamp, mt);
  }
  return readdirSync(dir).filter((f) => f.endsWith('.png')).sort().map((f) => toImage(PNG.sync.read(readFileSync(join(dir, f)))));
}
// ffmpeg applies display rotation itself; longest side -> MAX_SIDE
const scale = () => `scale='if(gt(iw,ih),${MAX_SIDE},-2)':'if(gt(iw,ih),-2,${MAX_SIDE})'`;

function resize(cv: any, img: ImageData, side: number) {
  const s = Math.min(1, side / Math.max(img.width, img.height));
  const src = cv.matFromImageData(img), dst = new cv.Mat();
  cv.resize(src, dst, new cv.Size(Math.round(img.width * s), Math.round(img.height * s)), 0, 0, cv.INTER_AREA);
  src.delete();
  return { dst, s };
}

function drawDebug(cv: any, img: ImageData, items: { q: { x: number; y: number }[]; ok: boolean; label: string }[], file: string) {
  const { dst, s } = resize(cv, img, DBG_SIDE);
  for (const { q, ok, label } of items) {
    const col = ok ? new cv.Scalar(0, 200, 0, 255) : new cv.Scalar(255, 0, 0, 255);
    const p = q.map((a) => new cv.Point(Math.round(a.x * s), Math.round(a.y * s)));
    for (let i = 0; i < 4; i++) cv.line(dst, p[i], p[(i + 1) % 4], col, 3);
    cv.putText(dst, label, new cv.Point(p[0].x, Math.max(14, p[0].y - 6)), cv.FONT_HERSHEY_SIMPLEX, 0.6, col, 2);
  }
  const png = new PNG({ width: dst.cols, height: dst.rows });
  png.data = Buffer.from(dst.data);
  writeFileSync(file, PNG.sync.write(png));
  dst.delete();
}

type Stat = { name: string; frames: number; quads: number; expected: number; cardHit: number; cardTot: number; attached: number; falseQ: number; nameTp: number; nameFound: number; nameExp: number; detMs: number; clsMs: number };
const zero = (name: string): Stat => ({ name, frames: 0, quads: 0, expected: 0, cardHit: 0, cardTot: 0, attached: 0, falseQ: 0, nameTp: 0, nameFound: 0, nameExp: 0, detMs: 0, clsMs: 0 });

// Expected cards that can each get a detected part of their own (maximum matching by augmenting paths).
function matched(cards: string[][], names: string[][]): number {
  const owner: number[] = [];
  const claim = (c: number, seen: Set<number>): boolean => names.some((n, i) => {
    if (seen.has(i) || !n.some((x) => cards[c].includes(x))) return false;
    seen.add(i);
    if (owner[i] !== undefined && !claim(owner[i], seen)) return false;
    owner[i] = c;
    return true;
  });
  return cards.filter((_, c) => claim(c, new Set())).length;
}

const table = (rows: object[]) => {
  const cols = Object.keys(rows[0]);
  return [`| ${cols.join(' | ')} |`, `|${cols.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${Object.values(r).join(' | ')} |`)].join('\n');
};

/** The report section scoring single parts against the labelme files of the real test frames. */
async function partsReport(cv: any, models: Awaited<ReturnType<typeof loadModels>>): Promise<string> {
  const labelled = existsSync(REAL) ? readdirSync(REAL).filter((f) => f.endsWith('.json')).sort() : [];
  const title = `## Parts on labelled frames (${REAL})`;
  if (!labelled.length) {
    console.log(`No labelled frames in ${REAL}, parts table skipped.`);
    return `${title}\n\nSkipped: no labelled frames.\n`;
  }
  const score = newScore();
  for (const j of labelled) {
    const { imagePath, imageWidth, imageHeight, shapes } = JSON.parse(readFileSync(join(REAL, j), 'utf8'));
    const frame = parse(j).name;
    const [img] = frames(join(REAL, parse(imagePath).base), `real-${frame}`);
    const sx = img.width / imageWidth, sy = img.height / imageHeight;
    const labels = (shapes as { label: string; points: number[][] }[]).map((s) => readLabel(s.label, s.points.map(([x, y]) => [x * sx, y * sy])));
    scoreFrame(score, frame, labels, (await detectParts(cv, models, img)).parts);
  }
  const rows = scoreRows(score);
  console.table(rows);
  const mixups = (['species', 'symbol'] as const).map((key) => {
    const lines = mixupLines(score[key]);
    const text = `${key} mix-ups:\n${lines.length ? lines.map((l) => `- ${l}`).join('\n') : '- none'}`;
    console.log(text);
    return text;
  });
  return `${title}\n\n${labelled.length} frames.\n\n${table(rows)}\n\n${mixups.join('\n\n')}\n`;
}

it('cv eval', async () => {
  const cv = await loadOpenCV();
  const models = await loadModels(async (f) => (existsSync(join(MODELS, f)) ? readFileSync(join(MODELS, f)) : undefined));
  const fixtures = readdirSync(FIX).filter((f) => f.endsWith('.json')).sort().flatMap((j) => {
    const base = parse(j).name;
    const media = readdirSync(FIX).find((f) => f !== j && parse(f).name === base && /\.(mp4|mov|webm|jpe?g|png)$/i.test(f));
    return media ? [{ name: base, file: join(FIX, media), cards: (JSON.parse(readFileSync(join(FIX, j), 'utf8')).cards as string[][]).map((c) => c.map(normalize)) }] : [];
  });
  rmSync('eval-out', { recursive: true, force: true });
  const all: Stat[] = [], total = zero('TOTAL');
  for (const fx of fixtures) {
    const st = zero(fx.name), expNames = new Set(fx.cards.flat());
    mkdirSync(`eval-out/${fx.name}`, { recursive: true });
    for (const [fi, img] of frames(fx.file, fx.name).entries()) {
      const found = new Set<string>();
      const { parts, timing } = await detectParts(cv, models, img);
      st.detMs += timing.detectMs;
      st.clsMs += timing.classifyMs;
      const quads = parts.map((p) => p.quad);
      const names = parts.map((p) => (p.species ? [nameOf(p.species)] : []));
      for (const t of compose(parts)) st.attached += t.top.length + t.bottom.length + t.left.length + t.right.length;
      names.forEach((n) => n.forEach((x) => found.add(x)));
      const ok = names.map((n) => n.some((x) => expNames.has(x)));
      st.frames++; st.quads += quads.length; st.expected += fx.cards.length;
      st.cardTot += fx.cards.length;
      st.cardHit += matched(fx.cards, names);
      st.falseQ += ok.filter((o) => !o).length;
      st.nameFound += found.size; st.nameExp += expNames.size;
      st.nameTp += [...found].filter((x) => expNames.has(x)).length;
      drawDebug(cv, img, quads.map((q, i) => ({ q, ok: ok[i], label: [...new Set(names[i])].join('+') || '?' })), `eval-out/${fx.name}/${String(fi + 1).padStart(4, '0')}.png`);
    }
    all.push(st);
  }
  for (const s of all) for (const k of Object.keys(total) as (keyof Stat)[]) if (k !== 'name') (total[k] as number) += s[k] as number;
  const f = (a: number, b: number) => (b ? (a / b).toFixed(2) : '-');
  const rows = [...all, total].map((s) => ({
    fixture: s.name.slice(0, 30), frames: s.frames, 'quads/fr': f(s.quads, s.frames), 'expected': f(s.expected, s.frames), 'attached/fr': f(s.attached, s.frames),
    'card recall': f(s.cardHit, s.cardTot), 'false q/fr': f(s.falseQ, s.frames),
    'name recall': f(s.nameTp, s.nameExp), 'name prec': f(s.nameTp, s.nameFound),
    'detect ms': (s.detMs / s.frames).toFixed(0), 'classify ms': (s.clsMs / s.frames).toFixed(0),
  }));
  console.table(rows);
  const parts = await partsReport(cv, models);
  mkdirSync('eval-out', { recursive: true });
  writeFileSync('eval-out/report.md', `# CV eval (ml, models ${MODELS}, fps ${FPS}, side ${MAX_SIDE})\n\n${table(rows)}\n\n${parts}`);
}, 3_600_000);
