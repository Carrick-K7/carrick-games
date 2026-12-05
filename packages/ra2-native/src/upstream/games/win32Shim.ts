// Modified 2026-11-01: compose bounded offline WinINet session/error contracts, never a network or authorization result.
import { OfflineWininet } from '../../offlineWininet';
import { withRa2Winsock } from './ra2/winsock';
import { Win32ShimBase, type GuestMemory, type Win32Call, type Win32Result, type Win32ShimOptions } from '../vm86/win32';
import type { GameRuntimeHooks } from './runtimeHooks';

/** Application-level composition; native addresses are resolved by the selected game's session hooks. */
export class Win32Shim extends withRa2Winsock(Win32ShimBase) {
  private readonly offlineWininet: OfflineWininet;

  constructor(memory: GuestMemory, options: Win32ShimOptions & Pick<GameRuntimeHooks, 'prepareNetwork'> = {}) {
    super(memory, options);
    this.offlineWininet = new OfflineWininet(memory, (error) => { this.lastError = error; }, options.guestMemoryBytes);
    if (options.ra2NetworkEnabled) options.prepareNetwork?.(memory, (code) => this.allocateDynamicCode(code));
  }

  protected override dispatchExclusive(call: Win32Call): Win32Result | null {
    // Browser-host policy forbids external shell processes, URL launches and elevation.
    // ShellExecute's <=32 result is a real failure, never a fake HINSTANCE/success.
    // https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shellexecutea
    if (call.imported.dll.toUpperCase() === 'SHELL32.DLL' && call.imported.name === 'ShellExecuteA') {
      this.lastError = 5; // ERROR_ACCESS_DENIED / SE_ERR_ACCESSDENIED
      return { eax: 5 };
    }
    if (call.imported.dll.toUpperCase() === 'WININET.DLL') {
      const eax = this.offlineWininet.dispatch(call.imported.name, call.args);
      if (eax !== null) return { eax };
    }
    return super.dispatchExclusive(call);
  }

  override dispose(): void {
    this.offlineWininet.dispose();
    super.dispose();
  }
}
