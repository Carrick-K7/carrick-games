// Added 2026-10-31 for Carrick native validation; GPL-3.0-or-later.
import type { VmCorePlatform } from '../../adapter/vmCore';
import type { GameFileProvider, ResourcePolicy } from '../../resources/contracts';
import { inspectPe32 } from '../../vm86/peProbe';
import { createOfflineDplayTransport } from '../../vm86/shim/dplayTransport';
import { supportedGame, type SupportedGame } from '../catalog';
import { GAME_MANIFESTS } from '../manifest';
import type { GameSource } from '../source';
import { Win32Shim } from '../win32Shim';
import { withRa2NativeLauncher } from './installation';

/** Copy the RA2-only 640MiB machine layout without replacing the player's INI speed. */
export function createRa2Config(): SupportedGame {
  return { ...supportedGame('ra2'), defaultGameSpeed: undefined };
}

/**
 * Validate only the startup contract, not ownership, version compatibility or successful execution.
 * Files must be supplied by the host's read-only installation/session-write provider; no downloads,
 * directory write-through, replacement EXEs, fabricated launcher data or resource overlays are added.
 */
export async function prepareRa2Source(files: GameFileProvider): Promise<GameSource> {
  const game = createRa2Config();
  const executableBytes = await files.read(game.executable);
  if (!executableBytes?.length) throw new Error(`Required installation file is missing or empty: ${game.executable}`);
  if (!inspectPe32(executableBytes)) throw new Error(`Unsupported or invalid PE32 executable: ${game.executable}`);
  for (const required of GAME_MANIFESTS.ra2.playerRequired) {
    if (required.name.toLowerCase() === game.executable.toLowerCase()) continue;
    const present = files.readPrefix
      ? (await files.readPrefix(required.name, 1))?.totalSize
      : (await files.read(required.name))?.length;
    if (!present) throw new Error(`Required installation file is missing or empty: ${required.name}`);
  }
  return withRa2NativeLauncher({ game, files, executableBytes });
}

/** No negative lookup caching: writes can make missing files visible. Positive mount reuse requires
 * the actual provider's per-path isSessionImmutable capability, never this game-wide policy. */
export const RA2_RESOURCE_POLICY: ResourcePolicy<GameSource> = Object.freeze({
  async prepareSource(source: GameSource): Promise<GameSource> {
    if (source.game.id !== 'ra2') throw new Error('Only RA2 is supported by this execution closure');
    return source;
  },
  isSessionStatic: (_path: string) => false,
});

export type Ra2HostPlatform = Omit<VmCorePlatform, 'resourcePolicy' | 'createShim' | 'startupPage'>;

/** Native menu/movie path; no AI control, relay connection, LAN patch or synthetic network acknowledgement. */
export function createRa2VmPlatform(host: Ra2HostPlatform): VmCorePlatform {
  if (!host.wasmUrl?.trim() || !host.firmwareUrl?.trim()) {
    throw new Error('The platform must inject non-empty WASM and firmware artifact URLs');
  }
  return {
    ...host,
    startupPage: undefined,
    resourcePolicy: RA2_RESOURCE_POLICY,
    createShim: (memory, options, hooks) => new Win32Shim(memory, {
      ...options,
      prepareNetwork: hooks?.prepareNetwork,
      ra2NetworkEnabled: false,
      ra2NetworkTransportFactory: undefined,
      dplayTransportFactory: createOfflineDplayTransport,
    }),
  };
}

/** Host presentation pause is implemented; synthetic verification is not original RA2 gameplay evidence. */
export const RA2_PAUSE_RESUME_SUPPORTED = true;
export interface Ra2PresentationPause {
  setPresentationPaused(paused: boolean): Promise<void>;
}
/** Require an actual instance capability, never substitute stop/start or a successful no-op. */
export function requireRa2PauseResume(runtime: unknown): Ra2PresentationPause {
  if (!runtime || typeof (runtime as Ra2PresentationPause).setPresentationPaused !== 'function') {
    throw new Error('RA2 runtime does not implement same-instance presentation pause/resume');
  }
  return runtime as Ra2PresentationPause;
}
