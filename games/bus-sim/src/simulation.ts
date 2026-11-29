export interface SimPoint { x: number; y: number }
export interface SimStop {
  id: string;
  name: string;
  sequence: number;
  routeDistance: number;
  x: number;
  y: number;
}
export interface SimRoute {
  points: SimPoint[];
  stops: SimStop[];
  sourceDistanceMeters: number;
}
export interface BusSnapshot {
  distance: number;
  travelledMeters: number;
  speedKmh: number;
  running: boolean;
  finished: boolean;
  dwelling: boolean;
  currentStop: SimStop;
  nextStop: SimStop | null;
  x: number;
  y: number;
  heading: number;
}

export function sampleRoute(points: SimPoint[], distance: number) {
  if (points.length < 2) throw new Error('Route requires two points');
  const total = points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
  let target = Math.max(0, Math.min(total, distance)), walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked + length >= target && length > 0) {
      const t = (target - walked) / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, heading: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    walked += length;
  }
  const a = points[points.length - 2], b = points[points.length - 1];
  return { x: b.x, y: b.y, heading: Math.atan2(b.y - a.y, b.x - a.x) };
}

export class BusSimulation {
  readonly route: SimRoute;
  private readonly acceleration = 1.15;
  private readonly deceleration = 2.4;
  private readonly cruiseSpeed = 30 / 3.6;
  private distance = 0;
  private speed = 0;
  private running = false;
  private finished = false;
  private dwellRemaining = 0;
  private currentIndex = 0;

  constructor(route: SimRoute) {
    if (route.stops.length !== 31) throw new Error(`M288 skeleton requires 31 stops, got ${route.stops.length}`);
    route.stops.forEach((stop, index) => {
      if (stop.sequence !== index + 1 || (index && stop.routeDistance < route.stops[index - 1].routeDistance)) throw new Error('Stops must have continuous ascending order');
    });
    this.route = route;
    this.reset();
  }

  reset() {
    this.distance = this.route.stops[0].routeDistance;
    this.speed = 0; this.running = false; this.finished = false; this.dwellRemaining = 0; this.currentIndex = 0;
  }
  start() { if (!this.finished) this.running = true; }
  pause() { this.running = false; }
  toggle() { this.running ? this.pause() : this.start(); }

  update(elapsedSeconds: number) {
    if (!this.running || this.finished) return;
    let dt = Math.max(0, Math.min(0.1, elapsedSeconds));
    if (this.dwellRemaining > 0) {
      this.dwellRemaining = Math.max(0, this.dwellRemaining - dt);
      this.speed = 0;
      return;
    }
    const next = this.route.stops[this.currentIndex + 1];
    if (!next) { this.finished = true; this.running = false; this.speed = 0; return; }
    const remaining = Math.max(0, next.routeDistance - this.distance);
    const brakingSpeed = Math.sqrt(2 * this.deceleration * Math.max(0, remaining - 0.25));
    const desired = Math.min(this.cruiseSpeed, brakingSpeed);
    if (this.speed < desired) this.speed = Math.min(desired, this.speed + this.acceleration * dt);
    else this.speed = Math.max(desired, this.speed - this.deceleration * dt);
    const step = this.speed * dt;
    if (remaining <= 0.3 || step >= remaining - 0.15) {
      this.distance = next.routeDistance; this.speed = 0; this.currentIndex++;
      if (this.currentIndex === this.route.stops.length - 1) { this.finished = true; this.running = false; }
      else this.dwellRemaining = 3;
      return;
    }
    this.distance += step;
  }

  snapshot(): BusSnapshot {
    const first = this.route.stops[0].routeDistance;
    return {
      distance: this.distance,
      travelledMeters: Math.max(0, this.distance - first),
      speedKmh: this.speed * 3.6,
      running: this.running, finished: this.finished, dwelling: this.dwellRemaining > 0,
      currentStop: this.route.stops[this.currentIndex], nextStop: this.route.stops[this.currentIndex + 1] || null,
      ...sampleRoute(this.route.points, this.distance),
    };
  }
}
