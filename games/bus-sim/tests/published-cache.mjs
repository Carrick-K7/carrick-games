// A serving contract, not a property of the candidate bundle. Check a specific
// published identity, never whichever game happened to be active mid-test.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gameAssetBase, REVISION_PATTERN, VERSION_PATTERN } from '../../../packages/game-sdk/src/catalog.ts';
import { releaseURL } from '../../../scripts/release-store.mjs';

export async function checkPublishedCache(version, revision, fetcher = fetch) {
  assert(VERSION_PATTERN.test(version) && REVISION_PATTERN.test(revision), 'Expected a published Bus version and full revision');
  const url = releaseURL(`${gameAssetBase('bus-sim', version, revision)}packs/chunk--1--1.json`);
  const response = await fetcher(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  try {
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('cache-control') ?? '', /(?:^|,)\s*immutable\s*(?:,|$)/i, url);
  } finally { await response.body?.cancel(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await checkPublishedCache(process.argv[2], process.argv[3]);
}
