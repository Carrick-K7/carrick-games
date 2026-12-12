import { expect, it, vi } from 'vitest';
import { checkPublishedCache } from './published-cache.mjs';

it('checks exactly the supplied immutable release and never follows the mutable catalog', async () => {
  const sha = 'a'.repeat(40);
  const get = vi.fn().mockResolvedValueOnce(new Response(null, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } }));
  await checkPublishedCache('0.11.2', sha, get);
  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith(`https://games.carrick7.com/games/bus-sim/0.11.2/${sha}/packs/chunk--1--1.json`,
    expect.objectContaining({ redirect: 'error', cache: 'no-store' }));
  await expect(checkPublishedCache('0.11.2', 'bad', get)).rejects.toThrow(/full revision/);
  expect(get).toHaveBeenCalledTimes(1);
  for (const failure of [new Response(null, { status: 404 }), new Response(null, { headers: { 'cache-control': 'not-immutable' } })]) {
    await expect(checkPublishedCache('0.11.2', sha, async () => failure)).rejects.toThrow();
  }
});
