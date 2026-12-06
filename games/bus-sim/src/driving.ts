import type { SimPoint } from './simulation';

export interface SpeedLimit {
  start: number;
  end: number;
  limitKmh: number;
  source: string;
}
export interface TrafficTiming {
  cycleSeconds: number;
  greenSeconds: number;
  amberSeconds: number;
  allRedSeconds: number;
  crossGreenSeconds: number;
  crossAmberSeconds: number;
  source: string;
}
export interface TrafficSignal {
  id: string;
  routeDistance: number;
  stopLineDistance: number;
  x: number;
  y: number;
  heading: number;
  offsetSeconds: number;
  source: string;
  /** 该路口车行道宽度（OSM width/lanes，构建期写入）；缺省按 11.4 m 处理。 */
  roadWidthM?: number;
}
export interface Landmark {
  id: string;
  name: string;
  nameZh: string | null;
  kind: string;
  mileage: number;
  x: number;
  y: number;
  height: number;
  heightSource: string;
  polygon: SimPoint[];
}
export interface DrivingBasis {
  speedLimits: string;
  signals: string;
  landmarks: string;
}
export interface DrivingData {
  schemaVersion: 1;
  routeId: 'm288';
  totalDistanceMeters: number;
  basis: DrivingBasis;
  signalTiming: TrafficTiming;
  signals: TrafficSignal[];
  speedLimits: SpeedLimit[];
  landmarks: Landmark[];
}
export type SignalState = 'green' | 'amber' | 'red';
export interface SignalPhase {
  state: SignalState;
  remainingSeconds: number;
  elapsedInCycle: number;
}

/**
 * BYD CK6100LGEV2 ("K8"), the two-door 10.49 m pure-electric city bus operated by
 * 西部公汽 on M288. Every physical value comes from the public type-approval
 * sheet (工信部公告, mirrored by 17vin / buses.cn) unless K8_SPEC_SOURCES says
 * "推定"; those inferred values are also marked here in comments.
 *
 * Public source: <https://www.17vin.com/gonggao/72724/CK6100LGEV2.html>
 * and the same announcement on <https://www.buses.cn/product/10244.html>.
 */
export const K8_SPECS = {
  /** 公告型号 */
  model: 'CK6100LGEV2',
  /** 市场别名（深交资料页） */
  alias: 'K8',
  /** 整车长 mm 10490 → m */
  lengthM: 10.49,
  /** 整车宽 mm 2500 → m（不含后视镜） */
  widthM: 2.5,
  /** 整车高 mm 3150 → m（公告基础状态；选装顶置膨胀水箱时 3250） */
  heightM: 3.15,
  /** 轴距 mm 5000 */
  wheelbaseM: 5.0,
  /** 前悬 mm 2330 */
  frontOverhangM: 2.33,
  /** 后悬 mm 3160 */
  rearOverhangM: 3.16,
  /** 接近角 9°（公告） */
  approachAngleDeg: 9,
  /** 离去角 9°（公告） */
  departureAngleDeg: 9,
  /** 前轮距 mm 2089 */
  frontTrackM: 2.089,
  /** 后轮距 mm 1904 */
  rearTrackM: 1.904,
  /** 轮胎规格 275/70R22.5 */
  tireSpec: '275/70R22.5',
  /** 公告轮胎 275/70R22.5 的名义外径 0.9565 m / 2（22.5 in 轮辋 571.5 mm + 2 × 192.5 mm 胎侧）；公告未给轮径 */
  tireOuterRadiusM: 0.47825,
  /** 整备质量 kg 12650 */
  curbMassKg: 12650,
  /** 总质量 kg 17800 */
  grossMassKg: 17800,
  /** 额定载客 79（公告 79/20-39） */
  passengerCapacity: 79,
  /** 驱动电机 BYD-TYC90A，额定 75 kW */
  motorRatedKw: 75,
  /** 峰值功率 90 kW（公告） */
  motorPeakKw: 90,
  /** 最高车速 69 km/h（公告） */
  maxSpeedKmh: 69,
  /** 两门：前门 + 中门（维基资料：2 门，双内摆） */
  doorCount: 2,
} as const;

export type K8SpecKey = keyof typeof K8_SPECS;

/** 每个 K8_SPECS 字段的来源；README 参数表可直接照抄这张表。 */
export const K8_SPEC_SOURCES: Record<K8SpecKey, string> = {
  model: '工信部公告 CK6100LGEV2（17vin/buses.cn 转载）',
  alias: '深交资料页（CK6100LGEV2 别名 K8）',
  lengthM: '工信部公告：整车长 10490 mm',
  widthM: '工信部公告：整车宽 2500 mm',
  heightM: '工信部公告：整车高 3150 mm（选装顶置膨胀水箱时 3250 mm）；本模型取基础状态 3150',
  wheelbaseM: '工信部公告：轴距 5000 mm',
  frontOverhangM: '工信部公告：前悬 2330 mm',
  rearOverhangM: '工信部公告：后悬 3160 mm',
  approachAngleDeg: '工信部公告：接近角 9°',
  departureAngleDeg: '工信部公告：离去角 9°',
  frontTrackM: '工信部公告：前轮距 2089 mm',
  rearTrackM: '工信部公告：后轮距 1904 mm',
  tireSpec: '工信部公告：轮胎 275/70R22.5',
  tireOuterRadiusM: '由公告轮胎规格 275/70R22.5 推算的名义外径 0.9565 m（22.5in 轮辋 571.5 mm + 2×192.5mm 胎侧），公告未给轮径',
  curbMassKg: '工信部公告：整备质量 12650 kg',
  grossMassKg: '工信部公告：总质量 17800 kg',
  passengerCapacity: '工信部公告：额定载客 79/20-39',
  motorRatedKw: '工信部公告：永磁同步电机额定 75 kW',
  motorPeakKw: '工信部公告：峰值功率 90 kW（BYD-TYC90A）',
  maxSpeedKmh: '工信部公告：最高车速 69 km/h',
  doorCount: '维基资料：车门 2 个（双内摆）；公告外形为两门布置',
};

/**
 * Handling / control parameters used by the simulation. Values mirror the
 * baseline integration constants one-for-one; anything not published is 推定
 * and recorded in K8_DYNAMICS_SOURCES.
 */
export const K8_DYNAMICS = {
  // ---- 仿真载重：整备 + 20 名乘客 × 65 kg，远低于 17800 kg 总质量 ----
  /** 推定的常用载客人数（司机 + 19 乘客） */
  simPassengerCount: 20,
  /** 推定人均质量 kg */
  passengerMassKg: 65,
  /** 12650 + 20 × 65 = 13950 kg */
  simMassKg: 13950,

  // ---- 牵引：90 kW 电机 + 轮边减速，起步受附着/扭矩上限 --------
  /** 推定：起步可用牵引力上限 13000 N，公告没有给出轮上扭矩 */
  maxTractionN: 13000,
  /** 推定：低速段功率计算下限，避免静止时力发散 */
  tractionSpeedFloorMps: 2.2,
  /** 可玩性标定（非公告）：仿真轮上驱动功率；公告 90 kW 无法达到试玩要求的 0–50 km/h 成绩 */
  drivePowerKw: 208,
  /** 可玩性标定（非公告）：起步加速度上限，保留公交平顺起步 */
  driveLaunchAccelMps2: 1.56,
  /** 推定：滚动阻力系数 0.012 */
  rollingResistanceCoeff: 0.012,
  /** 推定：迎风面积 × 风阻系数 ≈ 6.4 m² */
  aeroDragAreaM2: 6.4,
  /** 空气密度 kg/m³ */
  airDensityKgM3: 1.2,

  // ---- 制动：电回馈 + 气压，带踏板死区与迟滞 --------------------
  /** 推定：踏板前 4% 为自由行程/死区 */
  brakeDeadband01: 0.04,
  /** 推定：常用制动最大减速度 4.85 m/s²（非公告值） */
  serviceBrakeMaxMps2: 4.85,
  /** 推定：刚出死区时的最小减速度 0.25 m/s² */
  brakeMinDecelMps2: 0.9,
  /** 推定：踏板-减速度非线性指数 1.55（轻踩缓、重踩陡） */
  brakePedalExponent: 1.25,
  /** 推定：踏板压下速率 3.2/s（气压建立需要时间） */
  brakeApplyRatePerS: 7,
  /** 推定：踏板回位速率 2.4/s，比压下慢，形成迟滞 */
  brakeReleaseRatePerS: 2.4,
  /** 推定：气压制动建立延迟 0.25 s */
  brakeAirLagSeconds: 0.25,
  /** 推定：紧急制动减速度 6.5 m/s²（干沥青，ABS 工作） */
  emergencyBrakeMps2: 6.5,
  /** 推定：缓速器 0.65 m/s²（区间 0.5–0.8，大肥鱼 2026-12-01 定，待试驾校准真值） */
  retarderDecelMps2: 0.65,
  /** 推定：低于该速度且制动时锁止为 0，便于站内轻着停 */
  stopLatchSpeedMps: 0.015,

  // ---- 转向：大转向比、慢指向，转弯半径约 11–12 m -------------
  /** 推定：最大前轮转角 0.42 rad（≈24°），由 5 m 轴距反推 11.2 m 中性半径 */
  maxSteerAngleRad: 0.42,
  /** 推定：转向建立速率 0.62 rad/s */
  steerRateRadPerS: 0.62,
  /** 推定：回正速率约为建立速率的 1.8 倍 */
  steerReturnRateRadPerS: 1.116,
  /** 推定：方向盘总传动比约 30:1（公交常见 4–5 圈锁到锁） */
  steeringWheelRatio: 30,
  /** 推定：最小转弯半径 11.5 m，落在需求给的 11–12 m 区间 */
  minTurningRadiusM: 11.5,

  // ---- 速度策略：自动模式用同一套动力学 -----------------------
  /** 推定：城市道路自动巡航上限 52 km/h，低于 69 km/h 车辆极速 */
  autoCruiseCapKmh: 52,
  /** 推定：进站减速度 1.8 m/s² */
  stationDecelMps2: 1.8,
  /** 推定：信号灯前减速度 2.2 m/s² */
  signalDecelMps2: 2.2,

  // ---- 到站停靠与门联锁 --------------------------------------
  /** 推定：手动模式可开门停靠范围 ±10 m */
  dockRangeM: 10,
  /** 推定：门开时间 0.85 s（双内摆门） */
  doorOpenSeconds: 0.85,
  /** 推定：门关时间 1.05 s */
  doorCloseSeconds: 1.05,
  /** 推定：自动模式停站停留 4 s，不是 0 秒 */
  doorDwellSeconds: 4,
  /** 推定：停稳后 0.45 s 才允许开门 */
  doorSettleSeconds: 0.45,
  /** 推定：门联锁速度阈值 0.3 km/h */
  doorInterlockMaxSpeedKmh: 0.3,

  // ---- 车身姿态：侧倾/点头/起伏 ------------------------------
  /** 推定：最大侧倾 0.052 rad（≈3.0°） */
  bodyRollMaxRad: 0.052,
  /** 推定：最大点头 0.035 rad（≈2.0°） */
  bodyPitchMaxRad: 0.035,
  /** 推定：每 1 m/s² 横向加速度产生 0.022 rad 侧倾 */
  rollPerLateralMps2: 0.022,
  /** 推定：每 1 m/s² 纵向加速度产生 0.0044 rad 点头 */
  pitchPerLongitudinalMps2: 0.0044,
  /** 推定：侧倾一阶响应 7/s */
  rollResponsePerS: 7,
  /** 推定：点头一阶响应 12/s（0.8.4 起，保证停稳 0.4 s 内回正） */
  pitchResponsePerS: 12,
} as const;

export type K8DynamicsKey = keyof typeof K8_DYNAMICS;

/** 每个 K8_DYNAMICS 字段的来源；未公开的一律写明“推定”。 */
export const K8_DYNAMICS_SOURCES: Record<K8DynamicsKey, string> = {
  simPassengerCount: '推定：仿真取司机 + 19 名乘客，非公告工况',
  passengerMassKg: '推定：城市公交人均 65 kg',
  simMassKg: '计算值：整备 12650 + 20 × 65 = 13950 kg；总质量 17800 kg 由公告给出',
  maxTractionN: '推定：公告无轮上扭矩，按 90 kW 电机与公交起步限扭取 13000 N',
  tractionSpeedFloorMps: '推定：避免 P/v 在静止时发散的数值下限',
  drivePowerKw: '可玩性标定，非公告：公告 90 kW 在 13.9 m/s 仅余约 6.4 kN，0–50 km/h 会慢到约 25 s；0.4.9 起试玩要求 0–50 ≤11 s。0.8.4 手感标定改为 208 kW，使 0–40 km/h 落到 8–10 s、40–60 km/h 落到 6–8 s 的两段判据内',
  driveLaunchAccelMps2: '可玩性标定，非公告：0.8.4 起步加速度上限由 1.8 降到 1.56 m/s²，让 0–40 km/h 用时进入 8–10 s；高速段仍由功率包线压慢',
  rollingResistanceCoeff: '推定：城市公交滚动阻力经验值 0.012',
  aeroDragAreaM2: '推定：10 米级客车迎风面积 × 风阻系数经验值',
  airDensityKgM3: '物理常量：标准大气密度 1.2 kg/m³',
  brakeDeadband01: '推定：踏板自由行程 4%',
  serviceBrakeMaxMps2: '推定：常用制动 4.85 m/s²，公告未给制动减速度',
  brakeMinDecelMps2: '推定：0.4.9 踏板刚出死区的减速度 0.9 m/s²（前段更跟脚）',
  brakePedalExponent: '推定：0.4.9 非线性指数降到 1.25，前段更有力',
  brakeApplyRatePerS: '推定：0.4.9 气压踏板建立速率 7/s，满踩约 0.14 s 到位',
  brakeReleaseRatePerS: '推定：回位慢于压下，形成迟滞',
  brakeAirLagSeconds: '推定：气压管路建立延迟',
  retarderDecelMps2: '推定：缓速器 0.5–0.8 m/s² 取 0.65，仅在手动模式松电门且未踩刹车时生效',
  emergencyBrakeMps2: '推定：干沥青紧急制动 6.5 m/s²',
  stopLatchSpeedMps: '推定：站内轻着停的锁止阈值',
  maxSteerAngleRad: '推定：由需求 11–12 m 转弯半径与 5 m 轴距反推（R=L/tanδ≈11.2 m）',
  steerRateRadPerS: '推定：大转向比公交的慢指向速率',
  steerReturnRateRadPerS: '推定：回正速率取建立速率的 1.8 倍',
  steeringWheelRatio: '推定：公交方向盘传动比 30:1',
  minTurningRadiusM: '推定：需求 11–12 m；公开公告未列转弯半径',
  autoCruiseCapKmh: '推定：城市道路自动巡航上限，低于车辆极速 69 km/h',
  stationDecelMps2: '推定：进站舒适减速度 1.8 m/s²',
  signalDecelMps2: '推定：信号灯前减速度 2.2 m/s²',
  dockRangeM: '推定：手动停靠可开门的 ±10 m 范围',
  doorOpenSeconds: '推定：双内摆门开启动画 0.85 s',
  doorCloseSeconds: '推定：关门动画 1.05 s',
  doorDwellSeconds: '推定：自动模式停站 4 s，公开资料未给停站时长',
  doorSettleSeconds: '推定：停稳后 0.45 s 再开门',
  doorInterlockMaxSpeedKmh: '推定：门联锁速度阈值 0.3 km/h',
  bodyRollMaxRad: '推定：0.8.4 最大侧倾限 3.0°（≈0.052 rad），避免连续转弯晃到晕',
  bodyPitchMaxRad: '推定：0.8.4 最大点头限 2.0°（≈0.035 rad），急刹峰值落在 1.0–2.0°',
  rollPerLateralMps2: '推定：0.8.4 侧倾增益 0.022 rad/(m/s²)，60 km/h、R=200 m 时约 1.75°',
  pitchPerLongitudinalMps2: '推定：0.8.4 点头增益 0.0044 rad/(m/s²)；4.85 m/s² 急刹约 1.22°，1.5 m/s² 缓刹约 0.38°',
  rollResponsePerS: '推定：侧倾一阶时间常数约 0.14 s',
  pitchResponsePerS: '推定：0.8.4 点头回正一阶响应 12/s，停稳后 0.4 s 内回正',
};

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** 仿真质量：整备质量 + 乘客，不超过公告总质量。 */
export function k8OperatingMassKg(passengers: number = K8_DYNAMICS.simPassengerCount): number {
  const mass = K8_SPECS.curbMassKg + Math.max(0, passengers) * K8_DYNAMICS.passengerMassKg;
  return Math.max(K8_SPECS.curbMassKg, Math.min(K8_SPECS.grossMassKg, mass));
}

/** 牵引加速度 m/s²；与集成前 simulation 的 tractionAccel 公式一致。 */
export function k8TractionAccelMps2(speedMps: number, throttle01: number, massKg: number = K8_DYNAMICS.simMassKg): number {
  const powerW = K8_SPECS.motorPeakKw * 1000;
  const force = Math.min(K8_DYNAMICS.maxTractionN, powerW / Math.max(K8_DYNAMICS.tractionSpeedFloorMps, speedMps));
  return force * clamp01(throttle01) / Math.max(1, massKg);
}

/**
 * Simulation-only drive envelope. It is calibrated so a full-throttle launch
 * reaches 50 km/h in about 10.6 s (0.4.9 target ≤ 11 s). It deliberately is not the published 90 kW
 * motor curve: that motor is power-limited to ~6.4 kN at 13.9 m/s and would
 * take roughly 25 s. Braking, steering and body motion keep their own inferred
 * parameters, so the heavy-bus feel is preserved outside the launch.
 */
export function k8DriveAccelMps2(speedMps: number, throttle01: number, massKg: number = K8_DYNAMICS.simMassKg): number {
  const speed = Math.max(0.5, Math.abs(speedMps));
  const powerAccel = (K8_DYNAMICS.drivePowerKw * 1000) / (Math.max(1, massKg) * speed);
  return Math.min(K8_DYNAMICS.driveLaunchAccelMps2, powerAccel) * clamp01(throttle01);
}

/**
 * 0.8.4 body-pose transfer functions. They are exported so a unit test can pin the
 * signed relation between acceleration and body angle at the exact operating points
 * (4.85 m/s² emergency stop, 1.5 m/s² gentle stop, 60 km/h through R=200 m) instead
 * of asserting a screenshot "looks tilted".
 */
export function k8BodyPitchRad(longitudinalAccelMps2: number): number {
  const accel = Number.isFinite(longitudinalAccelMps2) ? longitudinalAccelMps2 : 0;
  return Math.max(-K8_DYNAMICS.bodyPitchMaxRad, Math.min(K8_DYNAMICS.bodyPitchMaxRad, accel * K8_DYNAMICS.pitchPerLongitudinalMps2));
}

/** Positive lateral acceleration is a left turn; the body leans outward (negative roll). */
export function k8BodyRollRad(lateralAccelMps2: number): number {
  const accel = Number.isFinite(lateralAccelMps2) ? lateralAccelMps2 : 0;
  return Math.max(-K8_DYNAMICS.bodyRollMaxRad, Math.min(K8_DYNAMICS.bodyRollMaxRad, -accel * K8_DYNAMICS.rollPerLateralMps2));
}

/** Lateral acceleration of a steady corner, used by the roll acceptance probe. */
export function k8LateralAccelMps2(speedKmh: number, radiusM: number): number {
  if (!Number.isFinite(speedKmh) || !Number.isFinite(radiusM) || radiusM <= 0) return 0;
  const speedMps = Math.abs(speedKmh) / 3.6;
  return speedMps * speedMps / radiusM;
}

/** 制动减速度 m/s²；死区内为 0，轻踩缓、重踩接近 4.85 m/s²。 */
export function k8BrakeDecelMps2(pedal01: number): number {
  const pedal = clamp01(pedal01);
  if (pedal <= K8_DYNAMICS.brakeDeadband01) return 0;
  const effective = (pedal - K8_DYNAMICS.brakeDeadband01) / (1 - K8_DYNAMICS.brakeDeadband01);
  return Math.min(K8_DYNAMICS.serviceBrakeMaxMps2, K8_DYNAMICS.brakeMinDecelMps2 + K8_DYNAMICS.serviceBrakeMaxMps2 * effective ** K8_DYNAMICS.brakePedalExponent);
}


/**
 * 缓速器（0.4.22）：手动模式松开电门、未踩刹车且车还在走时，持续的轻微制动。
 * 0.4.21 之前松电门后只剩滚阻+风阻（50 km/h 约 0.16 m/s²），车几乎不减速，
 * 试驾者会读成「刹车不灵敏」。自动模式不加，交给控速器。
 */
export function k8RetarderDecelMps2(options: { manual: boolean; throttle01: number; brake01: number; speedMps: number }): number {
  if (!options.manual) return 0;
  if (!Number.isFinite(options.speedMps) || options.speedMps < 2) return 0;
  if (options.throttle01 >= 0.05 || options.brake01 >= 0.05) return 0;
  return K8_DYNAMICS.retarderDecelMps2;
}

/** 行驶阻力减速度 m/s²（滚阻 + 风阻）。 */
export function k8ResistanceAccelMps2(speedMps: number, massKg: number = K8_DYNAMICS.simMassKg): number {
  const rolling = K8_DYNAMICS.rollingResistanceCoeff * 9.81;
  const aero = 0.5 * K8_DYNAMICS.airDensityKgM3 * K8_DYNAMICS.aeroDragAreaM2 * speedMps * speedMps / Math.max(1, massKg);
  return rolling + aero;
}

/** 后轴中心到转向中心的半径 m；满舵时约 11.2 m，与 11–12 m 需求一致。 */
export function k8TurningRadiusM(steerAngleRad: number = K8_DYNAMICS.maxSteerAngleRad): number {
  const angle = Math.min(Math.abs(steerAngleRad), Math.PI / 2 - 0.01);
  if (angle < 1e-3) return Number.POSITIVE_INFINITY;
  return K8_SPECS.wheelbaseM / Math.tan(angle);
}

/** 门联锁：只有停稳（≤0.3 km/h）才允许开门。 */
export function k8DoorsMayOpen(speedKmh: number): boolean {
  return Math.abs(speedKmh) <= K8_DYNAMICS.doorInterlockMaxSpeedKmh;
}

/** 门联锁：两扇门都完全关闭才允许起步。 */
export function k8MayDepart(frontLeaf01: number, middleLeaf01: number): boolean {
  return frontLeaf01 <= 0.01 && middleLeaf01 <= 0.01;
}

export function signalPhase(timing: TrafficTiming, signal: Pick<TrafficSignal, 'offsetSeconds'>, elapsedSeconds: number): SignalPhase {
  const cycle = timing.cycleSeconds;
  const t = ((elapsedSeconds + signal.offsetSeconds) % cycle + cycle) % cycle;
  const green = timing.greenSeconds, amber = timing.amberSeconds, allRed = timing.allRedSeconds;
  if (t < green) return { state: 'green', remainingSeconds: green - t, elapsedInCycle: t };
  if (t < green + amber) return { state: 'amber', remainingSeconds: green + amber - t, elapsedInCycle: t };
  return { state: 'red', remainingSeconds: cycle - t, elapsedInCycle: t };
}

export function speedLimitAt(data: DrivingData, distance: number): SpeedLimit {
  const clamped = Math.max(0, Math.min(data.totalDistanceMeters, distance));
  for (const interval of data.speedLimits) {
    if (clamped >= interval.start && clamped <= interval.end) return interval;
  }
  return data.speedLimits[data.speedLimits.length - 1] ?? { start: 0, end: data.totalDistanceMeters, limitKmh: 40, source: 'fallback' };
}

export function nextSignal(data: DrivingData, distance: number): TrafficSignal | null {
  return data.signals.find(signal => signal.stopLineDistance >= distance - 0.5) ?? null;
}

export function nextSignalAfter(data: DrivingData, distance: number, afterDistance: number): TrafficSignal | null {
  return data.signals.find(signal => signal.routeDistance > afterDistance && signal.stopLineDistance >= distance - 0.5) ?? null;
}

export function nearestRoute(points: SimPoint[], x: number, y: number) {
  let bestDistance = Infinity, mileage = 0, bestMileage = 0, heading = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
    const segmentLength = Math.sqrt(length2);
    const t = length2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length2)) : 0;
    const px = a.x + dx * t, py = a.y + dy * t;
    const distance = Math.hypot(x - px, y - py);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestMileage = mileage + segmentLength * t;
      heading = Math.atan2(dy, dx);
    }
    mileage += segmentLength;
  }
  return { distance: bestDistance, mileage: bestMileage, heading };
}

export interface BrakingMetrics {
  /** 从制动指令到停稳的行驶距离，m（梯形积分，与采样帧率无关） */
  distanceM: number;
  /** 采样峰值减速度，m/s² */
  peakDecelMps2: number;
  /** 制动指令到开始减速的延迟，s；全程没有减速时为 null */
  latencyS: number | null;
  /** 制动持续时间，s */
  timeS: number;
}

/**
 * 50→0 验收用的纯函数：给定制动指令时刻的速度和等间隔采样速度（km/h），
 * 算出行驶距离、峰值减速度、响应延迟和用时。只依赖采样值，不读渲染帧或时钟，
 * 所以同一份遥测在 15 fps 和 144 fps 上得到同一组数。
 */
export function brakingMetrics(initialKmh: number, samplesKmh: readonly number[], dtSeconds: number): BrakingMetrics {
  if (!Number.isFinite(initialKmh) || initialKmh < 0) throw new Error('brakingMetrics: initialKmh must be a non-negative number');
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) throw new Error('brakingMetrics: dtSeconds must be positive');
  let previous = initialKmh, distanceM = 0, peakDecelMps2 = 0, latencyS: number | null = null, timeS = 0;
  for (const kmh of samplesKmh) {
    if (!Number.isFinite(kmh) || kmh < 0) throw new Error('brakingMetrics: speed samples must be non-negative numbers');
    const mps = kmh / 3.6;
    distanceM += ((previous + kmh) / 2 / 3.6) * dtSeconds;
    const decel = (previous / 3.6 - mps) / dtSeconds;
    if (decel > peakDecelMps2) peakDecelMps2 = decel;
    timeS += dtSeconds;
    if (latencyS === null && decel > 0.05) latencyS = timeS;
    previous = kmh;
  }
  return { distanceM, peakDecelMps2, latencyS, timeS };
}
