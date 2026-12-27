import type { HolidayBasket, HolidayHud } from './villaHolidayTypes.js';
import { BITE_WINDOW, CAST_SECONDS, GRILL_SECONDS, REEL_SECONDS, leisureDish, selectedFood,
  type LeisureFood, type VillaLeisureState } from './villaLeisure.js';

const foodNames: Record<LeisureFood, [string, string]> = {
  fish: ['香草烤鱼', 'Herb fish'], vegetables: ['田园蔬菜串', 'Garden skewers'],
  fruit: ['蜜烤果片', 'Honeyed fruit'], bread: ['黄油面包', 'Buttered rolls'], meals: ['露台烤拼盘', 'Terrace picnic'],
};

export function leisureHud(s: VillaLeisureState, zh: boolean, basket: HolidayBasket): HolidayHud {
  const spot = s.spot, t = (a: string, b: string) => zh ? a : b;
  if (!spot) return { title: '', detail: '' };
  const phase = s.phase;
  const steer = { prev: t('向左', 'Left'), next: t('向右', 'Right') };
  if (spot.kind === 'pool') {
    const r = s.raft;
    return {
      title: t('泳池 · 随波漂浮', 'Pool · Drift'),
      detail: r.anchored ? t('停在这里看云', 'Moored under the clouds') : t('前后左右划水，两侧转向', 'Paddle to move and turn to look around'),
      ...steer, primary: t('划一下', 'Paddle'), secondary: r.anchored ? t('松开', 'Drift') : t('停靠', 'Moor'),
      extra: r.overview ? t('躺下', 'Recline') : t('俯看', 'Look down'),
    };
  }
  if (spot.kind === 'grill' || spot.kind === 'meadow') {
    const grill = spot.kind === 'grill';
    const title = grill ? t(['露台 · 西炉', '露台 · 中炉', '露台 · 北炉'][spot.id], ['West grill', 'Centre grill', 'North grill'][spot.id]) :
      t('南岸 · 草甸野餐', 'Meadow picnic');
    const food = selectedFood(s, basket);
    const name = !grill && food === 'fruit' ? t('鲜切果盘', 'Fresh fruit') :
      !grill && food === 'vegetables' ? t('田园沙拉', 'Garden salad') : foodNames[leisureDish(s, food)][zh ? 0 : 1];
    const detail = food === 'bread' ? name : name + ' × ' + basket[food];
    const choice = basket.fruit + basket.vegetables + (grill ? basket.fish : basket.meals) > 0
      ? { prev: t('上一道', 'Previous'), next: t('下一道', 'Next') } : {};
    const note = t('面包随时有，果蔬来自庄园', 'There is always bread. Pick produce in the garden.');
    if (grill) {
      if (phase === 'served') return {
        title, detail: t(name + '已装盘', name + ' is plated'), primary: t('再选一道', 'Choose again'),
        note: t('带到草甸野餐 · ' + basket.meals + ' 份', 'Picnic dishes · ' + basket.meals),
      };
      if (basket.meals >= 99) return { title, detail: t('餐篮已满 · 先去草甸享用', 'Full basket · Have a picnic first') };
      if (phase === 'menu') return { title, detail, ...choice, note, primary: t('放上烤炉', 'Start grill') };
      const first = phase === 'first', ready = s.age >= GRILL_SECONDS;
      const primary = first ? t('翻面', 'Flip') : t('装盘', 'Plate');
      return { title, detail: name + (first ? t(' · 正面', ' · Side 1') : t(' · 反面', ' · Side 2')),
        value: Math.min(1, s.age / GRILL_SECONDS), primary: ready ? primary : undefined, secondary: t('取回', 'Take back'),
        note: ready ? t('焦香正好', 'Golden and ready') : t('等烤纹变深', 'Wait for the grill marks') };
    }
    if (phase === 'taste') return { title, detail: t('尝一口', 'A bite in the sun') };
    const secondary = s.relax ? t('坐起来', 'Sit up') : t('看云', 'Watch clouds');
    if (phase === 'eaten') return { title, detail: t('慢慢享用', 'A quiet moment'), primary: t('再选一道', 'Choose again'), secondary };
    return { title, detail, ...choice, secondary, primary: t('品尝', 'Taste'),
      note: basket.fish ? t('鲜鱼带到屋顶烤熟再来', 'Grill your catch on the roof first') : note };
  }
  const title = spot.kind === 'stream' ? t('北溪 · 溪钓', 'North stream') : t('南塘 · 垂钓', 'South pond');
  const cancel = t('收竿', 'Retrieve'), release = t('放生', 'Release');
  if (phase === 'cast') return { title, detail: t('鱼线飞出', 'Casting'), secondary: cancel, value: s.age / CAST_SECONDS };
  if (phase === 'wait') return { title, detail: t('等浮标下沉', 'Watch for the float to dip'), primary: t('提竿', 'Hook'), secondary: cancel,
    note: t('水面起圈时再提竿', 'Lift when the rings spread') };
  if (phase === 'bite') return { title, detail: t('鱼咬钩了', 'A bite!'), primary: t('提竿', 'Hook'), secondary: cancel,
    value: 1 - s.age / BITE_WINDOW };
  if (phase === 'reel') return { title, detail: t('顺着鱼线往回收', 'Bring the fish in') + ' · ' + s.pulls + '/3',
    primary: s.pulls < 3 ? t('收线', 'Reel') : undefined, secondary: release, value: s.reeled,
    note: s.pulls < 3 ? Math.max(0, Math.ceil(REEL_SECONDS - s.age)) + t(' 秒', ' s') : undefined };
  const again = t('再抛一次', 'Cast again');
  if (phase === 'caught') return { title, detail: t('鲜鱼入篮', 'Catch in the basket') + ' × ' + basket.fish,
    primary: again, secondary: release, note: t('可以带到屋顶烧烤', 'Take it to a rooftop grill') };
  const aim = s.aim === 0 ? t('正前方', 'Ahead') : t(s.aim < 0 ? '左侧' : '右侧', s.aim < 0 ? 'Left ' : 'Right ') + Math.abs(s.aim);
  return { title, detail: phase === 'missed' ? t('鱼游走了', 'The fish slipped away') :
    phase === 'released' ? t('鱼儿回到了水里', 'Back in the water') : aim,
    ...steer, primary: phase === 'ready' ? t('抛竿', 'Cast') : again,
    note: basket.fish >= 99 ? t('鱼篮已满，钓到会放生', 'Full basket · Catch and release') : t('左右选落点，浮标下沉再提竿', 'Aim left or right. Hook as the float dips.') };
}
