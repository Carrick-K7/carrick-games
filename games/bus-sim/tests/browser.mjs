import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.BUS_URL || 'http://127.0.0.1:5188/bus';
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [], external = [];
page.on('pageerror', error => errors.push(error.message));
page.on('request', request => { if (new URL(request.url()).origin !== new URL(base).origin) external.push(request.url()); });
const assert = (condition, message) => { if (!condition) throw new Error(message); };
mkdirSync(resolve('test-results'), { recursive: true });
try {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), undefined, { timeout: 30000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().loadedChunks.length > 0, undefined, { timeout: 30000 });
  assert(await page.title() === 'Carrick Bus Sim · 深圳 M288', 'Wrong page title');
  assert(await page.locator('#station-list li').count() === 31, 'Expected 31 stations');
  assert((await page.locator('[data-bus="current"]').textContent()).includes('坂田旭景佳园总站'), 'Wrong initial station');
  assert((await page.locator('[data-bus="next"]').textContent()).includes('五园小学'), 'Wrong next station');
  // Paint must sit above every rendered asphalt rank. The 0.2.0 regression buried
  // it 13 cm below the road; this checks the actual scene meshes, not a constant.
  const surfaces = await page.evaluate(() => window.__CARRICK_BUS_SIM__.surfaceAudit());
  assert(surfaces.paintAboveRoad === true, `Markings are not above the road: ${JSON.stringify(surfaces)}`);
  assert(surfaces.paintMinY > surfaces.roadMaxY + 0.002, `Paint clearance is too small: ${JSON.stringify(surfaces)}`);
  // The ground must be a depth-inert background layer, not a 38 km plane competing with
  // the carriageway 10 cm above it. This is the structural check for the 0.3.0 regression.
  assert(surfaces.groundBackground === true, `Ground is not a background layer: ${JSON.stringify(surfaces.ground)}`);
  assert(surfaces.ground.depthTest === false && surfaces.ground.depthWrite === false, `Ground writes depth: ${JSON.stringify(surfaces.ground)}`);
  // Whole route, every 50 m, real follow camera: the carriageway must exist and the
  // identity render must show road/paint, never grass or sky.
  const coverage = await page.evaluate(() => window.__CARRICK_BUS_SIM__.roadCoverageAudit({ spacing: 50 }));
  assert(coverage.checked >= Math.floor(coverage.total / 50), `Coverage sampled too sparsely: ${coverage.checked}/${coverage.total}`);
  assert(coverage.failures.length === 0, `Road missing at ${coverage.failures.length} points: ${JSON.stringify(coverage.runs)}`);
  writeFileSync(resolve('test-results', 'road-coverage.json'), JSON.stringify({ spacing: coverage.spacing, total: coverage.total, checked: coverage.checked, failures: coverage.failures, runs: coverage.runs, occluded: coverage.occluded }, null, 2));
  await page.locator('[data-bus="toggle"]').click();
  let state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(20));
  assert(state.travelledMeters > 0, 'Bus did not move');
  assert(state.speedKmh > 0, 'Bus did not accelerate');
  const guidance = await page.evaluate(() => window.__CARRICK_BUS_SIM__.guidanceAudit());
  assert(guidance.ribbon?.visible && guidance.ribbon.drawRange.count > 0, 'Route guidance ribbon is missing');
  assert(guidance.ring?.visible, 'Next-stop marker is missing');
  // 0.3.4: the guide line is one static band for the whole route, so every 10 m of the
  // real render must show its identity colour at the lane centre (0.3.3 only had a 78 m
  // dashed window and failed this gate by construction).
  assert(guidance.points > 500 && guidance.segments === guidance.points - 1, `Guide line is not whole-route: ${JSON.stringify({ points: guidance.points, segments: guidance.segments })}`);
  assert(guidance.lengthMeters > 15000, `Guide line is too short: ${guidance.lengthMeters}`);
  assert(guidance.ribbon.drawRange.count === guidance.triangles * 3, `Guide line index range mismatch: ${JSON.stringify(guidance.ribbon.drawRange)} vs ${guidance.triangles * 3}`);
  const guidanceCoverage = await page.evaluate(() => window.__CARRICK_BUS_SIM__.guidanceCoverageAudit({ spacing: 10 }));
  assert(guidanceCoverage.checked >= Math.floor(guidanceCoverage.total / 10), `Guide coverage sampled too sparsely: ${guidanceCoverage.checked}`);
  assert(guidanceCoverage.failures.length === 0, `Guide line missing at ${guidanceCoverage.failures.length} points: ${JSON.stringify(guidanceCoverage.runs)}`);
  // 0.4.19 acceptance: the telemetry hook and the fixed 50→0 probe are the machine gate
  // for brake feel, so a "looks fine" screenshot can never stand in for the numbers.
  const driveProbe = await page.evaluate(() => window.__CARRICK_BUS_SIM__.driveProbe());
  assert(driveProbe.fromKmh >= 49 && driveProbe.fromKmh <= 52, `Probe did not reach 50 km/h: ${JSON.stringify(driveProbe)}`);
  assert(driveProbe.brakeDistanceM >= 15 && driveProbe.brakeDistanceM <= 26, `50→0 distance out of bounds: ${driveProbe.brakeDistanceM} m`);
  assert(driveProbe.peakDecelMps2 >= 3.5 && driveProbe.peakDecelMps2 <= 5.3, `Peak decel out of bounds: ${driveProbe.peakDecelMps2} m/s²`);
  assert(driveProbe.latencyS !== null && driveProbe.latencyS <= 0.3, `Brake latency out of bounds: ${driveProbe.latencyS} s`);
  assert(driveProbe.accelSeconds > 0 && driveProbe.accelSeconds < 25, `0→50 time out of bounds: ${driveProbe.accelSeconds} s`);
  const telemetry = await page.evaluate(() => window.__CARRICK_BUS_SIM__.telemetry());
  assert(telemetry && typeof telemetry.speedKmh === 'number' && typeof telemetry.x === 'number' && typeof telemetry.doors.state === 'string', 'Telemetry hook is incomplete');
  writeFileSync(resolve('test-results', 'guidance-coverage.json'), JSON.stringify({ spacing: guidanceCoverage.spacing, total: guidanceCoverage.total, checked: guidanceCoverage.checked, failures: guidanceCoverage.failures, runs: guidanceCoverage.runs, points: guidance.points, segments: guidance.segments, joins: guidance.joins, triangles: guidance.triangles }, null, 2));
  await page.locator('[data-bus="toggle"]').click();
  const paused = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().distance);
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(30));
  assert(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().distance) === paused, 'Pause did not freeze the bus');
  // 0.4.19: a paused bus must not look like a moving bus — 0.4.18 showed the stale speed
  // and 开始 while inputs were already inert, which read as "the brake does not work".
  assert((await page.locator('[data-bus="toggle"]').textContent()).trim() === '继续', 'Paused mid-trip must read 继续');
  assert(await page.evaluate(() => document.querySelector('.hud')?.dataset?.paused) === 'true', 'HUD must flag the paused state');
  assert((await page.locator('[data-bus="dock"]').textContent()).includes('已暂停'), 'Paused state needs an explicit prompt');
  for (const view of ['street', 'overview', 'follow']) {
    await page.locator(`[data-bus-view="${view}"]`).click();
    assert(await page.locator(`[data-bus-view="${view}"]`).getAttribute('aria-pressed') === 'true', `View ${view} did not activate`);
    assert(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().view) === view, `Scene view ${view} mismatch`);
  }
  // Free look: drag rotates, wheel zooms, and a view button resets both.
  const canvasBox = await page.locator('.bus-canvas').boundingBox();
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.72, canvasBox.y + canvasBox.height * 0.48);
  await page.mouse.down();
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.55, canvasBox.y + canvasBox.height * 0.58, { steps: 6 });
  await page.mouse.up();
  const dragged = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getOrbit());
  assert(Math.abs(dragged.yaw) > 0.01, 'Pointer drag did not orbit the camera');
  await page.mouse.wheel(0, -500);
  const zoomed = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getOrbit());
  // Wheel up moves the camera closer: orbit.zoom is a radius multiplier.
  assert(zoomed.zoom < dragged.zoom, 'Wheel did not zoom the camera');
  await page.locator('[data-bus-view="follow"]').click();
  const resetOrbit = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getOrbit());
  assert(resetOrbit.yaw === 0 && resetOrbit.zoom === 1, 'View button did not reset the orbit');
  // Manual mode preserves the current distance and exposes the driving pad and signal constraint.
  const beforeManual = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().distance);
  await page.locator('[data-bus-mode="manual"]').click();
  assert((await page.locator('[data-bus="mode"]').textContent()).includes('手动'), 'Manual mode did not activate');
  assert(await page.locator('.manual-pad').isVisible(), 'Manual controls are hidden');
  assert(await page.locator('.signal-option').isVisible(), 'Manual signal constraint is hidden');
  const afterManual = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().distance);
  assert(Math.abs(afterManual - beforeManual) < 0.5, 'Switching to manual moved the bus');
  await page.locator('[data-bus="toggle"]').click();
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setManualInput({ throttle: true }));
  state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(8));
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setManualInput({ throttle: false }));
  assert(state.speedKmh > 0 && state.mode === 'manual', 'Manual throttle did not move the bus');
  const headingBeforeLeft = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().heading);
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setManualInput({ left: true }));
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(2));
  const headingAfterLeft = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().heading);
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setManualInput({ left: false }));
  assert(headingAfterLeft > headingBeforeLeft + 0.01, 'Left input did not increase heading (steering is still inverted)');
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setMode('auto'));
  assert(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().mode) === 'auto', 'Auto mode did not resume');
  // Quality switch is immediate and persisted.
  await page.locator('[data-bus-quality]').selectOption('medium');
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().quality === 'medium', undefined, { timeout: 15000 });
  // Auto stop: advance until a station door opens, then verify the interlock blocks movement.
  await page.locator('[data-bus="reset"]').click();
  await page.locator('[data-bus="toggle"]').click();
  for (let attempt = 0; attempt < 600; attempt++) {
    await page.evaluate(() => window.__CARRICK_BUS_SIM__.advance(1));
    if (await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().doors.state === 'open')) break;
  }
  const docked = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  assert(docked.speedKmh === 0 && docked.doors.interlock && docked.doors.front === 1 && docked.doors.middle === 1, 'Doors opened without a stable stop');
  assert((await page.locator('[data-bus="dock"]').textContent()).includes('停站完成'), 'Missing docking prompt');
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.advance(10));
  assert(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().doors.state === 'closed'), 'Doors did not close');
  if (process.env.CG_EVIDENCE === '1') await page.screenshot({ path: resolve('test-results/bus-sim-follow.png'), fullPage: true });
  await page.locator('[data-bus="reset"]').click();
  state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  assert(state.travelledMeters === 0 && state.currentStop.sequence === 1, 'Reset did not restore the route');
  await page.locator('[data-bus-view="overview"]').click();
  if (process.env.CG_EVIDENCE === '1') await page.screenshot({ path: resolve('test-results/bus-sim-overview.png'), fullPage: true });
  await page.locator('[data-bus-view="follow"]').click();
  await page.locator('[data-bus="toggle"]').click();
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(7200));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().loadedChunks.length > 0, undefined, { timeout: 30000 });
  state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  assert(state.finished && state.currentStop.sequence === 31, 'Bus did not complete all 31 stops');
  assert(state.loadedChunks.length <= 9, 'Loaded chunk set is not bounded');
  assert(state.nextStop === null && state.speedKmh === 0, 'Bus did not stop at the terminus');
  assert(errors.length === 0, `Browser errors: ${errors.join('; ')}`);
  assert(external.length === 0, `Unexpected external requests: ${external.join(', ')}`);
  const receipt = {
    result: 'passed', title: await page.title(), stops: 31, completedDistanceMeters: state.travelledMeters,
    loadedChunks: state.loadedChunks.length, quality: state.quality, doors: state.doors,
    surfaces, guidance: { ribbonVertices: guidance.ribbon.drawRange.count, ring: guidance.ring.visible },
    steering: { leftIncreasedHeading: headingAfterLeft > headingBeforeLeft },
    externalRequests: external.length, browserErrors: errors.length,
  };
  writeFileSync(resolve('test-results/browser.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(JSON.stringify(receipt, null, 2));
} finally {
  await browser.close();
}
