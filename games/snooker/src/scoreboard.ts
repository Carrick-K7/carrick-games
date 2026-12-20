import type { SnookerGame } from './engine';

// Historical match context is display-only. Frame points always come from play.
// Sources for the interval and result are listed in HANDOFF.md.
const maximumMatch = {
  frame: 14,
  before: [8, 5],
  final: [10, 6],
  bestOf: 19,
  players: ['Ronnie O’Sullivan', 'Mick Price'],
  playersZh: ['罗尼·奥沙利文', '米克·普莱斯'],
} as const;

type ScoreSource = Pick<SnookerGame, 'scores' | 'frame' | 'break' | 'turn'> &
  Partial<Pick<SnookerGame, 'mode' | 'highest'>>;

export function scoreboard(g: ScoreSource, zh: boolean, classic = false, completed = false) {
  const practice = !classic && g.mode === 'practice';
  const m = maximumMatch;
  let names: readonly string[] = zh ? ['你', '电脑'] : ['You', 'CPU'];
  if (classic) names = zh ? m.playersZh : m.players;
  else if (practice) names = zh ? ['得分', '最高'] : ['Score', 'Best'];
  const points = [g.scores[0], practice ? (g.highest?.[0] ?? 0) : g.scores[1]];
  const frame = classic ? m.frame : g.frame;
  const frames = classic ? m.before[0] + Number(completed) + ' (' + m.bestOf + ') ' + m.before[1] : '';
  const label = zh ? '第 ' + frame + ' 局' : 'Frame ' + frame;
  let event = label;
  if (classic) event = (zh ? '1997 世锦赛首轮' : '1997 Worlds · Round 1') + ' · ' + label;
  else if (practice) event = zh ? '练习' : 'Practice';
  const result = classic ? (zh ? '全场 ' : 'Final ') + m.final.join('–') : '';
  const run = g.break ? (zh ? '单杆 ' : 'Break ') + g.break : '';
  return { names, points, event, result, frames, label, run };
}
export type Scoreboard = ReturnType<typeof scoreboard>;
