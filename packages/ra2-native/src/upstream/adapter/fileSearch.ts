// Modified 2026-10-31 for bounded full save-container metadata; no installation data is fetched remotely.
import { isCompoundStorage } from '../../compoundStorage';
import type { GameFileProvider } from '../resources/contracts';
import { guestFileSearch, type GuestFileEntry } from '../vm86/shim/fileSearch';
import { readSaveFileLastWriteTime } from './saveTransfer';

/** Obtain matches at the synchronous FindFirstFileA suspension point; subsequent CreateFile calls still load MIX content on demand. */
export async function readGuestFileSearch(files: GameFileProvider, pattern: string): Promise<GuestFileEntry[]> {
  const search = guestFileSearch(pattern);
  const entries: GuestFileEntry[] = [];
  for (const name of (await files.list(search.directory)) ?? []) {
    if (!search.matches(name)) continue;
    const path = search.directory ? `${search.directory}/${name}` : name;
    // A save's actual embedded time may be in a CFB mini-stream, beyond the first 4096 bytes.
    const saveFile = path.toLowerCase().endsWith('.sav');
    const info = files.readPrefix ? await files.readPrefix(path, saveFile ? 4096 : 1) : null;
    const data = !files.readPrefix ? await files.read(path) : null;
    if (info || data) {
      let lastWriteTime = saveFile ? readSaveFileLastWriteTime(info?.bytes ?? data!) : null;
      const totalSize = info?.totalSize ?? data!.length;
      if (saveFile && lastWriteTime === null && info && info.bytes.length < totalSize && totalSize <= 32 * 1024 * 1024) {
        const legacy = info.bytes.length >= 8 && new TextDecoder().decode(info.bytes.subarray(0, 8)) === 'SGBYSTG1';
        if (isCompoundStorage(info.bytes) || legacy) {
          const full = files.readRange ? await files.readRange(path, 0, totalSize) : await files.read(path);
          if (full?.length === totalSize) lastWriteTime = readSaveFileLastWriteTime(full);
        }
      }
      entries.push({
        path,
        size: info?.totalSize ?? data!.length,
        ...(lastWriteTime === null ? {} : { lastWriteTime }),
      });
    } else if ((await files.list(path))?.length) entries.push({ path, size: 0, directory: true });
  }
  return entries;
}
