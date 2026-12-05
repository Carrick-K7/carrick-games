import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_GAMES, isSupportedGameId } from '../src/upstream/games/catalog';
import { createRa2Config, createRa2VmPlatform, prepareRa2Source, RA2_PAUSE_RESUME_SUPPORTED, requireRa2PauseResume } from '../src/upstream/games/ra2/composition';
import { WebAudioPcmSink } from '../src/upstream/adapter/audio';
import { RA2_RUNTIME_HOOKS, shortenRa2CpuCalibration } from '../src/upstream/games/ra2/runtimeHooks';
import { RA2_ABI } from '../src/upstream/games/ra2/abi';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { MemoryGameFileProvider } from '../src/upstream/resources/providers/memory';
import { createDefaultDplayTransport, DplayOfflineError } from '../src/upstream/vm86/shim/dplayTransport';
import type { GuestMemory, Win32Call } from '../src/upstream/vm86/win32';

// Structural test fixture only: not a game executable and never used as gameplay evidence.
function syntheticPe(): Uint8Array {
  const bytes = new Uint8Array(0x400);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, 0x5a4d, true);
  view.setUint32(0x3c, 0x80, true);
  view.setUint32(0x80, 0x4550, true);
  view.setUint16(0x84, 0x14c, true);
  view.setUint16(0x86, 1, true);
  view.setUint16(0x94, 0xe0, true);
  const optional = 0x98;
  view.setUint16(optional, 0x10b, true);
  view.setUint32(optional + 28, 0x400000, true);
  view.setUint32(optional + 56, 0x2000, true);
  view.setUint32(optional + 60, 0x200, true);
  const section = optional + 0xe0;
  view.setUint32(section + 8, 0x200, true);
  view.setUint32(section + 12, 0x1000, true);
  view.setUint32(section + 16, 0x200, true);
  view.setUint32(section + 20, 0x200, true);
  view.setUint32(section + 36, 0x60000020, true);
  bytes[0x200] = 0xc3;
  return bytes;
}

function installation(): MemoryGameFileProvider {
  return new MemoryGameFileProvider(new Map([
    ['game.exe', syntheticPe()], ['ra2.mix', new Uint8Array([1])],
    ['language.mix', new Uint8Array([2])], ['binkw32.dll', new Uint8Array([3])],
    ['blowfish.dll', new Uint8Array([4])], ['ra2.ini', new TextEncoder().encode('[Options]\r\nGameSpeed=4\r\n')],
  ]));
}

function memory(): GuestMemory {
  const bytes = new Uint8Array(32 * 1024 * 1024);
  return { read_memory: (offset, length) => bytes.subarray(offset, offset + length),
    write_memory: (data, offset) => { bytes.set(data, offset); } };
}

function call(key: string, args: number[] = []): Win32Call {
  const [dll, name] = key.split('!');
  return { imported: { id: 1, dll, name, key, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args };
}

afterEach(() => vi.unstubAllGlobals());

describe('RA2-only vendored composition', () => {
  it('retains the real 640MiB memory layout without exposing YR/MO or a default speed override', () => {
    expect(SUPPORTED_GAMES.map(game => game.id)).toEqual(['ra2']);
    expect(isSupportedGameId('yr')).toBe(false);
    expect(isSupportedGameId('mo')).toBe(false);
    expect(createRa2Config()).toMatchObject({ guestMemoryBytes: 640 * 1024 * 1024, arenaTop: 0x10000000 });
    expect(createRa2Config().defaultGameSpeed).toBeUndefined();
  });

  it('prepares the supplied bytes without replacement executable or INI writes', async () => {
    const files = installation();
    const write = vi.spyOn(files, 'write');
    const original = await files.read('game.exe');
    const ini = await files.read('ra2.ini');
    const source = await prepareRa2Source(files);
    expect(source.executableBytes).toEqual(original);
    expect(source.nativeLauncher).toBeUndefined();
    expect(source.sessionFiles).toBeUndefined();
    expect(source.additionalFiles).toBeUndefined();
    expect(await files.read('ra2.ini')).toEqual(ini);
    expect(write).not.toHaveBeenCalled();
  });

  it('reports missing startup files and malformed PE without a success placeholder', async () => {
    const files = installation();
    files.files.delete('blowfish.dll');
    await expect(prepareRa2Source(files)).rejects.toThrow('Blowfish.dll');
    files.files.set('game.exe', new Uint8Array([1, 2, 3]));
    await expect(prepareRa2Source(files)).rejects.toThrow('Unsupported or invalid PE32');
  });

  it('fails a partial distinct native launcher rather than silently attempting direct entry', async () => {
    const files = installation(), launcher = syntheticPe();launcher[0x200]=0x90;
    files.files.set('ra2.exe', launcher);
    await expect(prepareRa2Source(files)).rejects.toThrow('ra2.lcf');
  });

  it('does not invent LCF for byte-identical main aliases, but rejects an explicitly empty configuration', async () => {
    const files=installation(), original=await files.read('game.exe');files.files.set('ra2.exe',syntheticPe());
    const write=vi.spyOn(files,'write');const source=await prepareRa2Source(files);
    expect(source.nativeLauncher).toBeUndefined();expect(source.executableBytes).toEqual(original);expect(write).not.toHaveBeenCalled();
    files.files.set('ra2.lcf',new Uint8Array());await expect(prepareRa2Source(files)).rejects.toThrow('ra2.lcf');
  });

  it('does not treat matching length/prefix or a failed configuration read as an alias', async () => {
    const files=installation(),tailChanged=syntheticPe();tailChanged[tailChanged.length-1]=1;
    files.files.set('ra2.exe',tailChanged);await expect(prepareRa2Source(files)).rejects.toThrow('ra2.lcf');
    files.files.set('ra2.exe',syntheticPe());const read=files.read.bind(files);
    vi.spyOn(files,'read').mockImplementation(async path=>{if(path.toLowerCase()==='ra2.lcf')throw new Error('configuration read failed');return read(path);});
    await expect(prepareRa2Source(files)).rejects.toThrow('configuration read failed');
  });

  it('mounts supplied native launcher/configuration unchanged with a separate launcher memory layout', async () => {
    const files = installation();
    files.files.set('ra2.exe', syntheticPe());
    files.files.set('ra2.lcf', new Uint8Array([7, 8, 9]));
    const source = await prepareRa2Source(files);
    expect(source.nativeLauncher?.executableBytes).toEqual(syntheticPe());
    expect(source.nativeLauncher?.game.guestMemoryBytes).toBe(64 * 1024 * 1024);
    expect(source.game.guestMemoryBytes).toBe(640 * 1024 * 1024);
    expect(await source.files.read('C:\\GAME\\ra2.lcf')).toEqual(new Uint8Array([7, 8, 9]));
  });

  it('retains signature rejection and has no AI control attachment', () => {
    const mem = memory();
    const write = vi.spyOn(mem, 'write_memory');
    expect(shortenRa2CpuCalibration(mem)).toBe(false);
    const hooks = RA2_RUNTIME_HOOKS.resolve!(mem, syntheticPe());
    expect(hooks.createControl).toBeUndefined();
    hooks.prepareImage?.(mem);
    expect(write).not.toHaveBeenCalled();
    expect(() => hooks.prepareStartupPage!(mem, 'lan', () => 0x80000)).toThrow('签名');
  });

  it('requires an actual same-instance host pause capability, not stop/start', () => {
    expect(RA2_PAUSE_RESUME_SUPPORTED).toBe(true);
    expect(() => requireRa2PauseResume({ stop() {}, start() {} })).toThrow('same-instance');
    const runtime={setPresentationPaused:vi.fn(async()=>{})};
    expect(requireRa2PauseResume(runtime)).toBe(runtime);
  });
});

describe('real compatibility semantics with offline policy', () => {
  it('never creates default WebSocket/BroadcastChannel transports', () => {
    const websocket = vi.fn();
    const channel = vi.fn();
    vi.stubGlobal('WebSocket', websocket);
    vi.stubGlobal('BroadcastChannel', channel);
    vi.stubGlobal('location', { href: 'https://example.invalid/game', origin: 'https://example.invalid' });
    expect(() => createDefaultDplayTransport({ onMessage() {} })).toThrow(DplayOfflineError);
    expect(websocket).not.toHaveBeenCalled();
    expect(channel).not.toHaveBeenCalled();
  });

  it('returns DirectPlay service-provider failure without creating a session or transport', () => {
    const websocket = vi.fn();
    vi.stubGlobal('WebSocket', websocket);
    const shim = new Win32Shim(memory());
    for (const method of ['Initialize', 'InitializeConnection', 'EnumConnections', 'EnumSessions', 'Open', 'CreatePlayer', 'Send']) {
      expect(shim.dispatch(call(`DPLAYX.COM!IDirectPlay3.${method}`))?.eax).toBe(0x887700fa);
    }
    expect(websocket).not.toHaveBeenCalled();
    shim.disposeDplayTransport();
  });

  it('retains all 19 original Winsock ordinals plus real SetLastError, not unknown-API success', () => {
    const shim = new Win32Shim(memory(), { gameProfile: createRa2Config().shimProfile, ra2NetworkEnabled: false });
    const ordinals = Object.keys(RA2_ABI).filter(key => key.startsWith('WSOCK32.DLL!ord'));
    expect(ordinals.sort()).toEqual([115,116,111,8,14,9,15,23,2,3,20,17,21,7,101,57,52,11,1111,112].map(id=>`WSOCK32.DLL!ord${id}`).sort());
    expect(RA2_ABI['WSOCK32.DLL!ord112']).toBe(4);
    expect(shim.dispatch(call('WSOCK32.DLL!ord115', [0x101, 0x90000]))?.eax).toBe(0);
    expect(shim.dispatch(call('WSOCK32.DLL!ord23', [999, 2, 17]))?.eax).toBe(0xffffffff);
    expect(shim.dispatch(call('WSOCK32.DLL!ord111'))?.eax).toBe(10047);
    expect(shim.dispatch(call('WSOCK32.DLL!ord9999'))).toBeNull();
    expect(shim.dispatch(call('KERNEL32.DLL!NotImplemented'))).toBeNull();
    expect(shim.dispatch(call('WSOCK32.DLL!ord116'))?.eax).toBe(0);
  });

  it('forces offline/no-startup-page composition while forwarding instance-owned artifact URLs', () => {
    // Context construction is lazy; this composition test never starts a VM or requests audio.
    const audio = new WebAudioPcmSink();
    const platform = createRa2VmPlatform({ wasmUrl: '/release/v86.wasm', firmwareUrl: '/release/boot.bin',
      fetchBytes: async () => new Uint8Array(), scheduleFrame: emit => emit(), audio, fastFileRead: false });
    expect(platform.startupPage).toBeUndefined();
    expect(platform.wasmUrl).toBe('/release/v86.wasm');
    expect(platform.firmwareUrl).toBe('/release/boot.bin');
    expect(() => createRa2VmPlatform({ ...platform, wasmUrl: '' })).toThrow('non-empty WASM and firmware');
    expect(() => createRa2VmPlatform({ ...platform, firmwareUrl: ' ' })).toThrow('non-empty WASM and firmware');
  });
});
