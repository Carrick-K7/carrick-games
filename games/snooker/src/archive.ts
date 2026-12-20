import type { Mode, SnookerGame } from './engine';
import { FrameReplay, type FrameHistory, type FrameShot } from './frame-replay';

export type FrameInfo = {
  id: string;
  started: number;
  mode: Mode;
  frame: number;
  count: number;
  points: number[];
  best: number;
  complete: boolean;
  favorite: boolean;
};

export const recentLimit = 20;
const dateFormat = (language: string) =>
  new Intl.DateTimeFormat(language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
const dates = { zh: dateFormat('zh-CN'), en: dateFormat('en-GB') };
export function describeFrame(log: FrameHistory, game: SnookerGame): FrameInfo {
  return {
    id: log.id,
    started: log.started,
    mode: game.mode,
    frame: game.frame,
    count: log.count,
    points: [...game.scores],
    best: game.highest[0],
    complete: game.status === 'over',
    favorite: false,
  };
}
export function frameLabels(f: FrameInfo, zh: boolean) {
  const practice = f.mode === 'practice';
  const mode = practice ? (zh ? '自由练习' : 'Practice') : zh ? '人机对战' : 'vs CPU';
  const date = dates[zh ? 'zh' : 'en'].format(f.started);
  const frame = zh ? '第 ' + f.frame + ' 局' : 'Frame ' + f.frame;
  const score = practice ? (zh ? '得分 ' : 'Score ') + f.points[0] : f.points.join('–');
  const result = practice
    ? score + (zh ? ' · 最高 ' : ' · Best ') + f.best
    : (f.complete ? (zh ? '终局 ' : 'Final ') : zh ? '未完 ' : 'In progress ') + score;
  return { mode, date, frame, result, shots: f.count + (zh ? ' 杆' : f.count === 1 ? ' shot' : ' shots') };
}

function validInfo(f: FrameInfo) {
  return (
    !!f &&
    typeof f.id === 'string' &&
    f.id.length > 0 &&
    (f.mode === 'ai' || f.mode === 'practice') &&
    Number.isSafeInteger(f.started) &&
    Math.abs(f.started) < 8.64e15 &&
    Number.isSafeInteger(f.frame) &&
    Number.isSafeInteger(f.count) &&
    f.count > 0 &&
    Number.isFinite(f.best) &&
    pair(f.points) &&
    typeof f.favorite === 'boolean' &&
    typeof f.complete === 'boolean'
  );
}

function pair(values: number[]) {
  return Array.isArray(values) && values.length === 2 && values.every(Number.isFinite);
}

// Treat saved data as untrusted, including snapshots from interrupted writes
// or a different simulation schema. In particular, pocket is used as an index.
export function readReplay(f: FrameInfo, shots: FrameShot[]) {
  if (!validInfo(f) || !Array.isArray(shots) || shots.length !== f.count) return;
  for (const s of shots) {
    const start = s?.start;
    if (
      !start ||
      s.mode !== f.mode ||
      s.frame !== f.frame ||
      !['standard', 'fast'].includes(s.pace) ||
      ![s.angle, s.power, s.spin?.x, s.spin?.y, s.time, s.at, s.lift].every(Number.isFinite) ||
      !pair(start.scores) ||
      !pair(start.highest) ||
      !['red', 'colour', 'clear'].includes(start.phase) ||
      ![0, 1].includes(start.turn) ||
      !Number.isFinite(start.break) ||
      !Number.isSafeInteger(s.at) ||
      s.at < 0 ||
      !Array.isArray(start.balls) ||
      start.balls[0]?.id !== 0 ||
      start.balls.length > 22 ||
      !start.balls.every(
        (b) =>
          b &&
          typeof b.active === 'boolean' &&
          Number.isInteger(b.value) &&
          b.value >= 0 &&
          b.value <= 7 &&
          Number.isInteger(b.pocket) &&
          b.pocket >= -1 &&
          b.pocket < 6 &&
          [b.id, b.x, b.y, b.z, b.vx, b.vy, b.vz, b.rx, b.ry, b.side, b.qx, b.qy, b.qz, b.qw, b.sunkAt].every(
            Number.isFinite,
          ),
      )
    )
      return;
  }
  return new FrameReplay(shots);
}

// The library reads just the index. A frame and its shot list are replaced
// atomically, including when an undo shortens the current practice session.
export class FrameArchive {
  private db?: Promise<IDBDatabase>;
  private connect() {
    return (this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('carrick.snooker.replays.v1', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('frames', { keyPath: 'id' });
        open.result.createObjectStore('shots');
      };
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => this.close();
        resolve(db);
      };
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(new Error('Replay storage blocked'));
    }));
  }
  close() {
    void this.db?.then(
      (db) => db.close(),
      () => {},
    );
    this.db = undefined;
  }
  async play(frame: FrameInfo) {
    const db = await this.connect();
    const request = db.transaction('shots').objectStore('shots').get(frame.id);
    const shots = await new Promise<FrameShot[]>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return readReplay(frame, shots);
  }
  async list() {
    return this.update();
  }
  async save(info: FrameInfo, history: FrameHistory) {
    return this.update({ info, shots: history.snapshot() });
  }
  async favorite(id: string, value: boolean) {
    return this.update({ id, value });
  }
  private async update(change?: { info: FrameInfo; shots: FrameShot[] } | { id: string; value: boolean }) {
    const db = await this.connect();
    return new Promise<FrameInfo[]>((resolve, reject) => {
      const tx = db.transaction(['frames', 'shots'], change ? 'readwrite' : 'readonly');
      const frames = tx.objectStore('frames'),
        shots = tx.objectStore('shots');
      let entries: FrameInfo[] = [];
      tx.oncomplete = () => resolve(entries);
      tx.onabort = () => reject(tx.error);
      const all = frames.getAll();
      all.onsuccess = () => {
        entries = all.result.filter(validInfo);
        const remove = (id: string) => {
          frames.delete(id);
          shots.delete(id);
        };
        if (change && 'info' in change) {
          const { info } = change;
          const old = entries.find((f) => f.id === info.id);
          if (info.count) {
            const next = { ...info, favorite: old?.favorite ?? false };
            frames.put(next);
            shots.put(change.shots, info.id);
            entries = [next, ...entries.filter((f) => f !== old)];
          } else if (old && !old.favorite) {
            remove(info.id);
            entries = entries.filter((f) => f !== old);
          }
        } else if (change) {
          const f = entries.find((f) => f.id === change.id);
          if (!f) {
            tx.abort();
            return;
          }
          f.favorite = change.value;
          frames.put(f);
        }
        entries.sort((a, b) => b.started - a.started);
        if (!change) return;
        let recent = 0;
        entries = entries.filter((f) => {
          if (f.favorite || ++recent <= recentLimit) return true;
          remove(f.id);
          return false;
        });
      };
    });
  }
}
