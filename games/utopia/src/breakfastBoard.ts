import type { Simulation } from './simulation.ts'
import { clock } from './math.ts'
import { dispatchTimes, batchClock } from './breakfast.ts'
import { address } from './routines.ts'
import { opened } from './venues.ts'

const link = (key: string, text: string) => '<button data-nav="' + key + '">' + text + '</button>'

export function previewDeparture(w: Simulation) {
  const b = w.breakfast
  if (b.shop && !w.trip.owner && b.day === 1 && !b.serial && b.phase === 'ready')
    return dispatchTimes[b.mode] - 3
}

export function breakfastBoard(w: Simulation) {
  const b = w.breakfast,
    { shop, worker, guest, truck } = b
  const run = b.batch.at(-1)
  const morning = b.batch.find((a) => a.day === b.day && a.pick < 985)
  const shifts = dispatchTimes
    .map(
      (t, i) =>
        '<button data-nav="shift' +
        i +
        '" aria-pressed="' +
        (b.mode === i) +
        '" class="' +
        (b.mode === i ? 'on' : '') +
        '">' +
        ['早班', '常规', '延误'][i] +
        ' · ' +
        clock(t) +
        '</button>',
    )
    .join('')
  const departure = morning
    ? '今日 ' + clock(morning.pick) + ' 已发车，调整从明天生效。'
    : (w.minutes > dispatchTimes[b.mode] ? '本班已过，明天 ' : '今天 ') +
      clock(dispatchTimes[b.mode]) +
      ' 开始装箱。'
  const places = [
    ['生态温室', '中央仓可调拨 ' + Math.floor(w.supply.central()[0]) + ' 份', 'site3'],
    ['冷链车 117', b.status + ' · ' + b.cargo + ' 份', 'c' + truck.id],
    [
      '海风咖啡',
      shop ? (opened(shop, w.minutes) ? '营业中' : '休息中') + ' · ' + b.cold + ' / 22 份' : '等待开店',
      shop ? 'b' + shop.id : '',
    ],
  ]
  const active = b.phase === 'ready' || b.phase === 'crate' ? 0 : b.phase === 'unload' && !b.cargo ? 2 : 1
  const route = places
    .map(
      ([name, detail, cmd], i) =>
        '<button class="' +
        (i === active ? 'current' : '') +
        '" ' +
        (cmd ? 'data-nav="' + cmd + '"' : 'disabled') +
        '><b>' +
        name +
        '</b><small>' +
        detail +
        '</small></button>',
    )
    .join('')
  const history = b.batch
    .slice()
    .reverse()
    .map(
      (a) =>
        '<tr><th scope="row">#' +
        a.id +
        '<small>第 ' +
        a.day +
        ' 天</small></th><td>' +
        clock(a.pick) +
        '<small>' +
        (a.arrive < 0 && !a.truck ? '已报损' : batchClock(a.arrive)) +
        '</small></td><td>' +
        [a.total, a.truck, a.cold, a.served, a.loss].join('</td><td>') +
        '</td></tr>',
    )
    .join('')
  const last = b.lastPaid === -2 ? '你' : w.profiles[b.lastPaid]?.name
  const start = previewDeparture(w)
  return (
    '<div class="bGrid bDual bBreakfast"><article><h3>清晨配送<span class="bBadge">第 ' +
    b.day +
    ' 天</span></h3>' +
    '<div class="bRoute">' +
    route +
    '</div><h4>每日首班</h4><div class="bPills">' +
    shifts +
    '</div><p>' +
    (shop ? departure + '每趟最多 12 份，16:25 冷柜不足 9 份时补送。' : '建造海风咖啡后恢复配送。') +
    '</p><small>到店时间随路况变化。点击上方地点或车辆可跟看。</small>' +
    (start === undefined
      ? ''
      : '<button class="bGo" data-nav="morning">调时到 ' +
        clock(start) +
        '，跟看首班装箱 ›</button><small>会按新时间重排居民行程，库存保持不变。</small>') +
    '</article>' +
    '<article><h3>海风咖啡<span class="bBadge">07:00 – 20:15</span></h3>' +
    (shop ? '<p>' + address(shop) + ' · 到店可点三明治，售罄时仍可点咖啡。</p>' : '') +
    '<div class="bPills">' +
    (shop ? link('inside-shop', '进店点餐') + link('cutSample', '看吧台') : '') +
    (worker ? link('p' + worker.id, '咖啡师 · ' + worker.name) : '') +
    (guest ? link('p' + guest.id, '常客 · ' + guest.name) : '') +
    '</div>' +
    (guest
      ? '<p>' +
        guest.name +
        ' · ' +
        clock(b.morningAt) +
        ' – 09:38　' +
        (b.guestPaid ? '已买到早餐' : w.minutes >= 578 ? '今日错过早餐' : '尚未购餐') +
        '</p>'
      : '') +
    '<small>累计售出 ' +
    b.sold +
    ' 份 · 缺货 ' +
    b.shortage +
    ' 次</small>' +
    (last ? '<p>最近一单　' + clock(b.lastSale) + '　' + last + ' · 批次 #' + b.receipt + '</p>' : '') +
    '</article><article class="bManifest"><h3>鲜食批次' +
    (run ? '<small>先进先出 · 隔日后清点报损</small>' : '') +
    '</h3>' +
    (history
      ? '<table><thead><tr><th>批次</th><th>出库 / 到店</th><th>装箱</th><th>在途</th><th>冷藏</th><th>售出</th><th>损耗</th></tr></thead><tbody>' +
        history +
        '</tbody></table>'
      : '<p>还没有出库记录。首班出库后，在这里追踪每份鲜食的去向。</p>') +
    '</article></div>'
  )
}
