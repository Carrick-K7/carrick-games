import { planAI, type AIShot, type SnookerGame } from './engine';

export interface Position {
  snapshot: ReturnType<SnookerGame['snapshot']>;
  difficulty: SnookerGame['difficulty'];
  pace: SnookerGame['world']['pace'];
}

/** At most one search in flight. A reset or difficulty change retires its worker. */
export class Planner {
  private worker?: Worker;
  private unavailable = false;
  private pending = false;
  private result: AIShot | null = null;

  read(game: SnookerGame): AIShot | null {
    if (this.result) {
      const shot = this.result;
      this.result = null;
      return shot;
    }
    if (this.pending) return null;
    if (!this.unavailable) {
      try {
        const worker = (this.worker ??= new Worker(new URL('./planner-worker.ts', import.meta.url), {
          type: 'module',
        }));
        worker.onmessage = ({ data }: MessageEvent<AIShot>) => {
          if (worker !== this.worker) return;
          this.pending = false;
          this.result = data;
        };
        worker.onerror = (event) => {
          event.preventDefault();
          if (worker === this.worker) this.fallback();
        };
        worker.onmessageerror = () => {
          if (worker === this.worker) this.fallback();
        };
        this.pending = true;
        worker.postMessage({
          snapshot: game.snapshot(),
          difficulty: game.difficulty,
          pace: game.world.pace,
        } satisfies Position);
        return null;
      } catch {
        this.fallback();
      }
    }
    return planAI(game);
  }

  private fallback() {
    this.cancel();
    this.unavailable = true;
  }

  cancel() {
    this.worker?.terminate();
    this.worker = undefined;
    this.pending = false;
    this.result = null;
  }
}
