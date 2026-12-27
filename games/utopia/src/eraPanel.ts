import type { Simulation } from './simulation.ts'
import { sector, sectorNames } from './industries.ts'
import { charters, type Census } from './era.ts'
import { blueprintMap } from './eraArt.ts'
import { district } from './city.ts'

const label = (q: number) => '第 ' + (1 + Math.floor(q / 4)) + ' 年 · ' + '春夏秋冬'[q % 4]
const fmt = (n: number) => n.toLocaleString('zh-CN')
const act = (cmd: string, title: string, disabled = false, cls = '') =>
  `<button type="button" class="${cls}" data-nav="era-${cmd}"${disabled ? ' disabled' : ''}>${title}</button>`
function chart(rows: Census[], stable: boolean, industry = false) {
  if (rows.length < 2) return '<div class="eraEmpty">' + (stable ? '尚无两期记录可供比较' : '推进一季，在这里查看变化') + '</div>'
  const all = rows.map((r) => r.people)
  const lo = industry ? 60 : Math.max(0, Math.min(...all) - 10),
    hi = industry ? 140 : Math.max(...all) + 10
  const line = (index: number) =>
    rows
      .map((r, i) => {
        const v = industry ? r.levels[index] : r.people
        return (
          (i ? 'L' : 'M') +
          ((336 * i) / (rows.length - 1) + 2).toFixed(2) +
          ' ' +
          (88 - (82 * (v - lo)) / (hi - lo)).toFixed(2)
        )
      })
      .join('')
  const paths = (industry ? ['#02786c', '#c46625', '#7954a0'] : ['#087561'])
    .map(
      (color, i) =>
        `<path fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" d="${line(i)}"/>`,
    )
    .join('')
  return `<figure class="eraPlot"><svg viewBox="0 0 340 96" role="img" aria-label="${industry ? '三个产业景气指数' : '常住人口'}变化">
 <path fill="none" stroke="#ceddd8" stroke-dasharray="4 3" d="M0 6H340M0 47H340M0 88H340"/>${paths}</svg>
 <figcaption><span>${label(rows[0].quarter)}</span><b>${lo} – ${hi}</b><span>${label(rows.at(-1)!.quarter)}</span></figcaption></figure>`
}

function family(w: Simulation) {
  if (!w.people.length) return '<p>建好第一座住宅，迎接居民。</p>'
  const l = w.life
  const youngest = w.people.reduce((best, p) => {
    const a = l.get(p.id),
      b = l.get(best.id)
    return a.generation > b.generation || (a.generation === b.generation && p.age < best.age) ? p : best
  })
  const branch = [youngest.id]
  for (let i = 0; i < 5; i++) {
    const parents = l.get(branch[0]).parents
    if (!parents.length) break
    const a = l.get(parents[0]),
      b = l.get(parents[1])
    branch.unshift(parents[a.generation >= b.generation ? 0 : 1])
  }
  const kin = branch
    .map((id) => {
      const p = w.profiles[id],
        e = l.exits.get(id)
      return act(
        'person-' + id,
        `<small>第 ${l.get(id).generation} 代</small><strong>${p.name}</strong><span>${e ? (e.away ? '迁出' : '享年 ' + p.age) : p.age + ' 岁'}</span>`,
      )
    })
    .join('')
  const last = [...l.exits.values()].reverse().find((e) => e.heir >= 0)
  return `<div class="eraFamily">${kin}</div>
 <p>${last ? act('person-' + last.id, w.profiles[last.heir].name + ' 继承了 ' + w.profiles[last.id].name + ' 的 ' + fmt(last.estate) + ' 湾元 ›') : '点选家人，查看成长足迹与亲属。'}</p>`
}

export class EraPanel {
  message = ''
  action(w: Simulation, cmd: string, save: () => boolean, expand?: (build: boolean) => string) {
    if (w.stable) return
    const era = w.era
    if (cmd === 'era-open') {
      if (era.active) return
      era.begin(w)
      this.message = '城市年鉴已开启。每个城市日结束时自动推进一季。'
    } else if (!era.active) return
    else if (cmd === 'era-build' || cmd === 'era-land') {
      if (!expand) return
      this.message = expand(cmd === 'era-build')
    } else if (/^era-focus-([012]|all)$/.test(cmd)) {
      const id = cmd.endsWith('all') ? -1 : Number(cmd.at(-1))
      era.industries.focus = id
      this.message = (id < 0 ? '均衡发展' : '重点扶持' + sectorNames[id]) + ' · 下季订单和工资将随之变化'
    } else if (/^era-time-(1|4|20|40)$/.test(cmd)) {
      const seasons = Number(cmd.slice(9))
      const start = w.life.quarter,
        before = w.people.length
      w.life.advance(w, seasons)
      const rows = era.history.filter((r) => r.quarter > start)
      const change = w.people.length - before
      this.message = rows.length
        ? `过去 ${seasons} 季 · 常住人口变化 ${change > 0 ? '+' : ''}${change} · ${rows.reduce((n, r) => n + r.born, 0)} 人出生 · ${rows.reduce((n, r) => n + r.movedIn, 0)} 人迁入`
        : '已经到达年历边界'
    } else return
    if (!save()) this.message += ' · 未能保存，请导出城市文件'
  }
  render(w: Simulation, preview: boolean) {
    const { stage, active, industries, history } = w.era
    const next = charters[stage],
      balance = w.money.balance
    const readOnly = preview || w.stable
    const disabled = readOnly || !active
    const status = w.stable
      ? (preview ? '存档预览 · ' : '') + '稳定生活下暂停城市演化和扩建。可在「偏好设置」切回「持续演进」。'
      : preview ? '进入城市后可以扩建、调整产业和推进年份。'
      : this.message || (active
        ? '推进年历会结算人口、家庭和财政。街道施工与车流按城市时钟运行。'
        : '开启年鉴后，居民会迁入、迁出，也会离世并留下遗产。建议先另存城市，随时可在偏好设置切到稳定生活。')
    const last = history.at(-1)
    const open = charters
      .slice(0, stage)
      .map((c, i) => {
        const n = w.lots.filter((l) => district(l) === c.name).length
        return act('visit-' + (i + 1), c.name + ' · ' + n + ' 个地块 ↗', preview)
      })
      .join('')
    const firms = sectorNames
      .map((name, i) => {
        const sites = w.jobs.filter((l) => sector(l) === i)
        const workers = sites.reduce((s, l) => s + (w.money.firms.get(l.id)?.staff ?? 0), 0)
        const value = industries.levels[i]
        return act(
          'focus-' + i,
          `<b>${name}</b><span>${workers} 人 · ${sites.length} 家</span><strong>${value} ${value > 110 ? '旺盛' : value < 90 ? '低迷' : '平稳'}</strong>`,
          disabled,
          industries.focus === i ? 'chosen' : '',
        )
      })
      .join('')
    return `<section class="eraPage">
    <header class="eraTop"><div><strong>晴屿湾年鉴</strong><span>${label(w.life.quarter)}</span></div>
     <div class="eraButtons">${
       active
         ? [
             ['1', '下一季'],
             ['4', '过一年'],
             ['20', '五年'],
             ['40', '十年'],
           ]
             .map(([n, t]) => act('time-' + n, t, readOnly, n === '4' ? 'chosen' : ''))
             .join('')
         : act('open', '开启城市演化', readOnly, 'chosen')
     }</div>
    </header>
    <p class="eraNotice" role="status">${status}</p>
    <div class="eraGrid">
     <article class="eraLand"><h3>海湾扩建 <small>结余 ${fmt(balance)} 湾元</small></h3>
       <div class="eraMap">${blueprintMap(w)}</div>
       ${
         next
           ? `<h4>${next.name} · 增加 ${fmt(next.area)} m²</h4>
       <p>${fmt(next.cost)} 湾元，永久扩建。可配建街区或只开辟土地。${!w.stable && next.cost > balance ? '资金不足，可先积累税收。' : ''}</p>
       <div class="eraButtons">${act('build', '扩建并铺街', disabled || balance < next.cost, 'chosen')}${act('land', '仅扩建空地', disabled || balance < next.cost)}</div>`
           : '<p>两岸均已开放。按 L 为新街区铺路、划地。</p>'
       }
       <div class="eraButtons">${open}</div>
     </article>
     <article><h3>常住人口 <small>${history.length > 1 ? '最近 ' + history.length + ' 期' : '当前'}</small></h3>
       <div class="eraNumber">${fmt(w.people.length)} <small>人 · ${w.people.filter((p) => p.work && p.work !== p.home && p.age >= 18 && p.job !== '大学生').length} 人就业</small></div>
       ${chart(history, w.stable)}<div class="eraCounts">${['出生', '迁入', '迁出', '离世'].map((s, i) => `<span>${s}<b>${last ? [last.born, last.movedIn, last.movedOut, last.passed][i] : 0}</b></span>`).join('')}</div>
       <p>新增住宅提供空房，岗位、税率和公共服务影响居民去留。人数还会随安置情况变化。</p>
     </article>
     <article><h3>产业景气 <small>基准 100</small></h3>
       <div class="eraSectors">${firms}</div>
       ${chart(history, w.stable, true)}
       <div class="eraButtons">${act('focus-all', '均衡发展', disabled, industries.focus < 0 ? 'chosen' : '')}<button data-nav="tab12">企业账本 ›</button></div>
       <p>${w.stable ? '产业景气保持不变，已选的扶持方向会保留。' : '点选一个行业优先分配订单，其他行业会让出份额。景气变化也会影响工资。'}</p>
     </article>
     <article class="eraLineage"><h3>家族足迹 <small>从新一代追溯 · 最多六代</small></h3>${family(w)}</article>
    </div></section>`
  }
}
