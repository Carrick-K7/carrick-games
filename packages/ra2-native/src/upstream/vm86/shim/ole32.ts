// Modified 2026-10-31: bounded standard CFB v3 IStorage container; legacy SGBYSTG1 is read-only.
// Guest IPersistStream serialization callbacks below are unchanged. No RA2 SAV interoperability claim.
import { CFB_LIMITS, CompoundStorageError, compareCompoundNames, decodeCompoundStorage, encodeCompoundStorage,
  isCompoundStorage, validCompoundName, type CompoundStorage } from '../../../compoundStorage';
import { PROPERTY_LIMITS, PropertyStorageError, decodePropertySetStream, encodePropertySets,
  propertySetStreamName, resolvePropertyKey, type PropertySetData } from '../../../propertyStorage';
import type { Win32Call, Win32Result, GuestFileWriteReceipt, GuestFileWriteOutcome } from '../win32';
import { GUEST_CALLBACK_STRIDE } from '../pe';
import { shimTraceEnabled, type Constructor } from './state';
import type { withDplayx } from './dplayx';
import { CLSID_DIRECTPLAY, formatGuid, guidBytes, isDirectPlayIid } from './dplayx';
import { normalizeGuestPath } from '../paths';

type DplayxChain = InstanceType<ReturnType<typeof withDplayx>>;

interface OleAccess { mode: number; readable: boolean; writable: boolean }
interface OleStorageState {
  mutationEpoch: number;
  committedEpoch: number;
  pendingCommit?: { generation: number; receipt: GuestFileWriteReceipt; outcome?: GuestFileWriteOutcome; complete(): boolean };
  path: string;
  name: string;
  parent?: OleStorageState;
  storages: Map<string, OleStorageState>;
  clsid: Uint8Array;
  stateBits: number;
  created: bigint;
  modified: bigint;
  /** Preserve legal nonzero stream state bits when rewriting imported CFB. */
  streamStateBits: Map<string, number>;
  streams: Map<string, Uint8Array>;
  /** Reusable backing capacity; streams exposes views at each stream's logical length. */
  streamCapacities: Map<string, Uint8Array>;
  propertySets: Map<string, OlePropertySetState>;
}

/** COM pointer lifetime is separate from shared document/storage content.
 * https://learn.microsoft.com/en-us/windows/win32/api/unknwn/nf-unknwn-iunknown-release
 */
interface OleStorageObject extends OleAccess {
  storage: OleStorageState;
  refs: number;
}

interface OleStreamState extends OleAccess {
  storage: OleStorageState;
  name: string;
  refs: number;
  position: number;
}

interface OlePropertySetState extends PropertySetData {
  storage?: OleStorageState;
}

interface OlePropertySetStorageObject extends OleAccess {
  storage: OleStorageState;
  refs: number;
}

interface OlePropertyStorageObject extends OleAccess {
  propertySet: OlePropertySetState;
  refs: number;
}

const IID_IUNKNOWN = '{00000000-0000-0000-c000-000000000046}';
const IID_ISTORAGE = '{0000000b-0000-0000-c000-000000000046}';
const IID_ISTREAM = '{0000000c-0000-0000-c000-000000000046}';
const IID_IPROPERTYSETSTORAGE = '{0000013a-0000-0000-c000-000000000046}';
const IID_IPROPERTYSTORAGE = '{00000138-0000-0000-c000-000000000046}';

const ISTORAGE_METHODS: ReadonlyArray<readonly [string, number]> = [
  ['QueryInterface', 12],
  ['AddRef', 4],
  ['Release', 4],
  ['CreateStream', 24],
  ['OpenStream', 24],
  ['CreateStorage', 24],
  ['OpenStorage', 28],
  ['CopyTo', 20],
  ['MoveElementTo', 20],
  ['Commit', 8],
  ['Revert', 4],
  ['EnumElements', 20],
  ['DestroyElement', 8],
  ['RenameElement', 12],
  ['SetElementTimes', 20],
  ['SetClass', 8],
  ['SetStateBits', 12],
  ['Stat', 12],
];

const ISTREAM_METHODS: ReadonlyArray<readonly [string, number]> = [
  ['QueryInterface', 12],
  ['AddRef', 4],
  ['Release', 4],
  ['Read', 16],
  ['Write', 16],
  ['Seek', 20],
  ['SetSize', 12],
  ['CopyTo', 24],
  ['Commit', 8],
  ['Revert', 4],
  ['LockRegion', 24],
  ['UnlockRegion', 24],
  ['Stat', 12],
  ['Clone', 8],
];

const IPROPERTYSETSTORAGE_METHODS: ReadonlyArray<readonly [string, number]> = [
  ['QueryInterface', 12],
  ['AddRef', 4],
  ['Release', 4],
  ['Create', 24],
  ['Open', 16],
  ['Delete', 8],
  ['Enum', 8],
];

const IPROPERTYSTORAGE_METHODS: ReadonlyArray<readonly [string, number]> = [
  ['QueryInterface', 12],
  ['AddRef', 4],
  ['Release', 4],
  ['ReadMultiple', 16],
  ['WriteMultiple', 20],
  ['DeleteMultiple', 12],
  ['ReadPropertyNames', 16],
  ['WritePropertyNames', 16],
  ['DeletePropertyNames', 12],
  ['Commit', 8],
  ['Revert', 4],
  ['Enum', 8],
  ['SetTimes', 16],
  ['SetClass', 8],
  ['Stat', 8],
];

const STORAGE_MAGIC = new TextEncoder().encode('SGBYSTG1');
/** Guest-controlled IStream sizes must not turn a corrupt save pointer into a host OOM. */
const MAX_OLE_STREAM_BYTES = 64 * 1024 * 1024;
const PROPERTY_POINTER_TYPES = [8, 30, 31, 72];
const PROPERTY_SCALAR_TYPES = [0, 1, 2, 3, 4, 5, 10, 11, 16, 17, 18, 19, 20, 21, 64];

/**
 * Minimal OLE32 support. CoInitialize counts COM initialization per thread, using the main thread in a single-execution model. Besides host DirectPlay, CoCreateInstance calls guest IClassFactory objects registered with CoRegisterClassObject. RA2 creates internal objects such as Locomotor through this standard COM path; registration cannot be a successful no-op.
 */
export function withOle32<TBase extends Constructor<DplayxChain>>(Base: TBase) {
  return class extends Base {
    constructor(...args: any[]) {
      super(...args);
    }

    /** The single-execution model has one thread, so a counter tracks initialization depth. */
    private comInitCount = 0;
    private nextClassCookie = 1;
    private registeredClasses = new Map<string, { cookie: number; factory: number }>();
    private registeredClassCookies = new Map<number, string>();
    private storageVtable = 0;
    private oleCreateInstanceStub = 0;
    private streamVtable = 0;
    private propertySetStorageVtable = 0;
    private propertyStorageVtable = 0;
    private readonly storages = new Map<number, OleStorageObject>();
    private readonly streams = new Map<number, OleStreamState>();
    private readonly propertySetStorages = new Map<number, OlePropertySetStorageObject>();
    private readonly propertyStorages = new Map<number, OlePropertyStorageObject>();
    private readonly storedDocuments = new Map<string, OleStorageState>();

    dispatchOle32(call: Win32Call, key: string, _name: string, a: number[]): Win32Result | null {
      switch (key) {
        case 'OLE32.DLL!CoInitialize': {
          // Official semantics: first initialization returns S_OK(0), repeats S_FALSE(1). pvReserved must be NULL;
          // native call sites pass 0, so no check is needed here.
          const first = this.comInitCount === 0;
          this.comInitCount++;
          return { eax: first ? 0 : 1 };
        }
        case 'OLE32.DLL!OleInitialize': {
          const first = this.comInitCount === 0;
          this.comInitCount++;
          return { eax: first ? 0 : 1 };
        }
        case 'OLE32.DLL!OleUninitialize':
          this.comInitCount = Math.max(0, this.comInitCount - 1);
          return { eax: 0 };
        case 'OLE32.DLL!StringFromGUID2': {
          const value = a[0] ? formatGuid(this.readBytes(a[0], 16)) : '';
          const capacity = a[2] ?? 0;
          if (!a[1] || capacity <= value.length) return { eax: 0 };
          const bytes = new Uint8Array((value.length + 1) * 2);
          for (let i = 0; i < value.length; i++) {
            const code = value.charCodeAt(i);
            bytes[i * 2] = code & 0xff;
            bytes[i * 2 + 1] = code >>> 8;
          }
          this.memory.write_memory(bytes, a[1]);
          return { eax: value.length + 1 };
        }
        case 'OLE32.DLL!CLSIDFromString': {
          const destination = a[1] ?? 0;
          if (!destination) return { eax: 0x8000_4003 }; // E_POINTER
          if (!a[0]) {
            this.zero(destination, 16); // Treat NULL strings as GUID_NULL.
            return { eax: 0 };
          }
          const value = this.readOleWideString(a[0]).trim();
          const normalized = value.startsWith('{') ? value : `{${value}}`;
          if (!/^\{[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}$/i.test(normalized)) {
            this.zero(destination, 16);
            return { eax: 0x8004_01f3 }; // CO_E_CLASSSTRING
          }
          this.memory.write_memory(guidBytes(normalized.toLowerCase()), destination);
          return { eax: 0 };
        }
        case 'OLE32.DLL!StringFromCLSID': {
          if (!a[0] || !a[1]) return { eax: 0x8000_4003 };
          const value = formatGuid(this.readBytes(a[0], 16));
          const pointer = this.alloc((value.length + 1) * 2, true);
          const bytes = new Uint8Array((value.length + 1) * 2);
          for (let index = 0; index < value.length; index++) {
            const code = value.charCodeAt(index);
            bytes[index * 2] = code & 0xff;
            bytes[index * 2 + 1] = code >>> 8;
          }
          this.memory.write_memory(bytes, pointer);
          this.writeU32(a[1], pointer);
          return { eax: 0 };
        }
        case 'OLE32.DLL!CoRegisterClassObject': {
          const rclsid = a[0] ?? 0;
          const factory = a[1] ?? 0;
          const cookieOut = a[4] ?? 0;
          if (!rclsid || !factory || !cookieOut) return { eax: 0x8000_4003 }; // E_POINTER
          const clsid = formatGuid(this.readBytes(rclsid, 16));
          const old = this.registeredClasses.get(clsid);
          if (old) this.registeredClassCookies.delete(old.cookie);
          const cookie = this.nextClassCookie++ >>> 0 || this.nextClassCookie++ >>> 0;
          this.registeredClasses.set(clsid, { cookie, factory });
          this.registeredClassCookies.set(cookie, clsid);
          this.writeU32(cookieOut, cookie);
          return { eax: 0 };
        }
        case 'OLE32.DLL!CoRevokeClassObject': {
          const cookie = a[0] ?? 0;
          const clsid = this.registeredClassCookies.get(cookie);
          if (!clsid) return { eax: 0x8004_017b }; // CO_E_OBJNOTREG
          this.registeredClassCookies.delete(cookie);
          const registration = this.registeredClasses.get(clsid);
          if (registration?.cookie === cookie) this.registeredClasses.delete(clsid);
          return { eax: 0 };
        }
        case 'OLE32.DLL!CoFileTimeNow': {
          const fileTime = a[0] ?? 0;
          if (!fileTime) return { eax: 0x8000_4003 }; // E_POINTER
          const value = this.guestNowFileTime();
          this.writeU32(fileTime, Number(value & 0xffff_ffffn));
          this.writeU32(fileTime + 4, Number((value >> 32n) & 0xffff_ffffn));
          return { eax: 0 }; // S_OK
        }
        case 'OLE32.DLL!CoDisconnectObject':
        case 'OLE32.DLL!OleRun':
          return { eax: 0 };
        case 'OLE32.DLL!OleSaveToStream': {
          const persistStream = a[0] ?? 0;
          const stream = a[1] ?? 0;
          if (!persistStream || !stream) return { eax: 0x8000_4003 }; // E_POINTER
          this.redirectOleSaveToStream(call, persistStream, stream);
          return { eax: 0 };
        }
        case 'OLE32.DLL!OleLoadFromStream':
          if (a[2]) this.writeU32(a[2], 0);
          if (!a[0] || !a[1] || !a[2]) return { eax: 0x8000_4003 };
          this.redirectOleLoadFromStream(call, a[0], a[1], a[2]);
          return { eax: 0 };
        case 'OLE32.DLL!StgCreateDocfile': {
          const out = a[3] ?? 0;
          if (!out) return { eax: 0x8000_4003 }; // E_POINTER
          this.writeU32(out, 0);
          const path = a[0] ? normalizeGuestPath(this.readOleWideString(a[0])) : '';
          if (!path) return { eax: 0x8003_00fc }; // STG_E_INVALIDNAME
          // StgCreateDocfile(name, grfMode, reserved, out): CREATE is opt-in;
          // absent creation flags mean FAILIFTHERE, not silent truncation.
          // https://learn.microsoft.com/en-us/windows/win32/api/coml2api/nf-coml2api-stgcreatedocfile
          const mode = a[1] ?? 0;
          const modeError = this.oleModeError(mode, undefined, true);
          if (modeError) return { eax: modeError };
          if (!(mode & 0x1000) && (this.storedDocuments.has(path) || this.hasMountedFile(path))) return { eax: 0x8003_0050 };
          const storage = this.newOleStorage(path, 'Root Entry');
          this.markOleMutation(storage);
          this.storedDocuments.set(path, storage);
          this.writeU32(out, this.createStorageObject(storage, mode));
          return { eax: 0 };
        }
        case 'OLE32.DLL!StgOpenStorage': {
          const out = a[5] ?? 0;
          if (!out) return { eax: 0x8000_4003 };
          this.writeU32(out, 0);
          const path = a[0] ? normalizeGuestPath(this.readOleWideString(a[0])) : '';
          const mode = a[2] ?? 0, modeError = this.oleModeError(mode);
          if (modeError || a[1] || a[3] || a[4]) return { eax: modeError || 0x8003_0001 };
          let storage = this.storedDocuments.get(path);
          if (!storage) {
            const bytes = this.getMountedFileBytes(path);
            if (bytes) {
              storage = this.decodeStorage(path, bytes);
              if (!storage) return { eax: 0x8003_00fb }; // STG_E_INVALIDHEADER (including unsupported CFB v4)
            }
            if (storage) this.storedDocuments.set(path, storage);
          }
          if (!storage) return { eax: 0x8003_0002 }; // STG_E_FILENOTFOUND
          this.writeU32(out, this.createStorageObject(storage, mode));
          return { eax: 0 };
        }
        default:
          if (key.startsWith('OLE32.DLL!IStorage.')) {
            return this.dispatchStorage(key.slice('OLE32.DLL!IStorage.'.length), a);
          }
          if (key.startsWith('OLE32.DLL!IStream.')) {
            return this.dispatchStream(key.slice('OLE32.DLL!IStream.'.length), a);
          }
          if (key.startsWith('OLE32.DLL!IPropertySetStorage.') || key.startsWith('OLE32.DLL!IPropertyStorage.')) {
            try {
              return key.startsWith('OLE32.DLL!IPropertySetStorage.')
                ? this.dispatchPropertySetStorage(key.slice('OLE32.DLL!IPropertySetStorage.'.length), a)
                : this.dispatchPropertyStorage(key.slice('OLE32.DLL!IPropertyStorage.'.length), a);
            } catch (error) {
              if (error instanceof PropertyStorageError) return { eax: error.unsupported ? 0x8003_0001 : 0x8003_0057 };
              throw error;
            }
          }
          return null;
        case 'OLE32.DLL!CoCreateInstance': {
          // stdcall with five arguments and 20 bytes: rclsid, pUnkOuter, dwClsContext, riid, ppv.
          const rclsid = a[0] ?? 0;
          const pUnkOuter = a[1] ?? 0;
          const riid = a[3] ?? 0;
          const ppv = a[4] ?? 0;
          const clsid = rclsid ? formatGuid(this.readBytes(rclsid, 16)) : '(null)';
          const iid = riid ? formatGuid(this.readBytes(riid, 16)) : '(null)';
          if (!ppv) return { eax: 0x8000_4003 }; // E_POINTER
          this.writeU32(ppv, 0);
          if (pUnkOuter) return { eax: 0x8004_0110 }; // CLASS_E_NOAGGREGATION
          const registration = this.registeredClasses.get(clsid);
          if (registration) {
            this.redirectRegisteredCoCreate(call, registration.factory, pUnkOuter, riid, ppv);
            return { eax: 0 };
          }
          if (clsid === CLSID_DIRECTPLAY) {
            if (isDirectPlayIid(iid)) {
              this.writeU32(ppv, this.createDirectPlay());
              return { eax: 0 }; // S_OK
            }
            this.unimplementedDetail = `CLSID_DirectPlay 请求未实现的接口 riid=${iid}`;
            return null;
          }
          if (clsid === '{1440ad10-6aa8-11d1-b6f9-00a024ddafd1}') {
            const module = this.loadedGuestDlls.get('blowfish.dll');
            const getClassObject = module?.exports.get('DllGetClassObject');
            if (module?.initialized && getClassObject) {
              this.redirectGuestCoCreate(call, getClassObject, rclsid, pUnkOuter, riid, ppv);
              return { eax: 0 };
            }
          }
          // RA2 probes optional WOL/DirectPlay lobby COM classes. These external components are not registered
          // in single-player; return Windows class-not-registered so the game takes its offline path.
          return { eax: 0x8004_0154 }; // REGDB_E_CLASSNOTREG
        }
      }
    }
    private createStorageObject(storage: OleStorageState, mode: number): number {
      if (!this.storageVtable) {
        this.storageVtable = this.alloc(ISTORAGE_METHODS.length * 4, true);
        ISTORAGE_METHODS.forEach(([name, bytes], index) => {
          this.writeU32(
            this.storageVtable + index * 4,
            this.registerDynamicWin32Import('OLE32.DLL', `IStorage.${name}`, bytes),
          );
        });
      }
      const object = this.alloc(8, true);
      this.writeU32(object, this.storageVtable);
      this.storages.set(object, { storage, refs: 1, ...this.oleAccess(mode) });
      return object;
    }

    private createStreamObject(storage: OleStorageState, name: string, mode: number): number {
      if (!this.streamVtable) {
        this.streamVtable = this.alloc(ISTREAM_METHODS.length * 4, true);
        ISTREAM_METHODS.forEach(([method, bytes], index) => {
          this.writeU32(
            this.streamVtable + index * 4,
            this.registerDynamicWin32Import('OLE32.DLL', `IStream.${method}`, bytes),
          );
        });
      }
      const object = this.alloc(8, true);
      this.writeU32(object, this.streamVtable);
      this.streams.set(object, { storage, name, refs: 1, position: 0, ...this.oleAccess(mode) });
      return object;
    }

    private createPropertySetStorageObject(storage: OleStorageState, mode: number): number {
      if (!this.propertySetStorageVtable) {
        this.propertySetStorageVtable = this.alloc(IPROPERTYSETSTORAGE_METHODS.length * 4, true);
        IPROPERTYSETSTORAGE_METHODS.forEach(([method, bytes], index) => {
          this.writeU32(
            this.propertySetStorageVtable + index * 4,
            this.registerDynamicWin32Import('OLE32.DLL', `IPropertySetStorage.${method}`, bytes),
          );
        });
      }
      const object = this.alloc(8, true);
      this.writeU32(object, this.propertySetStorageVtable);
      this.propertySetStorages.set(object, { storage, refs: 1, ...this.oleAccess(mode) });
      return object;
    }

    private createPropertyStorageObject(propertySet: OlePropertySetState, mode: number): number {
      if (!this.propertyStorageVtable) {
        this.propertyStorageVtable = this.alloc(IPROPERTYSTORAGE_METHODS.length * 4, true);
        IPROPERTYSTORAGE_METHODS.forEach(([method, bytes], index) => {
          this.writeU32(
            this.propertyStorageVtable + index * 4,
            this.registerDynamicWin32Import('OLE32.DLL', `IPropertyStorage.${method}`, bytes),
          );
        });
      }
      const object = this.alloc(8, true);
      this.writeU32(object, this.propertyStorageVtable);
      this.propertyStorages.set(object, { propertySet, refs: 1, ...this.oleAccess(mode) });
      return object;
    }

    private dispatchStorage(method: string, a: number[]): Win32Result {
      const object = a[0] ?? 0;
      const wrapper = this.storages.get(object);
      if (!wrapper) return { eax: 0x8003_0008 }; // STG_E_INVALIDHANDLE
      const storage = wrapper.storage;
      if (['SetClass', 'SetStateBits', 'SetElementTimes', 'DestroyElement', 'RenameElement'].includes(method) && !wrapper.writable)
        return { eax: 0x8003_0005 };
      switch (method) {
        case 'QueryInterface':
          return this.queryStorageInterface(object, wrapper, a[1] ?? 0, a[2] ?? 0);
        case 'AddRef':
          return { eax: ++wrapper.refs };
        case 'Release': {
          wrapper.refs--;
          if (wrapper.refs === 0) this.storages.delete(object);
          return { eax: wrapper.refs };
        }
        case 'CreateStream': {
          const out = a[5] ?? 0;
          if (!out) return { eax: 0x8000_4003 };
          this.writeU32(out, 0);
          const mode = a[2] ?? 0, modeError = this.oleModeError(mode, wrapper, true);
          if (modeError) return { eax: modeError };
          const requested = this.readOleWideString(a[1] ?? 0);
          if (!validCompoundName(requested)) return { eax: 0x8003_00fc };
          const existing = this.oleElementName(storage, requested);
          // IStorage::CreateStream includes this at a[0], so grfMode is a[2].
          // https://learn.microsoft.com/en-us/windows/win32/api/objidl/nf-objidl-istorage-createstream
          if (existing && !((a[2] ?? 0) & 0x1000)) return { eax: 0x8003_0050 }; // STGM_FAILIFTHERE
          if (this.hasOlePropertyStream(storage, requested)) return { eax: 0x8003_0001 }; // raw/property writers must not silently clobber each other
          if (existing && storage.storages.has(existing)) return { eax: 0x8003_0050 };
          if (!existing && this.oleStorageUsage(storage).entries >= CFB_LIMITS.entries) return { eax: 0x8003_0070 };
          // Keep original spelling for case-insensitive replacement/open.
          const name = existing ?? requested;
          storage.streams.set(name, new Uint8Array());
          storage.streamCapacities.delete(name);
          storage.streamStateBits.delete(name);
          this.markOleMutation(storage);
          this.writeU32(out, this.createStreamObject(storage, name, mode));
          return { eax: 0 };
        }
        case 'OpenStream': {
          const out = a[5] ?? 0;
          if (!out) return { eax: 0x8000_4003 };
          this.writeU32(out, 0);
          const mode = a[3] ?? 0, modeError = this.oleModeError(mode, wrapper, false);
          if (modeError) return { eax: modeError };
          const name = this.oleElementName(storage, this.readOleWideString(a[1] ?? 0));
          if (!name || !storage.streams.has(name)) return { eax: 0x8003_0002 };
          this.writeU32(out, this.createStreamObject(storage, name, mode));
          return { eax: 0 };
        }
        case 'CreateStorage': {
          const out = a[5] ?? 0;
          if (!out) return { eax: 0x8000_4003 };
          this.writeU32(out, 0);
          const mode = a[2] ?? 0, modeError = this.oleModeError(mode, wrapper, true);
          if (modeError) return { eax: modeError };
          const name = this.readOleWideString(a[1] ?? 0);
          if (!validCompoundName(name)) return { eax: 0x8003_00fc };
          if (this.oleElementName(storage, name)) return { eax: 0x8003_0050 }; // STG_E_FILEALREADYEXISTS
          let depth = 1, ancestor = storage;
          while (ancestor.parent) { depth++; ancestor = ancestor.parent; }
          if (depth > CFB_LIMITS.depth || this.oleStorageUsage(storage).entries >= CFB_LIMITS.entries) return { eax: 0x8003_0070 };
          const child = this.newOleStorage(storage.path, name, storage);
          storage.storages.set(name, child);
          this.markOleMutation(storage);
          this.writeU32(out, this.createStorageObject(child, mode));
          return { eax: 0 };
        }
        case 'OpenStorage': {
          const out = a[6] ?? 0;
          if (!out) return { eax: 0x8000_4003 };
          this.writeU32(out, 0);
          const mode = a[3] ?? 0, modeError = this.oleModeError(mode, wrapper, false);
          if (modeError) return { eax: modeError };
          const name = this.oleElementName(storage, this.readOleWideString(a[1] ?? 0));
          const child = name ? storage.storages.get(name) : undefined;
          if (!child) return { eax: 0x8003_0002 };
          this.writeU32(out, this.createStorageObject(child, mode));
          return { eax: 0 };
        }
        case 'Commit':
          return this.commitStorage(storage, wrapper, a[1] ?? 0);
        case 'SetClass':
          if (!a[1]) return { eax: 0x8000_4003 };
          if (!this.oleBytesEqual(storage.clsid, this.readBytes(a[1], 16))) this.markOleMutation(storage);
          storage.clsid = this.readBytes(a[1], 16).slice();
          return { eax: 0 };
        case 'SetStateBits': {
          const next = ((storage.stateBits & ~(a[2] ?? 0)) | ((a[1] ?? 0) & (a[2] ?? 0))) >>> 0;
          if (storage.stateBits !== next) this.markOleMutation(storage);
          storage.stateBits = next;
          return { eax: 0 };
        }
        case 'SetElementTimes': {
          // CFB records creation/modification times only for nested storage
          // entries; access/stream/root filesystem times need separate support.
          if (!a[1] || a[3]) return { eax: 0x8003_0001 };
          const name = this.oleElementName(storage, this.readOleWideString(a[1]));
          const child = name ? storage.storages.get(name) : undefined;
          if (!child) return { eax: name ? 0x8003_0001 : 0x8003_0002 };
          const created = a[2] ? BigInt(this.readU32(a[2])) | BigInt(this.readU32(a[2] + 4)) << 32n : child.created;
          const modified = a[4] ? BigInt(this.readU32(a[4])) | BigInt(this.readU32(a[4] + 4)) << 32n : child.modified;
          if (created !== child.created || modified !== child.modified) this.markOleMutation(storage);
          child.created = created; child.modified = modified;
          return { eax: 0 };
        }
        case 'DestroyElement': {
          const name = this.oleElementName(storage, this.readOleWideString(a[1] ?? 0));
          if (!name) return { eax: 0x8003_0002 };
          if (this.hasOlePropertyStream(storage, name)) return { eax: 0x8003_0001 };
          storage.streamCapacities.delete(name);
          storage.streamStateBits.delete(name);
          storage.streams.delete(name);
          storage.storages.delete(name);
          this.markOleMutation(storage);
          return { eax: 0 };
        }
        case 'RenameElement': {
          const oldName = this.oleElementName(storage, this.readOleWideString(a[1] ?? 0));
          const newName = this.readOleWideString(a[2] ?? 0);
          if (!oldName) return { eax: 0x8003_0002 };
          if (!validCompoundName(newName)) return { eax: 0x8003_00fc };
          if (this.hasOlePropertyStream(storage, oldName) || this.hasOlePropertyStream(storage, newName)) return { eax: 0x8003_0001 };
          const collision = this.oleElementName(storage, newName);
          if (collision && collision !== oldName) return { eax: 0x8003_0050 };
          if (oldName === newName) return { eax: 0 };
          this.markOleMutation(storage);
          const child = storage.storages.get(oldName);
          if (child) {
            storage.storages.delete(oldName); child.name = newName; storage.storages.set(newName, child);
          } else {
            const bytes = storage.streams.get(oldName)!;
            const capacity = storage.streamCapacities.get(oldName);
            const bits = storage.streamStateBits.get(oldName);
            storage.streams.delete(oldName); storage.streams.set(newName, bytes);
            storage.streamCapacities.delete(oldName);
            if (capacity) storage.streamCapacities.set(newName, capacity);
            storage.streamStateBits.delete(oldName);
            if (bits !== undefined) storage.streamStateBits.set(newName, bits);
            for (const stream of this.streams.values()) if (stream.storage === storage && stream.name === oldName) stream.name = newName;
          }
          return { eax: 0 };
        }
        case 'Stat':
          if (!a[1]) return { eax: 0x8000_4003 };
          this.zero(a[1], 72);
          this.writeU32(a[1] + 4, 1); // STGTY_STORAGE
          this.writeU32(a[1] + 16, Number(storage.modified & 0xffffffffn));
          this.writeU32(a[1] + 20, Number(storage.modified >> 32n));
          this.writeU32(a[1] + 24, Number(storage.created & 0xffffffffn));
          this.writeU32(a[1] + 28, Number(storage.created >> 32n));
          this.memory.write_memory(storage.clsid, a[1] + 48);
          this.writeU32(a[1] + 64, storage.stateBits);
          this.writeU32(a[1] + 40, wrapper.mode);
          return { eax: 0 };
        default:
          return { eax: 0x8003_0001 }; // STG_E_INVALIDFUNCTION
      }
    }

    private dispatchStream(method: string, a: number[]): Win32Result {
      const object = a[0] ?? 0;
      const stream = this.streams.get(object);
      if (!stream) return { eax: 0x8003_0008 };
      switch (method) {
        case 'QueryInterface':
          return this.queryStreamInterface(object, stream, a[1] ?? 0, a[2] ?? 0);
        case 'AddRef':
          return { eax: ++stream.refs };
        case 'Release':
          stream.refs = Math.max(0, stream.refs - 1);
          if (!stream.refs) this.streams.delete(object);
          return { eax: stream.refs };
        case 'Read': {
          if (!stream.readable) { if (a[3]) this.writeU32(a[3], 0); return { eax: 0x8003_0005 }; }
          const bytes = stream.storage.streams.get(stream.name) ?? new Uint8Array();
          const count = Math.min(a[2] ?? 0, Math.max(0, bytes.length - stream.position));
          if (count && a[1]) this.memory.write_memory(bytes.subarray(stream.position, stream.position + count), a[1]);
          stream.position += count;
          if (a[3]) this.writeU32(a[3], count);
          return { eax: count === (a[2] ?? 0) ? 0 : 1 }; // S_OK / S_FALSE
        }
        case 'Write': {
          if (!stream.writable) { if (a[3]) this.writeU32(a[3], 0); return { eax: 0x8003_0005 }; }
          if (this.hasOlePropertyStream(stream.storage, stream.name)) return { eax: 0x8003_0001 };
          const count = (a[2] ?? 0) >>> 0;
          const old = stream.storage.streams.get(stream.name) ?? new Uint8Array();
          if (!count) { if (a[3]) this.writeU32(a[3], 0); return { eax: 0 }; }
          if (!a[1]) { if (a[3]) this.writeU32(a[3], 0); return { eax: 0x8000_4003 }; }
          const end = stream.position + count;
          const changed = end > old.length || !this.oleBytesEqual(old.subarray(stream.position, end), this.readBytes(a[1], count));
          if (shimTraceEnabled('VM_TRACE_FILE_WRITE')) {
            console.log(
              `[VM OLE] IStream.Write ${stream.storage.path}/${stream.name} pos=${stream.position} count=${count} end=${end} old=${old.length}`,
            );
          }
          if (stream.position > MAX_OLE_STREAM_BYTES || count > MAX_OLE_STREAM_BYTES - stream.position) {
            if (a[3]) this.writeU32(a[3], 0);
            return { eax: 0x8003_0070 }; // STG_E_MEDIUMFULL
          }
          const capacity = this.growOleStream(stream, old, end);
          if (!capacity) { if (a[3]) this.writeU32(a[3], 0); return { eax: 0x8003_0070 }; }
          const logicalLength = Math.max(old.length, end);
          if (stream.position > old.length) capacity.fill(0, old.length, stream.position);
          if (count && a[1]) capacity.set(this.readBytes(a[1], count), stream.position);
          stream.storage.streamCapacities.set(stream.name, capacity);
          stream.storage.streams.set(stream.name, capacity.subarray(0, logicalLength));
          if (changed) this.markOleMutation(stream.storage);
          stream.position = end;
          if (a[3]) this.writeU32(a[3], count);
          return { eax: 0 };
        }
        case 'Seek': {
          const low = (a[1] ?? 0) >>> 0;
          const high = (a[2] ?? 0) >>> 0;
          const origin = (a[3] ?? 0) >>> 0;
          if (origin > 2) return { eax: 0x8003_0001 }; // STG_E_INVALIDFUNCTION
          // Seek's 64-bit displacement is unsigned for SET, signed for CUR/END.
          // Check the exact result before narrowing to our bounded host position;
          // never alias high-word offsets onto low-word data or clamp negatives.
          // https://learn.microsoft.com/en-us/windows/win32/api/objidl/nf-objidl-istream-seek
          const raw = (BigInt(high) << 32n) | BigInt(low);
          const displacement = origin === 0 ? raw : BigInt.asIntN(64, raw);
          const size = stream.storage.streams.get(stream.name)?.length ?? 0;
          const base = origin === 1 ? stream.position : origin === 2 ? size : 0;
          const position = BigInt(base) + displacement;
          if (position < 0n || position > BigInt(MAX_OLE_STREAM_BYTES)) return { eax: 0x8003_0001 };
          stream.position = Number(position);
          if (shimTraceEnabled('VM_TRACE_FILE_WRITE')) {
            console.log(
              `[VM OLE] IStream.Seek ${stream.storage.path}/${stream.name} origin=${origin} low=0x${(low >>> 0).toString(16)} high=0x${(high >>> 0).toString(16)} ->${stream.position}`,
            );
          }
          if (a[4]) {
            this.writeU32(a[4], Number(position & 0xffff_ffffn));
            this.writeU32(a[4] + 4, Number(position >> 32n));
          }
          return { eax: 0 };
        }
        case 'SetSize': {
          if (!stream.writable) return { eax: 0x8003_0005 };
          if (this.hasOlePropertyStream(stream.storage, stream.name)) return { eax: 0x8003_0001 };
          if (a[2]) return { eax: 0x8003_0070 }; // STG_E_MEDIUMFULL（>4GiB）
          const size = (a[1] ?? 0) >>> 0;
          if (shimTraceEnabled('VM_TRACE_FILE_WRITE')) {
            console.log(
              `[VM OLE] IStream.SetSize ${stream.storage.path}/${stream.name} size=${size} high=${a[2] ?? 0}`,
            );
          }
          if (size > MAX_OLE_STREAM_BYTES) return { eax: 0x8003_0070 };
          const old = stream.storage.streams.get(stream.name) ?? new Uint8Array();
          if (size === old.length) return { eax: 0 };
          const capacity = this.growOleStream(stream, old, size);
          if (!capacity) return { eax: 0x8003_0070 };
          if (size > old.length) {
            // A stream expanded after a prior shrink must expose zero-filled bytes.
            capacity.fill(0, old.length, size);
          }
          stream.storage.streamCapacities.set(stream.name, capacity);
          stream.storage.streams.set(stream.name, capacity.subarray(0, size));
          this.markOleMutation(stream.storage);
          // SetSize never moves the seek pointer, including truncation past it.
          // https://learn.microsoft.com/en-us/windows/win32/api/objidl/nf-objidl-istream-setsize
          return { eax: 0 };
        }
        case 'Commit':
          return this.commitStorage(stream.storage, stream, a[1] ?? 0);
        case 'Stat':
          if (!a[1]) return { eax: 0x8000_4003 };
          this.zero(a[1], 72);
          this.writeU32(a[1] + 4, 2); // STGTY_STREAM
          this.writeU32(a[1] + 8, stream.storage.streams.get(stream.name)?.length ?? 0);
          this.writeU32(a[1] + 40, stream.mode);
          return { eax: 0 };
        case 'Revert':
        case 'LockRegion':
        case 'UnlockRegion':
          return { eax: 0x8003_0001 }; // no fabricated transaction or locking support
        default:
          return { eax: 0x8003_0001 };
      }
    }

    private queryStorageInterface(
      object: number,
      wrapper: OleStorageObject,
      iidPointer: number,
      output: number,
    ): Win32Result {
      if (!output) return { eax: 0x8000_4003 }; // E_POINTER
      this.writeU32(output, 0);
      if (!iidPointer) return { eax: 0x8000_4003 };
      const iid = formatGuid(this.readBytes(iidPointer, 16));
      if (iid === IID_IUNKNOWN || iid === IID_ISTORAGE) {
        wrapper.refs++;
        this.writeU32(output, object);
        return { eax: 0 };
      }
      if (iid === IID_IPROPERTYSETSTORAGE) {
        this.writeU32(output, this.createPropertySetStorageObject(wrapper.storage, wrapper.mode));
        return { eax: 0 };
      }
      return { eax: 0x8000_4002 }; // E_NOINTERFACE
    }

    private queryStreamInterface(
      object: number,
      stream: OleStreamState,
      iidPointer: number,
      output: number,
    ): Win32Result {
      if (!output) return { eax: 0x8000_4003 };
      this.writeU32(output, 0);
      if (!iidPointer) return { eax: 0x8000_4003 };
      const iid = formatGuid(this.readBytes(iidPointer, 16));
      if (iid !== IID_IUNKNOWN && iid !== IID_ISTREAM) return { eax: 0x8000_4002 };
      stream.refs++;
      this.writeU32(output, object);
      return { eax: 0 };
    }

    private dispatchPropertySetStorage(method: string, a: number[]): Win32Result {
      const object = a[0] ?? 0;
      const wrapper = this.propertySetStorages.get(object);
      if (!wrapper) return { eax: 0x8003_0008 }; // STG_E_INVALIDHANDLE
      switch (method) {
        case 'QueryInterface': {
          const output = a[2] ?? 0;
          if (!output) return { eax: 0x8000_4003 };
          this.writeU32(output, 0);
          if (!a[1]) return { eax: 0x8000_4003 };
          const iid = formatGuid(this.readBytes(a[1], 16));
          if (iid !== IID_IUNKNOWN && iid !== IID_IPROPERTYSETSTORAGE) return { eax: 0x8000_4002 };
          wrapper.refs++;
          this.writeU32(output, object);
          return { eax: 0 };
        }
        case 'AddRef':
          return { eax: ++wrapper.refs };
        case 'Release':
          wrapper.refs = Math.max(0, wrapper.refs - 1);
          if (!wrapper.refs) this.propertySetStorages.delete(object);
          return { eax: wrapper.refs };
        case 'Create': {
          const output = a[5] ?? 0;
          if (!a[1] || !output) return { eax: 0x8000_4003 };
          this.writeU32(output, 0);
          const mode = a[4] ?? 0, modeError = this.oleModeError(mode, wrapper, true);
          if (modeError) return { eax: modeError };
          const flags = a[3] ?? 0;
          if (flags & ~2) return { eax: 0x8003_00ff }; // only PROPSETFLAG_ANSI; no non-simple/case-sensitive mode
          const fmtid = this.readBytes(a[1], 16).slice();
          const key = formatGuid(fmtid);
          const loaded = this.loadOlePropertyStream(wrapper.storage, fmtid);
          if (loaded !== 0 && loaded !== 0x8003_0002) return { eax: loaded };
          if (wrapper.storage.propertySets.has(key) && !((a[4] ?? 0) & 0x1000)) return { eax: 0x8003_0050 };
          if (!wrapper.storage.propertySets.has(key) && wrapper.storage.propertySets.size >= PROPERTY_LIMITS.sets) return { eax: 0x8003_0070 };
          const cp = flags & 2 ? 950 : 1200;
          const propertySet: OlePropertySetState = { fmtid, storage: wrapper.storage, names: new Map(),
            clsid: a[2] ? this.readBytes(a[2], 16).slice() : new Uint8Array(16),
            values: new Map([['id:1', { type: 2, data: [cp & 255, cp >>> 8, 0, 0, 0, 0, 0, 0] }],
              ['id:2147483648', { type: 19, data: [4, 4, 0, 0, 0, 0, 0, 0] }]]) }; // GetUserDefaultLCID = zh-TW 0x0404
          const candidate = new Map(wrapper.storage.propertySets); candidate.set(key, propertySet);
          this.validateOlePropertySets(wrapper.storage, candidate); // validate shared header/size before replacing anything
          wrapper.storage.propertySets.set(key, propertySet);
          this.markOleMutation(wrapper.storage);
          this.writeU32(output, this.createPropertyStorageObject(propertySet, mode));
          return { eax: 0 };
        }
        case 'Open': {
          const output = a[3] ?? 0;
          if (!a[1] || !output) return { eax: 0x8000_4003 };
          this.writeU32(output, 0);
          const mode = a[2] ?? 0, modeError = this.oleModeError(mode, wrapper, false);
          if (modeError) return { eax: modeError };
          const fmtid = this.readBytes(a[1], 16);
          const loaded = this.loadOlePropertyStream(wrapper.storage, fmtid);
          if (loaded !== 0) return { eax: loaded };
          const propertySet = wrapper.storage.propertySets.get(formatGuid(fmtid));
          if (!propertySet) return { eax: 0x8003_0002 }; // STG_E_FILENOTFOUND
          this.writeU32(output, this.createPropertyStorageObject(propertySet, mode));
          return { eax: 0 };
        }
        case 'Delete': {
          if (!wrapper.writable) return { eax: 0x8003_0005 };
          if (!a[1]) return { eax: 0x8000_4003 };
          const fmtid = this.readBytes(a[1], 16), loaded = this.loadOlePropertyStream(wrapper.storage, fmtid);
          if (loaded !== 0) return { eax: loaded };
          const key = formatGuid(fmtid);
          if (!wrapper.storage.propertySets.delete(key)) return { eax: 0x8003_0002 };
          this.markOleMutation(wrapper.storage);
          // Deleting the first section removes the shared two-section stream;
          // deleting UserDefined alone leaves DocumentSummaryInformation intact.
          // https://learn.microsoft.com/en-us/windows/win32/api/propidl/nn-propidl-ipropertysetstorage
          if (key === '{d5cdd502-2e9c-101b-9397-08002b2cf9ae}')
            wrapper.storage.propertySets.delete('{d5cdd505-2e9c-101b-9397-08002b2cf9ae}');
          const name = this.oleElementName(wrapper.storage, propertySetStreamName(fmtid));
          if (name) { wrapper.storage.streams.delete(name); wrapper.storage.streamCapacities.delete(name); wrapper.storage.streamStateBits.delete(name); }
          return { eax: 0 };
        }
        case 'Enum':
          if (a[1]) this.writeU32(a[1], 0);
          return { eax: 0x8000_4001 }; // E_NOTIMPL
        default:
          return { eax: 0x8003_0001 };
      }
    }

    private dispatchPropertyStorage(method: string, a: number[]): Win32Result {
      const object = a[0] ?? 0;
      const wrapper = this.propertyStorages.get(object);
      if (!wrapper) return { eax: 0x8003_0008 };
      // All wrappers of a deleted/replaced section become reverted. Retain only
      // IUnknown lifetime operations so callers can release outstanding pointers;
      // comparing identity also prevents a recreated FMTID reviving old handles.
      if (!['QueryInterface', 'AddRef', 'Release'].includes(method) &&
        wrapper.propertySet.storage?.propertySets.get(formatGuid(wrapper.propertySet.fmtid)) !== wrapper.propertySet)
        return { eax: 0x8003_0102 }; // STG_E_REVERTED
      if (['WriteMultiple', 'DeleteMultiple', 'WritePropertyNames', 'DeletePropertyNames', 'SetClass'].includes(method) && !wrapper.writable) return { eax: 0x8003_0005 };
      if (['ReadMultiple', 'ReadPropertyNames'].includes(method) && !wrapper.readable) return { eax: 0x8003_0005 };
      if (['ReadMultiple', 'WriteMultiple', 'DeleteMultiple', 'ReadPropertyNames', 'WritePropertyNames', 'DeletePropertyNames'].includes(method) &&
        ((a[1] ?? 0) >>> 0) > PROPERTY_LIMITS.properties) return { eax: 0x8003_0057 };
      switch (method) {
        case 'QueryInterface': {
          const output = a[2] ?? 0;
          if (!output) return { eax: 0x8000_4003 };
          this.writeU32(output, 0);
          if (!a[1]) return { eax: 0x8000_4003 };
          const iid = formatGuid(this.readBytes(a[1], 16));
          if (iid !== IID_IUNKNOWN && iid !== IID_IPROPERTYSTORAGE) return { eax: 0x8000_4002 };
          wrapper.refs++;
          this.writeU32(output, object);
          return { eax: 0 };
        }
        case 'AddRef':
          return { eax: ++wrapper.refs };
        case 'Release':
          wrapper.refs = Math.max(0, wrapper.refs - 1);
          if (!wrapper.refs) this.propertyStorages.delete(object);
          return { eax: wrapper.refs };
        case 'ReadMultiple': {
          const count = a[1] ?? 0;
          if (count && (!a[2] || !a[3])) return { eax: 0x8000_4003 };
          let found = 0;
          for (let index = 0; index < count; index++) {
            const dest = a[3]! + index * 16;
            this.zero(dest, 16);
            const key = resolvePropertyKey(wrapper.propertySet, this.propertyKey(a[2]! + index * 8));
            const value = key ? wrapper.propertySet.values.get(key) : undefined;
            if (!value) continue;
            found++;
            this.writeU32(dest, value.type);
            if (PROPERTY_POINTER_TYPES.includes(value.type)) {
              const prefix = value.type === 8 ? 4 : 0;
              const buffer = this.alloc(value.data.length + prefix, true);
              if (prefix) this.writeU32(buffer, Math.max(0, value.data.length - 2));
              this.memory.write_memory(value.data, buffer + prefix);
              this.writeU32(dest + 8, buffer + prefix);
            } else this.memory.write_memory(value.data, dest + 8);
          }
          return { eax: found || count === 0 ? 0 : 1 };
        }
        case 'WriteMultiple': {
          const count = a[1] ?? 0;
          if (count && (!a[2] || !a[3])) return { eax: 0x8000_4003 };
          const candidate: OlePropertySetState = { ...wrapper.propertySet, values: new Map(wrapper.propertySet.values), names: new Map(wrapper.propertySet.names) };
          let pendingBytes = 0;
          for (let index = 0; index < count; index++) {
            const value = a[3]! + index * 16;
            const type = this.readU32(value) & 0xffff;
            let data: Uint8Array;
            if (PROPERTY_POINTER_TYPES.includes(type)) {
              const ptr = this.readU32(value + 8);
              const width = type === 30 ? 1 : 2;
              let length = type === 72 ? 16 : 0;
              if (type === 8 && ptr) length = this.readU32(ptr - 4) + 2;
              else if (type !== 72 && ptr) {
                do {
                  length += width;
                  if (length > 1024 * 1024) return { eax: 0x8003_0057 };
                } while (this.readBytes(ptr + length - width, width).some((byte) => byte !== 0));
              }
              if (length > 1024 * 1024) return { eax: 0x8003_0057 };
              data = ptr ? this.readBytes(ptr, length).slice() : new Uint8Array(width);
            } else if (PROPERTY_SCALAR_TYPES.includes(type)) {
              data = this.readBytes(value + 8, 8).slice();
            } else return { eax: 0x8003_0057 };
            pendingBytes += data.length;
            if (pendingBytes > PROPERTY_LIMITS.streamBytes) return { eax: 0x8003_0070 };
            const key = resolvePropertyKey(candidate, this.propertyKey(a[2]! + index * 8), true, a[4] || 2);
            if (!key || key === 'id:1') return { eax: 0x8003_0057 }; // CodePage is read-only through IPropertyStorage
            candidate.values.set(key, { type, data: [...data] });
          }
          this.validateOlePropertyUpdate(wrapper.propertySet, candidate); // no mutation on unsupported VARTYPE/encoding/size
          if (!this.olePropertiesEqual(wrapper.propertySet, candidate)) this.markOleMutation(wrapper.propertySet.storage!);
          wrapper.propertySet.values = candidate.values; wrapper.propertySet.names = candidate.names;
          return { eax: 0 };
        }
        case 'ReadPropertyNames': {
          const count = a[1] ?? 0;
          const names = a[3] ?? 0;
          if (count && (!a[2] || !names)) return { eax: 0x8000_4003 };
          if (names) this.zero(names, count * 4);
          let missing = false;
          for (let i = 0; i < count; i++) {
            const name = wrapper.propertySet.names?.get(this.readU32(a[2]! + i * 4));
            if (name === undefined) { missing = true; continue; }
            const pointer = this.alloc((name.length + 1) * 2, true), data = new Uint8Array((name.length + 1) * 2);
            const view = new DataView(data.buffer);
            for (let j = 0; j < name.length; j++) view.setUint16(j * 2, name.charCodeAt(j), true);
            this.memory.write_memory(data, pointer); this.writeU32(names + i * 4, pointer);
          }
          return { eax: missing ? 1 : 0 };
        }
        case 'Enum':
          if (a[1]) this.writeU32(a[1], 0);
          return { eax: 0x8000_4001 };
        case 'Stat':
          if (!a[1]) return { eax: 0x8000_4003 };
          this.zero(a[1], 64);
          this.memory.write_memory(wrapper.propertySet.fmtid, a[1]);
          if (wrapper.propertySet.clsid) this.memory.write_memory(wrapper.propertySet.clsid, a[1] + 16);
          const cp = wrapper.propertySet.values.get('id:1');
          if (cp && (cp.data[0]! | cp.data[1]! << 8) !== 1200) this.writeU32(a[1] + 32, 2); // PROPSETFLAG_ANSI
          this.writeU32(a[1] + 60, wrapper.propertySet.systemIdentifier ?? 0x00020006);
          return { eax: 0 };
        case 'DeleteMultiple': {
          if (a[1] && !a[2]) return { eax: 0x8000_4003 };
          const pending: string[] = [];
          for (let index = 0; index < (a[1] ?? 0); index++) {
            const key = resolvePropertyKey(wrapper.propertySet, this.propertyKey(a[2]! + index * 8));
            if (key === 'id:1') return { eax: 0x8003_0057 };
            if (key) pending.push(key);
          }
          let changed = false;
          for (const key of pending) changed = wrapper.propertySet.values.delete(key) || changed;
          if (changed) this.markOleMutation(wrapper.propertySet.storage!);
          return { eax: 0 };
        }
        case 'WritePropertyNames':
        case 'DeletePropertyNames': {
          const count = a[1] ?? 0;
          if (count && (!a[2] || (method === 'WritePropertyNames' && !a[3]))) return { eax: 0x8000_4003 };
          const candidate: OlePropertySetState = { ...wrapper.propertySet, names: new Map(wrapper.propertySet.names) };
          for (let i = 0; i < count; i++) {
            const id = this.readU32(a[2]! + i * 4);
            if (method === 'DeletePropertyNames') candidate.names!.delete(id);
            else candidate.names!.set(id, this.readOleWideString(this.readU32(a[3]! + i * 4)));
          }
          this.validateOlePropertyUpdate(wrapper.propertySet, candidate);
          if (!this.olePropertiesEqual(wrapper.propertySet, candidate)) this.markOleMutation(wrapper.propertySet.storage!);
          wrapper.propertySet.names = candidate.names;
          return { eax: 0 };
        }
        case 'Commit':
          return wrapper.propertySet.storage ? this.commitStorage(wrapper.propertySet.storage, wrapper, a[1] ?? 0) : { eax: 0x8003_0001 };
        case 'SetClass': {
          if (!a[1]) return { eax: 0x8000_4003 };
          const clsid = this.readBytes(a[1], 16).slice(), storage = wrapper.propertySet.storage;
          if (!storage) return { eax: 0x8003_0001 };
          const name = propertySetStreamName(wrapper.propertySet.fmtid);
          let changed = false;
          for (const set of storage.propertySets.values()) if (propertySetStreamName(set.fmtid) === name) {
            changed = !this.oleBytesEqual(set.clsid ?? new Uint8Array(16), clsid) || changed; set.clsid = clsid;
          }
          if (changed) this.markOleMutation(storage);
          return { eax: 0 };
        }
        case 'Revert':
        case 'SetTimes':
          return { eax: 0x8003_0001 };
        default:
          return { eax: 0x8003_0001 };
      }
    }

    private validateOlePropertySets(storage: OleStorageState, replacement: Map<string, OlePropertySetState>): void {
      let total = 0, count = 0;
      const pending = [this.oleStorageRoot(storage)];
      while (pending.length) {
        const item = pending.pop()!;
        for (const set of (item === storage ? replacement : item.propertySets).values()) {
          count++;
          for (const value of set.values.values()) total += value.data.length;
          for (const name of set.names?.values() ?? []) total += name.length * 2;
          if (count > PROPERTY_LIMITS.sets || total > PROPERTY_LIMITS.totalBytes) throw new PropertyStorageError('document property budget');
        }
        pending.push(...item.storages.values());
      }
      encodePropertySets(replacement.values());
    }

    private validateOlePropertyUpdate(current: OlePropertySetState, candidate: OlePropertySetState): void {
      if (!current.storage) throw new PropertyStorageError('detached property storage', true);
      const sets = new Map(current.storage.propertySets); sets.set(formatGuid(current.fmtid), candidate);
      this.validateOlePropertySets(current.storage, sets);
    }

    private hasOlePropertyStream(storage: OleStorageState, name: string): boolean {
      for (const set of storage.propertySets.values()) if (compareCompoundNames(propertySetStreamName(set.fmtid), name) === 0) return true;
      return false;
    }

    private loadOlePropertyStream(storage: OleStorageState, fmtid: Uint8Array): number {
      if (storage.propertySets.has(formatGuid(fmtid))) return 0;
      const expectedName = propertySetStreamName(fmtid), name = this.oleElementName(storage, expectedName);
      if (!name) return 0x8003_0002;
      if (storage.storages.has(name)) return 0x8003_0001; // non-simple MS-OLEPS is not implemented
      const data = storage.streams.get(name)!;
      try {
        const sets = decodePropertySetStream(data);
        if (sets.some(set => compareCompoundNames(propertySetStreamName(set.fmtid), expectedName) !== 0)) return 0x8003_00fb;
        if (storage.propertySets.size + sets.length > PROPERTY_LIMITS.sets) return 0x8003_0070;
        const candidate = new Map(storage.propertySets);
        for (const set of sets) candidate.set(formatGuid(set.fmtid), { ...set, storage });
        this.validateOlePropertySets(storage, candidate);
        storage.propertySets = candidate;
        return storage.propertySets.has(formatGuid(fmtid)) ? 0 : 0x8003_0002;
      } catch (error) {
        if (error instanceof PropertyStorageError) return error.unsupported ? 0x8003_0001 : 0x8003_00fb;
        throw error;
      }
    }

    private propertyKey(spec: number): string {
      return this.readU32(spec) === 1
        ? `id:${this.readU32(spec + 4)}`
        : `name:${this.readOleWideString(this.readU32(spec + 4))}`;
    }

    /** Provider replacement discards canonical document caches, not existing read snapshots. */
    invalidateStorageDocuments(): void { this.storedDocuments.clear(); }
    protected hasDirtyStorageDocuments(): boolean {
      return [...this.storedDocuments.values()].some(root => root.mutationEpoch !== root.committedEpoch);
    }
    protected pendingStorageWriteReceipts(): GuestFileWriteReceipt[] {
      return [...this.storedDocuments.values()].flatMap(root => root.pendingCommit ? [root.pendingCommit.receipt] : []);
    }
    private oleAccess(mode: number): OleAccess {
      return { mode, readable: (mode & 3) !== 1, writable: (mode & 3) !== 0 };
    }
    private oleModeError(mode: number, parent?: OleAccess, create = false): number {
      // Direct, simple storage only. Share flags are accepted, not an OS-wide sharing-lock promise.
      if (mode & ~0x1073 || (mode & 3) === 3 || ![0, 0x10, 0x20, 0x30, 0x40].includes(mode & 0x70)) return 0x8003_0001;
      const access = this.oleAccess(mode);
      if ((create && !access.writable) || (parent && ((access.writable && !parent.writable) || (access.readable && !parent.readable)))) return 0x8003_0005;
      return 0;
    }
    private markOleMutation(storage: OleStorageState): void {
      const root = this.oleStorageRoot(storage);
      if (root.mutationEpoch >= Number.MAX_SAFE_INTEGER) throw new Error('OLE mutation epoch exhausted');
      root.mutationEpoch++;
    }
    private oleBytesEqual(left: ArrayLike<number>, right: ArrayLike<number>): boolean {
      if (left.length !== right.length) return false;
      for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
      return true;
    }
    private olePropertiesEqual(left: OlePropertySetState, right: OlePropertySetState): boolean {
      if (left.values.size !== right.values.size || (left.names?.size ?? 0) !== (right.names?.size ?? 0)) return false;
      for (const [key, value] of left.values) {
        const other = right.values.get(key);
        if (!other || value.type !== other.type || !this.oleBytesEqual(value.data, other.data)) return false;
      }
      for (const [key, name] of left.names ?? []) if (right.names?.get(key) !== name) return false;
      return true;
    }
    private newOleStorage(path: string, name: string, parent?: OleStorageState): OleStorageState {
      return { mutationEpoch: 0, committedEpoch: 0, path, name, parent, storages: new Map(), streams: new Map(), streamCapacities: new Map(),
        streamStateBits: new Map(), propertySets: new Map(), clsid: new Uint8Array(16), stateBits: 0, created: 0n, modified: 0n };
    }

    private oleElementName(storage: OleStorageState, requested: string): string | undefined {
      for (const name of storage.streams.keys()) if (compareCompoundNames(name, requested) === 0) return name;
      for (const name of storage.storages.keys()) if (compareCompoundNames(name, requested) === 0) return name;
      return undefined;
    }

    private oleStorageRoot(storage: OleStorageState): OleStorageState {
      while (storage.parent) storage = storage.parent;
      return storage;
    }

    private oleStorageUsage(storage: OleStorageState): { entries: number; bytes: number } {
      const pending = [this.oleStorageRoot(storage)];
      let entries = 0, bytes = 0;
      while (pending.length) {
        const item = pending.pop()!;
        entries += 1 + item.streams.size;
        for (const [name, data] of item.streams) bytes += (item.streamCapacities.get(name) ?? data).length;
        pending.push(...item.storages.values());
      }
      return { entries, bytes };
    }

    private growOleStream(stream: OleStreamState, old: Uint8Array, size: number): Uint8Array | undefined {
      const capacity = stream.storage.streamCapacities.get(stream.name) ?? old;
      if (size <= capacity.length) return capacity;
      const budget = CFB_LIMITS.totalStreamBytes - this.oleStorageUsage(stream.storage).bytes + capacity.length;
      if (size > budget) return undefined;
      const grown = new Uint8Array(Math.min(budget, MAX_OLE_STREAM_BYTES, Math.max(size, 4096, capacity.length * 2)));
      grown.set(old);
      return grown;
    }

    private commitStorage(storage: OleStorageState, access: OleAccess, flags: number): Win32Result {
      if (flags !== 0) return { eax: 0x8003_0001 }; // STGC_DEFAULT only; no transactional/overwrite promises
      const root = this.oleStorageRoot(storage);
      if (this.storedDocuments.get(root.path) !== root) return { eax: 0x8003_0102 }; // STG_E_REVERTED
      if (root.mutationEpoch === root.committedEpoch) return { eax: 0 };
      if (!access.writable) return { eax: 0x8003_0005 };
      if (root.pendingCommit && !root.pendingCommit.outcome)
        return this.fileWriteResult(root.pendingCommit.receipt, 'com', root.pendingCommit.complete);
      const generation = root.mutationEpoch;
      const pending: Array<[OleStorageState, Map<string, Uint8Array>]> = [];
      const map = (item: OleStorageState): CompoundStorage => {
        // Property maps become real MS-OLEPS streams, never private JSON. Any
        // unsupported type/encoding fails before file mutation/notification.
        const streams = new Map(item.streams);
        for (const [name, data] of encodePropertySets(item.propertySets.values())) {
          const existing = this.oleElementName(item, name);
          if (existing && item.storages.has(existing)) throw new PropertyStorageError('non-simple property storage unsupported', true);
          if (existing) streams.delete(existing);
          streams.set(existing ?? name, data);
        }
        pending.push([item, streams]);
        return { kind: 'storage', name: item.name, clsid: item.clsid, stateBits: item.stateBits,
          created: item.created, modified: item.modified, children: [
            ...[...streams].map(([name, data]) => ({ kind: 'stream' as const, name, data, stateBits: item.streamStateBits.get(name) ?? 0 })), 
            ...[...item.storages.values()].map(map),
          ] };
      };
      let encoded: Uint8Array;
      try { encoded = encodeCompoundStorage(map(root)); }
      catch (error) {
        if (error instanceof PropertyStorageError) return { eax: error.unsupported ? 0x8003_0001 : 0x8003_0057 };
        if (error instanceof CompoundStorageError) return { eax: 0x8003_0070 };
        throw error;
      }
      const receipt = this.notifyFileWrite(root.path, encoded, generation);
      const complete = () => {
        if (this.storedDocuments.get(root.path) !== root) return false;
        // A later mutation is not rolled back or marked committed by an older snapshot.
        if (root.mutationEpoch === generation) {
          for (const [item, streams] of pending) {
            item.streams = streams;
            for (const [name, data] of streams) if (this.hasOlePropertyStream(item, name)) item.streamCapacities.set(name, data);
          }
          this.storeFile(root.path, encoded); // a real guest write; preserve guest timestamp precedence
        }
        root.committedEpoch = Math.max(root.committedEpoch, generation);
        if (!receipt || root.pendingCommit?.receipt === receipt) root.pendingCommit = undefined;
        return true;
      };
      if (receipt) {
        const slot: NonNullable<OleStorageState['pendingCommit']> = { generation, receipt, complete };
        root.pendingCommit = slot;
        void receipt.settled.then(outcome => { slot.outcome = outcome; });
      }
      return this.fileWriteResult(receipt, 'com', complete);
    }

    private decodeStorage(path: string, bytes: Uint8Array): OleStorageState | undefined {
      if (bytes.length > CFB_LIMITS.fileBytes) return undefined;
      if (isCompoundStorage(bytes)) {
        try {
          const map = (entry: CompoundStorage, parent?: OleStorageState): OleStorageState => {
            const storage = this.newOleStorage(path, entry.name, parent);
            storage.clsid = entry.clsid ?? new Uint8Array(16);
            storage.stateBits = entry.stateBits ?? 0;
            storage.created = entry.created ?? 0n; storage.modified = entry.modified ?? 0n;
            for (const child of entry.children) {
              if (child.kind === 'storage') storage.storages.set(child.name, map(child, storage));
              else {
                storage.streams.set(child.name, child.data);
                storage.streamCapacities.set(child.name, child.data);
                storage.streamStateBits.set(child.name, child.stateBits ?? 0);
              }
            }
            return storage;
          };
          return map(decodeCompoundStorage(bytes));
        } catch (error) {
          if (error instanceof CompoundStorageError) return undefined;
          throw error;
        }
      }
      return this.decodeLegacyStorage(path, bytes);
    }

    /** Read-only compatibility with the former private container; never a Windows SAV claim. */
    private decodeLegacyStorage(path: string, bytes: Uint8Array): OleStorageState | undefined {
      if (bytes.length < STORAGE_MAGIC.length + 4 || !STORAGE_MAGIC.every((byte, index) => bytes[index] === byte))
        return undefined;
      try {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let offset = STORAGE_MAGIC.length;
        const count = view.getUint32(offset, true);
        if (count >= CFB_LIMITS.entries) return undefined;
        offset += 4;
        let total = 0;
        const names: string[] = [];
        const streams = new Map<string, Uint8Array>();
        for (let index = 0; index < count; index++) {
          const nameLength = view.getUint32(offset, true);
          const dataLength = view.getUint32(offset + 4, true);
          offset += 8;
          total += dataLength;
          if (nameLength > 124 || dataLength > CFB_LIMITS.streamBytes || total > CFB_LIMITS.totalStreamBytes ||
            offset + nameLength + dataLength > bytes.length) return undefined;
          const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(offset, offset + nameLength));
          if (!validCompoundName(name) || names.some(existing => compareCompoundNames(existing, name) === 0)) return undefined;
          names.push(name);
          offset += nameLength;
          streams.set(name, bytes.slice(offset, offset + dataLength));
          offset += dataLength;
        }
        const propertySets = new Map<string, OlePropertySetState>();
        if (offset < bytes.length) {
          const length = view.getUint32(offset, true);
          if (length > 8 * 1024 * 1024 || offset + 4 + length !== bytes.length) return undefined;
          const metadata = JSON.parse(new TextDecoder().decode(bytes.subarray(offset + 4)));
          if (!Array.isArray(metadata) || metadata.length > CFB_LIMITS.entries) return undefined;
          let properties = 0;
          for (const [key, fmtid, values] of metadata) {
            if (typeof key !== 'string' || propertySets.has(key) || !Array.isArray(fmtid) || fmtid.length !== 16 ||
              fmtid.some((byte: number) => !Number.isInteger(byte) || byte < 0 || byte > 255) || !Array.isArray(values))
              return undefined;
            properties += values.length;
            if (properties > CFB_LIMITS.entries) return undefined;
            for (const [name, value] of values) {
              if (
                typeof name !== 'string' ||
                !value ||
                !Number.isInteger(value.type) ||
                !Array.isArray(value.data) ||
                value.data.length > 1024 * 1024 ||
                value.data.some((byte: number) => !Number.isInteger(byte) || byte < 0 || byte > 255)
              )
                return undefined;
              if (PROPERTY_SCALAR_TYPES.includes(value.type)) {
                if (value.data.length !== 8) return undefined;
              } else if (PROPERTY_POINTER_TYPES.includes(value.type)) {
                if (value.type === 72 ? value.data.length !== 16 : value.data.length < (value.type === 30 ? 1 : 2))
                  return undefined;
                if ((value.type === 8 || value.type === 31) && value.data.length % 2 !== 0) return undefined;
              } else return undefined;
            }
            if (new Map(values).size !== values.length || key !== formatGuid(Uint8Array.from(fmtid))) return undefined;
            propertySets.set(key, { fmtid: Uint8Array.from(fmtid), values: new Map(values) });
          }
        }
        const storage = { ...this.newOleStorage(path, 'Root Entry'), streams, streamCapacities: new Map(streams), propertySets };
        for (const set of propertySets.values()) set.storage = storage;
        return storage;
      } catch {
        return undefined;
      }
    }

    private readOleWideString(pointer: number, limit = 1023): string {
      let value = '';
      for (let index = 0; index < limit; index++) {
        const code = this.readU16(pointer + index * 2);
        if (!code) break;
        value += String.fromCharCode(code);
      }
      return value;
    }

    /**
     * OleSaveToStream is not a simple success stub: RA2 passes guest C++ IPersistStream objects. Chain GetClassID, IStream::Write, and IPersistStream::Save through import-stub return addresses so guest objects execute original vtables while host IStream methods enter storage implementations through dynamic Win32 stubs.
     */
    private redirectOleSaveToStream(call: Win32Call, persistStream: number, stream: number): void {
      const originalReturn = this.readU32(call.stack);
      // A callback slot rather than bump-allocated code and permanent heap: a campaign save runs this hundreds of
      // times, and the slot's tail releases the bridge under CLI so a pending PIT cannot preempt the return path.
      const frame = this.reserveGuestCallback();
      const clsid = frame.trampoline + GUEST_CALLBACK_STRIDE - 32;
      const written = clsid + 16;
      this.zero(clsid, 20);
      const code: number[] = [];
      const emit32 = (value: number) =>
        code.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24);
      const push = (value: number) => {
        code.push(0x68);
        emit32(value);
      };
      const failurePatches: number[] = [];
      const jumpIfFailed = () => {
        code.push(0x85, 0xc0); // test eax,eax
        code.push(0x0f, 0x88, 0, 0, 0, 0); // js finish
        failurePatches.push(code.length - 4);
      };

      // persistStream->GetClassID(&clsid)
      push(clsid);
      push(persistStream);
      code.push(0xb9);
      emit32(persistStream);
      code.push(0x8b, 0x11, 0xff, 0x52, 0x0c);
      jumpIfFailed();

      // WriteClassStm's payload is exactly a 16-byte CLSID.
      push(written);
      push(16);
      push(clsid);
      push(stream);
      code.push(0xb9);
      emit32(stream);
      code.push(0x8b, 0x11, 0xff, 0x52, 0x10); // IStream::Write
      jumpIfFailed();

      // persistStream->Save(stream, TRUE)
      push(1);
      push(stream);
      push(persistStream);
      code.push(0xb9);
      emit32(persistStream);
      code.push(0x8b, 0x11, 0xff, 0x52, 0x18);

      const finish = code.length;
      this.appendGuestCallbackReturn(code, frame, originalReturn);
      for (const patch of failurePatches) {
        const relative = finish - (patch + 4);
        code[patch] = relative & 0xff;
        code[patch + 1] = (relative >>> 8) & 0xff;
        code[patch + 2] = (relative >>> 16) & 0xff;
        code[patch + 3] = relative >>> 24;
      }
      this.memory.write_memory(code, frame.trampoline);
      this.writeU32(call.stack, frame.trampoline);
    }
    private redirectOleLoadFromStream(call: Win32Call, stream: number, iid: number, output: number): void {
      const frame = this.reserveGuestCallback();
      const scratch = frame.trampoline + GUEST_CALLBACK_STRIDE - 64;
      const count = scratch + 16;
      const persist = scratch + 20;
      const persistIid = scratch + 24;
      this.zero(scratch, 64);
      this.memory.write_memory(guidBytes('{00000109-0000-0000-c000-000000000046}'), persistIid);
      const create = (this.oleCreateInstanceStub ||= this.registerDynamicWin32Import(
        'OLE32.DLL',
        'CoCreateInstance',
        20,
      ));
      const code: number[] = [];
      const labels = new Map<string, number>();
      const patches: Array<[number, string]> = [];
      const emit32 = (value: number) =>
        code.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24);
      const push = (value: number) => {
        code.push(0x68);
        emit32(value);
      };
      const jump = (condition: number, label: string) => {
        code.push(0x0f, condition);
        patches.push([code.length, label]);
        emit32(0);
      };
      const failed = (label: string) => {
        code.push(0x85, 0xc0);
        jump(0x88, label);
      };
      const loadPointer = (address: number) => {
        code.push(0x8b, 0x0d);
        emit32(address);
      };
      const invoke = (offset: number) => {
        code.push(0x8b, 0x11, 0xff, 0x52, offset);
      };
      const release = (address: number) => {
        loadPointer(address);
        code.push(0x51);
        invoke(8);
      };

      push(count);
      push(16);
      push(scratch);
      push(stream);
      code.push(0xb9);
      emit32(stream);
      invoke(12); // IStream::Read
      failed('finish');
      code.push(0x83, 0x3d);
      emit32(count);
      code.push(16);
      jump(0x85, 'shortRead');
      // CLSID_NULL represents a null object, not an unregistered class.
      code.push(0xa1);
      emit32(scratch);
      for (const offset of [4, 8, 12]) {
        code.push(0x0b, 0x05);
        emit32(scratch + offset);
      }
      code.push(0x85, 0xc0);
      jump(0x84, 'finish');
      push(output);
      push(iid);
      push(1);
      push(0);
      push(scratch);
      code.push(0xb8);
      emit32(create);
      code.push(0xff, 0xd0);
      failed('finish');
      push(persist);
      push(persistIid);
      loadPointer(output);
      code.push(0x51);
      invoke(0);
      failed('releaseObject');
      push(stream);
      loadPointer(persist);
      code.push(0x51);
      invoke(20); // IPersistStream::Load
      code.push(0x50);
      release(persist);
      code.push(0x58);
      failed('releaseObject');
      code.push(0x85, 0xc0);
      jump(0x89, 'finish');
      labels.set('releaseObject', code.length);
      code.push(0x50);
      release(output);
      code.push(0x58);
      code.push(0xc7, 0x05);
      emit32(output);
      emit32(0);
      code.push(0x85, 0xc0);
      jump(0x88, 'finish');
      labels.set('shortRead', code.length);
      code.push(0xb8);
      emit32(0x8003_001e); // STG_E_READFAULT
      labels.set('finish', code.length);
      this.appendGuestCallbackReturn(code, frame, this.readU32(call.stack));
      for (const [patch, label] of patches) {
        const relative = labels.get(label)! - (patch + 4);
        for (let byte = 0; byte < 4; byte++) code[patch + byte] = (relative >>> (byte * 8)) & 0xff;
      }
      this.memory.write_memory(code, frame.trampoline);
      this.writeU32(call.stack, frame.trampoline);
    }

    protected redirectGuestCoCreate(
      call: Win32Call,
      getClassObject: number,
      rclsid: number,
      outer: number,
      riid: number,
      ppv: number,
    ): void {
      // Reuse a callback slot for both code and scratch data instead of leaking stub and heap space per call.
      const frame = this.reserveGuestCallback();
      const factory = frame.trampoline + GUEST_CALLBACK_STRIDE - 32;
      const iidClassFactory = factory + 4;
      this.writeU32(factory, 0);
      // IID_IClassFactory = {00000001-0000-0000-C000-000000000046} in memory byte order.
      this.memory.write_memory([1, 0, 0, 0, 0, 0, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0x46], iidClassFactory);
      const originalReturn = this.readU32(call.stack);
      const code: number[] = [];
      const emit32 = (value: number) =>
        code.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24);
      const push = (value: number) => {
        code.push(0x68);
        emit32(value);
      };
      push(factory);
      push(iidClassFactory);
      push(rclsid);
      code.push(0xb8);
      emit32(getClassObject);
      code.push(0xff, 0xd0); // DllGetClassObject(rclsid, IID_IClassFactory, &factory)
      code.push(0x85, 0xc0, 0x0f, 0x88, 0, 0, 0, 0); // test eax,eax; js finish
      const failedPatch = code.length - 4;
      code.push(0x8b, 0x0d);
      emit32(factory); // mov ecx,[factory]
      code.push(0x85, 0xc9, 0x0f, 0x84, 0, 0, 0, 0); // jz finish
      const emptyPatch = code.length - 4;
      push(ppv);
      push(riid);
      push(outer);
      code.push(0x51, 0x8b, 0x11, 0xff, 0x52, 0x0c); // factory->CreateInstance
      code.push(0x50); // Save HRESULT.
      code.push(0x8b, 0x0d);
      emit32(factory);
      code.push(0x51, 0x8b, 0x11, 0xff, 0x52, 0x08); // factory->Release
      code.push(0x58); // Restore CreateInstance HRESULT.
      const finish = code.length;
      this.appendGuestCallbackReturn(code, frame, originalReturn);
      for (const patch of [failedPatch, emptyPatch]) {
        const relative = finish - (patch + 4);
        code[patch] = relative & 0xff;
        code[patch + 1] = (relative >>> 8) & 0xff;
        code[patch + 2] = (relative >>> 16) & 0xff;
        code[patch + 3] = relative >>> 24;
      }
      this.memory.write_memory(code, frame.trampoline);
      this.writeU32(call.stack, frame.trampoline);
    }

    /**
     * After import-stub ret 20, this bridge directly calls the guest IClassFactory vtable. stdcall already removed CoCreateInstance arguments, so jump to the original return address while preserving CreateInstance HRESULT.
     */
    protected redirectRegisteredCoCreate(
      call: Win32Call,
      factory: number,
      outer: number,
      riid: number,
      ppv: number,
    ): void {
      const originalReturn = this.readU32(call.stack);
      const frame = this.reserveGuestCallback();
      const code: number[] = [];
      const emit32 = (value: number) =>
        code.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, value >>> 24);
      const push = (value: number) => {
        code.push(0x68);
        emit32(value);
      };
      push(ppv);
      push(riid);
      push(outer);
      push(factory);
      code.push(0xb9);
      emit32(factory); // mov ecx,factory
      code.push(0x8b, 0x11); // mov edx,[ecx]
      code.push(0xff, 0x52, 0x0c); // call [edx+12] (IClassFactory::CreateInstance)
      this.appendGuestCallbackReturn(code, frame, originalReturn);
      this.memory.write_memory(code, frame.trampoline);
      this.writeU32(call.stack, frame.trampoline);
    }
  };
}
