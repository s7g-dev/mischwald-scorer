import { describe, expect, it } from 'vitest';
import { cameraAction } from '../src/camera';

const stream = { pending: false, restarted: false };

describe('cameraAction', () => {
  it('restarts a stream without frames after 5 s, once', () => {
    expect(cameraAction({ ...stream, waitedMs: 4999 })).toBe('none');
    expect(cameraAction({ ...stream, waitedMs: 5000 })).toBe('restart');
    expect(cameraAction({ ...stream, restarted: true, waitedMs: 4999 })).toBe('none');
    expect(cameraAction({ ...stream, restarted: true, waitedMs: 5000 })).toBe('message');
  });

  it('gives a pending request 20 s and never restarts it', () => {
    for (const restarted of [false, true]) {
      expect(cameraAction({ pending: true, restarted, waitedMs: 19_999 })).toBe('none');
      expect(cameraAction({ pending: true, restarted, waitedMs: 20_000 })).toBe('message');
    }
  });
});
