import { describe, expect, it } from 'vitest';
import { offers, type PwaState } from '../src/pwa-rules';

const idle: PwaState = { forestEmpty: true, treeShown: false, installed: false, canInstall: true, updateReady: true };

describe('offers', () => {
  it('shows the install button and the update banner on an idle app', () => {
    expect(offers(idle)).toEqual({ install: true, update: true });
  });

  it('hides both once the forest has a tree', () => {
    expect(offers({ ...idle, forestEmpty: false })).toEqual({ install: false, update: false });
  });

  it('gives way to a shown tree with the install button only', () => {
    expect(offers({ ...idle, treeShown: true })).toEqual({ install: false, update: true });
  });

  it('offers no install when installed or impossible, and no update without one', () => {
    expect(offers({ ...idle, installed: true }).install).toBe(false);
    expect(offers({ ...idle, canInstall: false }).install).toBe(false);
    expect(offers({ ...idle, updateReady: false }).update).toBe(false);
  });
});
