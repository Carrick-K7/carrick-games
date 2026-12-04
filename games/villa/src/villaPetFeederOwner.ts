/** Only this game's persistent feeding ledger is protected: pet locomotion, hand feeding,
 * rendering and the rest of the house remain independent in every page. Never steal a lease. */
export const VILLA_FEEDER_WRITER_LOCK = 'carrick:villa:pet-feeders:writer';
export type VillaFeederCareRole = 'inactive' | 'observer' | 'owner' | 'local';
export interface VillaFeederOwnerHost {
  hold(signal: AbortSignal, granted: () => Promise<void> | void): Promise<void>;
  observe(refresh: () => void): () => void;
}
type Store = Pick<Storage, 'getItem' | 'setItem'>;
interface Lease { abort: AbortController; release: () => void; unwatch?: () => void }
/** undefined: injected/local simulation (no browser-shared store). null: a real shared store
 * without a usable lock: read its initial inventory, then keep this page's changes private. */
export function browserVillaFeederHost(store: Store | null, key: string): VillaFeederOwnerHost | null | undefined {
  if (!store || typeof window === 'undefined') return undefined;
  try {
    if (store !== window.localStorage) return undefined;
    const locks = window.isSecureContext && window.navigator.locks;
    if (!locks || typeof locks.request !== 'function' || typeof AbortController !== 'function') return null;
    return {
      async hold(signal, granted) {
        await locks.request(VILLA_FEEDER_WRITER_LOCK, { mode: 'exclusive', signal }, lock => {
          if (!lock) throw Error('No feeder writer lease');
          return granted(); // Unlike an abort of a queued request, only settlement ends a held lease.
        });
      },
      observe(refresh) {
        const changed = (e: StorageEvent) => { if (e.storageArea === store && (e.key === key || e.key === null)) refresh(); };
        window.addEventListener('storage', changed);
        return () => window.removeEventListener('storage', changed);
      },
    };
  } catch { return null; } // Policy-denied getter / opaque origin.
}

/** One abortable queued OR held request per foreground lifetime; no election timer, RAF,
 * localStorage spinlock or async per-bite transaction. Identity-fence both delayed callbacks. */
export class VillaFeederOwner {
  role: VillaFeederCareRole;
  private foreground: boolean;
  private closed = false;
  private lease?: Lease;
  constructor(private host: VillaFeederOwnerHost | undefined, private boundary: () => void,
    private refresh: () => void, private detachStore: () => void) {
    this.foreground = !host; this.role = host ? 'inactive' : 'local';
  }
  get writable() { return this.role === 'owner' || this.role === 'local'; }
  private change(role: VillaFeederCareRole) {
    if (this.role === role) return;
    this.role = role; this.boundary(); // Synchronously revoke/anchor before waking the next owner.
  }
  private release() {
    const old = this.lease; this.lease = undefined;
    if (!old) return;
    old.abort.abort(); old.release();
    try { old.unwatch?.(); } catch { /* A departing document may already have disposed its event target. */ }
  }
  /** Native storage/lock permission failed. Never share unguarded writes with another owner. */
  privateOnly() {
    this.host = undefined; this.detachStore();
    this.change(this.foreground && !this.closed ? 'local' : 'inactive'); this.release();
  }
  setForeground(on: boolean): void {
    if (this.closed || on === this.foreground) return;
    this.foreground = on;
    if (!on) { this.change('inactive'); this.release(); return; }
    const host = this.host;
    if (!host) { this.change('local'); return; }
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const lease: Lease = this.lease = { abort: new AbortController(), release };
    const unexpectedEnd = () => { if (this.lease === lease) this.privateOnly(); };
    this.change('observer');
    if (this.lease !== lease) return; // The foreground read itself can lose storage permission.
    try {
      const unwatch = host.observe(() => { if (this.lease === lease) this.refresh(); });
      if (this.lease !== lease) { unwatch(); return; }
      lease.unwatch = unwatch;
      void host.hold(lease.abort.signal, () => {
        if (this.lease !== lease) return;
        this.change('owner'); return held;
      }).then(unexpectedEnd, unexpectedEnd);
    } catch { unexpectedEnd(); }
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true; this.foreground = false; this.change('inactive'); this.release(); this.host = undefined;
  }
}
