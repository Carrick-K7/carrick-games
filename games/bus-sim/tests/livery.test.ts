import { describe, expect, it } from 'vitest';
import { buildK8Bus } from '../src/bus-model';

/**
 * 0.4.12: the bus livery is part of the release identity (line name on the front/rear LED,
 * side decal and plate). Quality rebuilds used to drop it and silently rebrand every line
 * as M288; this guards the built model, not just a stored field.
 */
describe('K8 bus livery', () => {
  it('records the requested line on the built model', () => {
    const model = buildK8Bus('low', {
      lineName: 'M584',
      destination: '科学馆地铁公交接驳站',
      sideFrom: '观景路中',
      sideTo: '科学馆',
      plate: 'M584',
    });
    expect(model.root.userData.livery).toEqual({
      lineName: 'M584',
      destination: '科学馆地铁公交接驳站',
      sideFrom: '观景路中',
      sideTo: '科学馆',
      plate: 'M584',
    });
  });

  it('defaults to the M288 livery when no line is passed', () => {
    const model = buildK8Bus('low');
    expect(model.root.userData.livery.lineName).toBe('M288');
    expect(model.root.userData.livery.destination).toBeNull();
    expect(model.root.userData.livery.plate).toBe('M288');
  });

  it('keeps the livery across a quality rebuild through buildK8Bus', () => {
    // Scene.setQuality passes the saved livery into buildK8Bus; both qualities must agree.
    const high = buildK8Bus('high', { lineName: 'M198', destination: '上海宾馆西2' });
    const low = buildK8Bus('low', { lineName: 'M198', destination: '上海宾馆西2' });
    expect(high.root.userData.livery).toEqual(low.root.userData.livery);
    expect(high.root.userData.livery.lineName).toBe('M198');
  });
});
