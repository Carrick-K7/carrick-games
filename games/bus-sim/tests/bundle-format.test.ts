import { describe, expect, it } from 'vitest';
import { parseBundleText } from '../src/bundle-format';

function chunk(key: string) {
  return { key, roads: [], buildings: [], stops: [] };
}

function bundleText(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    schemaVersion: 1,
    key: '0,0',
    chunkSize: 500,
    chunks: [chunk('0,0'), chunk('1,0')],
    ...overrides,
  });
}

describe('bundle payload contract', () => {
  it('returns the declared chunks', () => {
    const chunks = parseBundleText(bundleText(), ['0,0', '1,0']);
    expect(chunks.map(item => item.key)).toEqual(['0,0', '1,0']);
  });

  it('accepts a bundle whose chunk order differs from the manifest', () => {
    const chunks = parseBundleText(bundleText(), ['1,0', '0,0']);
    expect(chunks).toHaveLength(2);
  });

  it('rejects a wrong schemaVersion', () => {
    expect(() => parseBundleText(bundleText({ schemaVersion: 2 }), ['0,0', '1,0'])).toThrow('schemaVersion');
  });

  it('rejects a wrong chunk size', () => {
    expect(() => parseBundleText(bundleText({ chunkSize: 1000 }), ['0,0', '1,0'])).toThrow('chunkSize');
  });

  it('rejects a count mismatch against the manifest', () => {
    expect(() => parseBundleText(bundleText(), ['0,0'])).toThrow('2 chunks, manifest declares 1');
  });

  it('rejects an undeclared chunk', () => {
    expect(() => parseBundleText(bundleText({ chunks: [chunk('0,0'), chunk('9,9')] }), ['0,0', '1,0'])).toThrow('undeclared chunk 9,9');
  });

  it('rejects a repeated chunk', () => {
    expect(() => parseBundleText(bundleText({ chunks: [chunk('0,0'), chunk('0,0')] }), ['0,0', '1,0'])).toThrow('repeats chunk 0,0');
  });

  it('rejects a payload that is not a chunk', () => {
    expect(() => parseBundleText(bundleText({ chunks: [{ key: '0,0', roads: [], buildings: [] }, chunk('1,0')] }), ['0,0', '1,0'])).toThrow('payload');
  });

  it('rejects a non-object bundle', () => {
    expect(() => parseBundleText('null', ['0,0'])).toThrow('schemaVersion');
    expect(() => parseBundleText('[]', ['0,0'])).toThrow('schemaVersion');
  });
});
