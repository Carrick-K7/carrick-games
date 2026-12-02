import { brakingMetrics } from './driving';
import type { BusSimulation, BusSnapshot } from './simulation';

/** 验收遥测：只暴露驾驶验收需要的字段，不读 DOM、不读渲染帧。 */
export interface BusTelemetry {
  clockSeconds: number;
  speedKmh: number;
  travelledMeters: number;
  odometerMeters: number;
  distance: number;
  x: number;
  y: number;
  heading: number;
  mode: string;
  running: boolean;
  finished: boolean;
  throttle: number;
  brake: number;
  longitudinalAccel: number;
  doors: { state: string; front: number; middle: number; interlock: boolean };
}

export function telemetryOf(state: BusSnapshot): BusTelemetry {
  return {
    clockSeconds: state.clockSeconds,
    speedKmh: state.speedKmh,
    travelledMeters: state.travelledMeters,
    odometerMeters: state.odometerMeters,
    distance: state.distance,
    x: state.x, y: state.y, heading: state.heading,
    mode: state.mode, running: state.running, finished: state.finished,
    throttle: state.throttle, brake: state.brake,
    longitudinalAccel: state.longitudinalAccel,
    doors: { state: state.doors.state, front: state.doors.front, middle: state.doors.middle, interlock: state.doors.interlock },
  };
}

export interface DriveProbeResult {
  targetKmh: number;
  fromKmh: number;
  /** 0 → 目标车速用时，s */
  accelSeconds: number;
  /** 手动模式松电门后的平均减速度（缓速器 + 滚阻/风阻），m/s² */
  coastDecelMps2: number;
  /** 目标车速 → 0 的行驶距离，m */
  brakeDistanceM: number;
  /** 目标车速 → 0 的用时，s */
  brakeSeconds: number;
  /** 采样峰值减速度，m/s² */
  peakDecelMps2: number;
  /** 制动指令 → 开始减速的延迟，s */
  latencyS: number | null;
}

/**
 * 固定验车脚本：从静止加速到目标车速，再全力刹车到停，返回加速用时与 50→0 三数。
 * 只推进仿真、不渲染；整段同步执行，浏览器不会在中间插入渲染帧。跑完把模式、位置、
 * 巡航约束和运行状态恢复原样，所以可以随时重复跑，也不写任何存档。
 */
export function runDriveProbe(simulation: BusSimulation, options: { targetKmh?: number; stepSeconds?: number } = {}): DriveProbeResult {
  const targetKmh = options.targetKmh ?? 50;
  const stepSeconds = options.stepSeconds ?? 0.1;
  if (!Number.isFinite(targetKmh) || targetKmh < 20 || targetKmh > 80) throw new Error('driveProbe targetKmh must be within 20–80 km/h');
  if (!Number.isFinite(stepSeconds) || stepSeconds < 0.02 || stepSeconds > 0.5) throw new Error('driveProbe stepSeconds must be within 0.02–0.5 s');
  const before = simulation.snapshot();
  const maxSteps = Math.ceil(120 / stepSeconds);
  try {
    simulation.jumpTo(before.distance);
    simulation.setMode('manual');
    simulation.setSignalConstraint(false);
    simulation.setManualInput({ throttle: false, brake: false, left: false, right: false });
    simulation.start();
    simulation.setManualInput({ throttle: true });
    let accelSteps = 0;
    while (simulation.snapshot().speedKmh < targetKmh && accelSteps++ < maxSteps) simulation.update(stepSeconds);
    // 缓速器量测：松电门、不踩刹车，2 s 的平均减速度（含滚阻/风阻）。
    simulation.setManualInput({ throttle: false, brake: false });
    const coastStartKmh = simulation.snapshot().speedKmh;
    for (let steps = 0; steps < Math.round(2 / stepSeconds); steps++) simulation.update(stepSeconds);
    const coastEndKmh = simulation.snapshot().speedKmh;
    const coastDecelMps2 = Number((((coastStartKmh - coastEndKmh) / 3.6) / 2).toFixed(2));
    // 回到目标车速再测刹车，保证 50→0 三数仍然从目标车速开始。
    simulation.setManualInput({ throttle: true });
    let resumeSteps = 0;
    while (simulation.snapshot().speedKmh < targetKmh && resumeSteps++ < maxSteps) simulation.update(stepSeconds);
    const fromKmh = simulation.snapshot().speedKmh;
    simulation.setManualInput({ throttle: false, brake: true });
    const samples: number[] = [];
    let brakeSteps = 0;
    while (simulation.snapshot().speedKmh > 0.01 && brakeSteps++ < maxSteps) {
      simulation.update(stepSeconds);
      samples.push(simulation.snapshot().speedKmh);
    }
    const metrics = brakingMetrics(fromKmh, samples, stepSeconds);
    return {
      targetKmh: Number(targetKmh.toFixed(2)),
      fromKmh: Number(fromKmh.toFixed(2)),
      accelSeconds: Number((accelSteps * stepSeconds).toFixed(2)),
      coastDecelMps2,
      brakeDistanceM: Number(metrics.distanceM.toFixed(2)),
      brakeSeconds: Number(metrics.timeS.toFixed(2)),
      peakDecelMps2: Number(metrics.peakDecelMps2.toFixed(2)),
      latencyS: metrics.latencyS === null ? null : Number(metrics.latencyS.toFixed(2)),
    };
  } finally {
    simulation.setManualInput({ throttle: false, brake: false, left: false, right: false });
    simulation.jumpTo(before.distance);
    simulation.setMode(before.mode);
    simulation.setSignalConstraint(before.signalConstraint);
    if (before.running) simulation.start(); else simulation.pause();
  }
}
