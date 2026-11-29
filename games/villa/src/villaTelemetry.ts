/** Dirty-checked dataset publisher with primitive-tuple JSON memoization.
 * Eliminates 60Hz `Element.setAttribute` mutations and repeated `JSON.stringify`
 * allocations while keeping every `data-villa-*` attribute byte-for-byte identical. */
export class VillaTelemetryPublisher {
  private readonly attrs = new Map<string, string>();
  private readonly jsonCache = new Map<string, { sig: string; json: string }>();
  private writes = 0;

  /** Total actual DOM dataset writes performed since construction or `clear()`. */
  get writeCount(): number {
    return this.writes;
  }

  set(dataset: DOMStringMap, key: string, value: string): void {
    if (this.attrs.get(key) === value && dataset[key] === value) return;
    this.attrs.set(key, value);
    dataset[key] = value;
    this.writes++;
  }

  setJson(dataset: DOMStringMap, key: string, sig: string, build: () => unknown): void {
    const cached = this.jsonCache.get(key);
    let json: string;
    if (cached && cached.sig === sig) {
      json = cached.json;
    } else {
      json = JSON.stringify(build());
      this.jsonCache.set(key, { sig, json });
    }
    this.set(dataset, key, json);
  }

  resetCache(): void {
    this.attrs.clear();
    this.jsonCache.clear();
  }

  clear(dataset: DOMStringMap): void {
    this.resetCache();
    this.writes = 0;
    for (const key of Object.keys(dataset)) {
      if (key.startsWith('villa')) delete dataset[key];
    }
  }
}
