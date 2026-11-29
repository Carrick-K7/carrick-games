import { createReadStream } from 'node:fs';
import { inflateSync } from 'node:zlib';

class Reader {
  constructor(buffer) { this.buffer = buffer; this.offset = 0; }
  get done() { return this.offset >= this.buffer.length; }
  varint() {
    let value = 0n, shift = 0n;
    for (let i = 0; i < 10; i++) {
      if (this.offset >= this.buffer.length) throw new Error('Truncated protobuf varint');
      const byte = this.buffer[this.offset++];
      value |= BigInt(byte & 0x7f) << shift;
      if (!(byte & 0x80)) return Number(value);
      shift += 7n;
    }
    throw new Error('Overflowing protobuf varint');
  }
  bytes() {
    const length = this.varint();
    if (length < 0 || this.offset + length > this.buffer.length) throw new Error('Truncated protobuf field');
    const value = this.buffer.subarray(this.offset, this.offset + length); this.offset += length; return value;
  }
  skip(wire) {
    if (wire === 0) { this.varint(); return; }
    if (wire === 1) { this.offset += 8; return; }
    if (wire === 2) { this.bytes(); return; }
    if (wire === 5) { this.offset += 4; return; }
    throw new Error(`Unsupported protobuf wire type ${wire}`);
  }
  fields(callback) {
    while (!this.done) {
      const key = this.varint(), field = Math.floor(key / 8), wire = key & 7;
      callback(field, wire, this);
    }
  }
}
function signed(value) { return Number((BigInt(value) >> 1n) ^ -(BigInt(value) & 1n)); }
function packed(reader, zigzag = false) {
  const data = reader.bytes(), sub = new Reader(data), values = [];
  while (!sub.done) { const value = sub.varint(); values.push(zigzag ? signed(value) : value); }
  return values;
}
function text(bytes) { return Buffer.from(bytes).toString('utf8'); }

function parseDense(data, strings, granularity, latOffset, lonOffset) {
  const dense = { id: [], lat: [], lon: [], keys: [] };
  new Reader(data).fields((field, wire, reader) => {
    if (wire !== 2 && [1, 8, 9, 10].includes(field)) throw new Error('Expected packed dense field');
    if (field === 1) dense.id = packed(reader, true);
    else if (field === 8) dense.lat = packed(reader, true);
    else if (field === 9) dense.lon = packed(reader, true);
    else if (field === 10) dense.keys = packed(reader);
    else reader.skip(wire);
  });
  if (!(dense.id.length === dense.lat.length && dense.id.length === dense.lon.length)) throw new Error('Dense node columns differ');
  const nodes = [];
  let id = 0, lat = 0, lon = 0, keyOffset = 0;
  for (let i = 0; i < dense.id.length; i++) {
    id += dense.id[i]; lat += dense.lat[i]; lon += dense.lon[i];
    const tags = {};
    while (keyOffset < dense.keys.length && dense.keys[keyOffset] !== 0) {
      const key = strings[dense.keys[keyOffset++]], value = strings[dense.keys[keyOffset++]]; tags[key] = value;
    }
    keyOffset++;
    nodes.push({ type: 'node', id, lat: latOffset + lat * granularity, lon: lonOffset + lon * granularity, tags });
  }
  return nodes;
}
function parseWay(data, strings) {
  let id = 0, keys = [], values = [], refs = [];
  new Reader(data).fields((field, wire, reader) => {
    if (field === 1) id = reader.varint();
    else if (field === 2) keys = packed(reader);
    else if (field === 3) values = packed(reader);
    else if (field === 8) refs = packed(reader, true);
    else reader.skip(wire);
  });
  let ref = 0;
  const tags = {};
  for (let i = 0; i < Math.min(keys.length, values.length); i++) tags[strings[keys[i]]] = strings[values[i]];
  return { type: 'way', id, tags, refs: refs.map(value => ref += value) };
}
function parseBlock(data) {
  let strings = [], groups = [], granularity = 0.0000001, latOffset = 0, lonOffset = 0;
  new Reader(data).fields((field, wire, reader) => {
    if (field === 1) new Reader(reader.bytes()).fields((subField, _wire, sub) => { if (subField === 1) strings.push(text(sub.bytes())); else sub.skip(_wire); });
    else if (field === 2) groups.push(reader.bytes());
    else if (field === 17) granularity = reader.varint() * 1e-9;
    else if (field === 19) latOffset = reader.varint() * 1e-9;
    else if (field === 20) lonOffset = reader.varint() * 1e-9;
    else reader.skip(wire);
  });
  const items = [];
  for (const group of groups) new Reader(group).fields((field, _wire, reader) => {
    if (field === 2) items.push(...parseDense(reader.bytes(), strings, granularity, latOffset, lonOffset));
    else if (field === 3) items.push(parseWay(reader.bytes(), strings));
    else reader.skip(_wire); // Relations and metadata are outside this skeleton's source projection.
  });
  return items;
}
function parseBlob(data) {
  let raw = null, compressed = null;
  new Reader(data).fields((field, _wire, reader) => {
    if (field === 1) raw = reader.bytes();
    else if (field === 3) compressed = reader.bytes();
    else reader.skip(_wire);
  });
  return raw ?? inflateSync(compressed);
}

/** Streaming OSM PBF reader for the Geofabrik dense-node/way subset used here. */
export async function scanOsmPbf(path, onItems) {
  let pending = Buffer.alloc(0), count = 0;
  for await (const chunk of createReadStream(path)) {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    let offset = 0;
    while (true) {
      if (pending.length - offset < 4) break;
      const headerLength = pending.readUInt32BE(offset); offset += 4;
      if (headerLength < 1 || headerLength > 65536) throw new Error('Invalid PBF blob header size');
      if (pending.length - offset < headerLength) { offset -= 4; break; }
      const headerReader = new Reader(pending.subarray(offset, offset + headerLength)); offset += headerLength;
      let dataSize = 0, type = '';
      headerReader.fields((field, _wire, reader) => {
        if (field === 1) type = text(reader.bytes());
        else if (field === 3) dataSize = reader.varint();
        else reader.skip(_wire);
      });
      if (dataSize < 1 || dataSize > 64 * 1024 * 1024) throw new Error('Invalid PBF blob size');
      if (pending.length - offset < dataSize) { offset -= 4 + headerLength; break; }
      const items = type === 'OSMData' ? parseBlock(parseBlob(pending.subarray(offset, offset + dataSize))) : [];
      offset += dataSize;
      if (items.length) { onItems(items); count += items.length; }
    }
    pending = pending.subarray(offset);
  }
  if (pending.length) throw new Error('Truncated PBF stream');
  return count;
}
