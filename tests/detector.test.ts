import { afterEach, describe, expect, it, vi } from 'vitest';
import { DetectorCrashed, startDetector } from '../src/ml/detector';

class FakeWorker {
  static last: FakeWorker;
  onmessage!: (e: { data: unknown }) => void;
  onerror!: () => void;
  postMessage = vi.fn();
  constructor() {
    FakeWorker.last = this;
  }
  send(data: unknown) {
    this.onmessage({ data });
  }
}

const bitmap = {} as ImageBitmap;
const result = { type: 'result', parts: [], timing: { detectMs: 1, classifyMs: 2 } };

async function start() {
  vi.stubGlobal('Worker', FakeWorker);
  const starting = startDetector();
  FakeWorker.last.send({ type: 'ready' });
  return { detector: await starting, worker: FakeWorker.last };
}

describe('startDetector', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('transfers the frame and returns the result', async () => {
    const { detector, worker } = await start();
    const detection = detector.detect(bitmap);
    worker.send(result);
    expect(await detection).toMatchObject({ parts: [], timing: result.timing });
    expect(worker.postMessage).toHaveBeenCalledWith(bitmap, [bitmap]);
  });

  it('rejects with the load error', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const starting = startDetector();
    FakeWorker.last.send({ type: 'error', message: 'kein Modell' });
    await expect(starting).rejects.toThrow('kein Modell');
  });

  it('keeps working after a failed frame', async () => {
    const { detector, worker } = await start();
    const failed = detector.detect(bitmap);
    worker.send({ type: 'error', message: 'bad frame' });
    await expect(failed).rejects.toThrow('bad frame');
    const next = detector.detect(bitmap);
    worker.send(result);
    await expect(next).resolves.toMatchObject({ parts: [] });
  });

  it('rejects the pending and every later frame after a crash', async () => {
    const { detector, worker } = await start();
    const pending = detector.detect(bitmap);
    worker.onerror();
    await expect(pending).rejects.toThrow(DetectorCrashed);
    await expect(detector.detect(bitmap)).rejects.toThrow(DetectorCrashed);
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
  });
});
