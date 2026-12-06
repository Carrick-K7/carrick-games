import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildK8Bus, K8_PLATE } from '../src/bus-model';

/**
 * 0.4.12: the bus livery is part of the release identity (line name on the front/rear LED and
 * the side decal). Quality rebuilds used to drop it and silently rebrand every line as M288;
 * this guards the built model, not just a stored field.
 *
 * 0.9.x: the plate is a fixed fabricated number (K8_PLATE, 粤B + 5 位数字 + D), never the line
 * name, so switching lines cannot repaint the registration.
 */
describe('K8 bus livery', () => {
  it('records the requested line on the built model', () => {
    const model = buildK8Bus('low', {
      lineName: 'M584',
      destination: '科学馆地铁公交接驳站',
      sideFrom: '观景路中',
      sideTo: '科学馆',
    });
    expect(model.root.userData.livery).toEqual({
      lineName: 'M584',
      destination: '科学馆地铁公交接驳站',
      sideFrom: '观景路中',
      sideTo: '科学馆',
      plate: K8_PLATE,
    });
  });

  it('defaults to the M288 livery and the fabricated plate when no line is passed', () => {
    const model = buildK8Bus('low');
    expect(model.root.userData.livery.lineName).toBe('M288');
    expect(model.root.userData.livery.destination).toBeNull();
    expect(model.root.userData.livery.plate).toBe(K8_PLATE);
    // 大型新能源汽车号牌序号：5 位数字 + 末位 D（编的号段，不对应真实车辆）。
    expect(K8_PLATE).toMatch(/^\d{5}D$/);
  });

  it('keeps the plate independent of the line', () => {
    const m288 = buildK8Bus('low');
    const m198 = buildK8Bus('low', { lineName: 'M198', destination: '上海宾馆西2' });
    expect(m198.root.userData.livery.plate).toBe(m288.root.userData.livery.plate);
    expect(m198.root.userData.livery.lineName).toBe('M198');
  });

  it('still honours an explicit plate override', () => {
    const model = buildK8Bus('low', { lineName: 'M584', plate: '12345D' });
    expect(model.root.userData.livery.plate).toBe('12345D');
  });

  it('keeps the livery across a quality rebuild through buildK8Bus', () => {
    // Scene.setQuality passes the saved livery into buildK8Bus; both qualities must agree.
    const high = buildK8Bus('high', { lineName: 'M198', destination: '上海宾馆西2' });
    const low = buildK8Bus('low', { lineName: 'M198', destination: '上海宾馆西2' });
    expect(high.root.userData.livery).toEqual(low.root.userData.livery);
    expect(high.root.userData.livery.lineName).toBe('M198');
  });
  it('carries no maker or operator mark on the body (Phase 2-5 无商标涂装)', () => {
    // 车身贴花的文字只有两类来源：textPlane 的字面量与模板串。厂标 / 企业名一旦被加回来，这里就会红。
    const source = readFileSync(new URL('../src/bus-model.ts', import.meta.url), 'utf8');
    const texts = [...source.matchAll(/textPlane\(\s*(?:'([^']*)'|`([^`]*)`)/g)].map(match => match[1] ?? match[2]);
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(text, `decal text: ${text}`).not.toMatch(/BYD|比亚迪|西部公汽/);
  });
});
