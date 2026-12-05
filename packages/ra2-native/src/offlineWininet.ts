// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Bounded, synchronous, permanently offline WinINet subset. A session is local
 * bookkeeping, NOT a connection, response, authentication or license result.
 * No request handles, response bodies, cache entries or callbacks are created.
 *
 * Contracts (Microsoft):
 * https://learn.microsoft.com/en-us/windows/win32/api/wininet/nf-wininet-internetopena
 * https://learn.microsoft.com/en-us/windows/win32/api/wininet/nf-wininet-internetopenurla
 * https://learn.microsoft.com/en-us/windows/win32/api/wininet/nf-wininet-internetreadfile
 * https://learn.microsoft.com/en-us/windows/win32/api/wininet/nf-wininet-internetclosehandle
 * https://learn.microsoft.com/en-us/windows/win32/wininet/wininet-errors
 * https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-getlasterror
 *
 * Preconfigured proxy modes are saved but never resolved: URL opening fails
 * offline before proxy resolution, without inventing any configuration. Async
 * mode and flags outside the explicit masks are unsupported. Failure codes/precedence
 * for invalid guest pointers are this safe subset's contract, not a claim to
 * reproduce Windows access violations or every Windows version's errors.
 */
export interface OfflineWininetMemory {
  read_memory(offset: number, length: number): Uint8Array;
  write_memory(bytes: Uint8Array | number[], offset: number): void;
}

export const OFFLINE_WININET_MAX_SESSIONS = 64;
export const OFFLINE_WININET_MAX_TEXT_BYTES = 4096;
export const OFFLINE_WININET_MAX_URL_BYTES = 8192;
export const OFFLINE_WININET_MAX_HEADER_BYTES = 16384;

const ERROR_FILE_NOT_FOUND = 2;
const ERROR_INVALID_HANDLE = 6;
const ERROR_NOT_SUPPORTED = 50;
const ERROR_INVALID_PARAMETER = 87;
const ERROR_INTERNET_OUT_OF_HANDLES = 12001;
const ERROR_INTERNET_INVALID_URL = 12005;
const ERROR_INTERNET_UNRECOGNIZED_SCHEME = 12006;
const ERROR_INTERNET_SHUTDOWN = 12012;
const ERROR_INTERNET_INCORRECT_HANDLE_TYPE = 12018;
const ERROR_INTERNET_DISCONNECTED = 12163;
const INTERNET_FLAG_ASYNC = 0x10000000;
const INTERNET_FLAG_FROM_CACHE = 0x01000000; // INTERNET_FLAG_OFFLINE is the same bit.
// Only retrieval/cache-write/secure flags; none can enable a transport.
const OPEN_URL_FLAGS = 0x80000000 | 0x04000000 | 0x00800000; // RELOAD, NO_CACHE_WRITE, SECURE
const FIRST_HANDLE = 0x62000000;
const LAST_HANDLE = 0x62ffffff;

interface InternetSession {
  readonly agent: string;
  readonly accessType: number;
  readonly proxy: string | null;
  readonly proxyBypass: string | null;
  readonly flags: number;
}

export class OfflineWininet {
  private readonly sessions = new Map<number, InternetSession>();
  private nextHandle = FIRST_HANDLE;
  private disposed = false;
  private readonly memoryBytes: number;

  constructor(
    private readonly memory: OfflineWininetMemory,
    private readonly setLastError: (error: number) => void,
    memoryBytes?: number,
  ) {
    // Without an explicit RAM bound, exact read lengths still guard every access.
    this.memoryBytes = memoryBytes === undefined ? 0x100000000
      : Number.isSafeInteger(memoryBytes) && memoryBytes > 0 && memoryBytes <= 0x100000000 ? memoryBytes : 0;
  }

  /** null means unimplemented, never an implicit successful import. */
  dispatch(name: string, args: readonly number[]): number | null {
    const count = name === 'InternetOpenA' ? 5 : name === 'InternetOpenUrlA' ? 6
      : name === 'InternetReadFile' ? 4 : name === 'InternetCloseHandle' ? 1 : 0;
    if (!count) return null;
    if (args.length < count || args.slice(0, count).some(value => !Number.isInteger(value) || value < -0x80000000 || value > 0xffffffff)) {
      return this.fail(ERROR_INVALID_PARAMETER);
    }
    const a = args.slice(0, count).map(value => value >>> 0);
    switch (name) {
      case 'InternetOpenA': return this.open(a[0]!, a[1]!, a[2]!, a[3]!, a[4]!);
      case 'InternetOpenUrlA': return this.openUrl(a[0]!, a[1]!, a[2]!, a[3]!, a[4]!);
      case 'InternetReadFile': return this.read(a[0]!, a[3]!);
      case 'InternetCloseHandle':
        if (!this.sessions.delete(a[0]!)) return this.fail(ERROR_INVALID_HANDLE);
        return 1; // Neither successful Open nor Close is documented to clear last-error.
      default: return null;
    }
  }

  dispose(): void {
    this.sessions.clear();
    this.disposed = true;
  }

  private fail(error: number): 0 {
    this.setLastError(error);
    return 0;
  }

  private range(address: number, length: number): Uint8Array | null {
    if (!address || address + length > this.memoryBytes || address + length > 0x100000000) return null;
    try {
      const bytes = this.memory.read_memory(address, length);
      return bytes.length === length ? bytes : null;
    } catch { return null; }
  }

  /** The cap includes the terminator; no truncated string is accepted. */
  private ansiZ(address: number, maxBytes: number): string | null {
    let value = '';
    for (let i = 0; i < maxBytes; i++) {
      const byte = this.range(address + i, 1)?.[0];
      if (byte === undefined) return null;
      if (byte === 0) return value;
      value += String.fromCharCode(byte);
    }
    return null;
  }

  private open(agentPtr: number, accessType: number, proxyPtr: number, bypassPtr: number, flags: number): number {
    if (this.disposed) return this.fail(ERROR_INTERNET_SHUTDOWN);
    if (![0, 1, 3, 4].includes(accessType)) return this.fail(ERROR_INVALID_PARAMETER);
    if (flags & ~(INTERNET_FLAG_ASYNC | INTERNET_FLAG_FROM_CACHE)) return this.fail(ERROR_INVALID_PARAMETER);
    if (flags & INTERNET_FLAG_ASYNC) return this.fail(ERROR_NOT_SUPPORTED);
    const agent = this.ansiZ(agentPtr, OFFLINE_WININET_MAX_TEXT_BYTES);
    if (agent === null) return this.fail(ERROR_INVALID_PARAMETER);
    // Non-PROXY modes explicitly ignore both proxy pointers. PRECONFIG modes
    // retain the requested mode, not a fabricated resolved proxy configuration.
    const proxy = accessType === 3 ? this.ansiZ(proxyPtr, OFFLINE_WININET_MAX_TEXT_BYTES) : null;
    const proxyBypass = accessType === 3 && bypassPtr ? this.ansiZ(bypassPtr, OFFLINE_WININET_MAX_TEXT_BYTES) : null;
    if (accessType === 3 && (!proxy || (bypassPtr && !proxyBypass))) return this.fail(ERROR_INVALID_PARAMETER);
    if (this.sessions.size >= OFFLINE_WININET_MAX_SESSIONS || this.nextHandle > LAST_HANDLE) return this.fail(ERROR_INTERNET_OUT_OF_HANDLES);
    const handle = this.nextHandle++;
    this.sessions.set(handle, { agent, accessType, proxy, proxyBypass, flags });
    return handle;
  }

  private openUrl(handle: number, urlPtr: number, headersPtr: number, headersLength: number, flags: number): 0 {
    const session = this.sessions.get(handle);
    if (!session) return this.fail(ERROR_INVALID_HANDLE);
    if (flags & ~OPEN_URL_FLAGS) return this.fail(ERROR_NOT_SUPPORTED);
    const url = this.ansiZ(urlPtr, OFFLINE_WININET_MAX_URL_BYTES);
    if (url === null) return this.fail(ERROR_INVALID_PARAMETER);
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) return this.fail(ERROR_INTERNET_INVALID_URL);
    if (!/^(https?|ftp):/i.test(url)) return this.fail(ERROR_INTERNET_UNRECOGNIZED_SCHEME);
    // URL parses only local text; it performs no DNS or I/O. Reject relative,
    // empty-authority and control/space-containing URLs in this strict subset.
    if (!/^(https?|ftp):\/\/[^/?#]+/i.test(url) || /[\x00-\x20\x7f]/.test(url)) return this.fail(ERROR_INTERNET_INVALID_URL);
    try { if (!new URL(url).hostname) return this.fail(ERROR_INTERNET_INVALID_URL); }
    catch { return this.fail(ERROR_INTERNET_INVALID_URL); }
    if (!headersPtr) {
      if (headersLength !== 0 && headersLength !== 0xffffffff) return this.fail(ERROR_INVALID_PARAMETER);
    } else if (headersLength === 0xffffffff) {
      if (this.ansiZ(headersPtr, OFFLINE_WININET_MAX_HEADER_BYTES) === null) return this.fail(ERROR_INVALID_PARAMETER);
    } else if (headersLength > OFFLINE_WININET_MAX_HEADER_BYTES || !this.range(headersPtr, headersLength)) {
      return this.fail(ERROR_INVALID_PARAMETER);
    }
    // dwContext is an opaque 32-bit value, NOT a guest pointer to dereference.
    // FROM_CACHE has an actually empty cache; otherwise the network is disabled.
    return this.fail(session.flags & INTERNET_FLAG_FROM_CACHE ? ERROR_FILE_NOT_FOUND : ERROR_INTERNET_DISCONNECTED);
  }

  private read(handle: number, bytesRead: number): 0 {
    // Microsoft requires zero BEFORE work/error checks. Probe all four bytes
    // first: a null, short or wrapping output never receives a partial write.
    if (!this.range(bytesRead, 4)) return this.fail(ERROR_INVALID_PARAMETER);
    try { this.memory.write_memory(Uint8Array.of(0, 0, 0, 0), bytesRead); }
    catch { return this.fail(ERROR_INVALID_PARAMETER); }
    // There are no request handles, even for zero-length reads. Never synthesize
    // successful EOF; lpBuffer and dwNumberOfBytesToRead need not be accessed.
    return this.fail(this.sessions.has(handle) ? ERROR_INTERNET_INCORRECT_HANDLE_TYPE : ERROR_INVALID_HANDLE);
  }
}
