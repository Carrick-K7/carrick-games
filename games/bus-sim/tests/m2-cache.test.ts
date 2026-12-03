import { describe, expect, it } from 'vitest';
import { isAuditMode } from '../src/audit-mode';
import { packFetchInit } from '../src/data';

describe('M2 pack cache policy', () => {
  const signal = new AbortController().signal;

  it('only the local dev server forces revalidation', () => {
    expect(packFetchInit(signal, true)).toMatchObject({ cache: 'no-cache' });
    expect(packFetchInit(signal, false)).not.toHaveProperty('cache');
    expect(packFetchInit(signal, false).signal).toBe(signal);
  });

  it('production leaves the decision to the immutable response headers', () => {
    const init = packFetchInit(signal, false);
    expect(init).toEqual({ signal });
  });
});

describe('M2 cold-start audit gate', () => {
  it('only ?audit=1 opts into the identity probe and the reveal PNG', () => {
    expect(isAuditMode('?audit=1')).toBe(true);
    expect(isAuditMode('?line=m288&audit=1')).toBe(true);
    expect(isAuditMode('')).toBe(false);
    expect(isAuditMode('?audit=0')).toBe(false);
    expect(isAuditMode('?audit=true')).toBe(false);
    expect(isAuditMode('?audit=1&line=m288')).toBe(true);
  });
});
