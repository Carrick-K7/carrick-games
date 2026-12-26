import type { Simulation } from './simulation.ts'
import { policyBounds, period, revenue, expense, type PolicyKey, type Period } from './finance.ts'
import { wage, sector } from './wages.ts'
import { address } from './routines.ts'
import { icon } from './icons.ts'
import { retail, unitPrice } from './economy.ts'
const titles = {
  income: '工资税',
  business: '利润税',
  sales: '消费税',
  housing: '住房保障',
  commerce: '产业扶持',
  transit: '交通建设',
  services: '公共服务',
}
const hint = {
  income: '发薪时扣除',
  business: '按正利润计征',
  sales: '零售价内含税',
  housing: '租金补贴和住宅建设',
  commerce: '企业补助和商圈建设',
  transit: '改善各区建设速度',
  services: '教育、医疗和救援',
}
const cash = (n: number) => n.toLocaleString('zh-CN')
const safe = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const when = (q: number) => '第 ' + (1 + Math.floor(q / 4)) + ' 年 · ' + '春夏秋冬'[q % 4]
const btn = (cmd: string, label: string, disabled = false, style = '', aria = '') =>
  `<button type="button" data-nav="eco-${cmd}" class="${style}"${aria ? ' aria-label="' + aria + '"' : ''}${disabled ? ' disabled' : ''}>${label}</button>`
const figure = (label: string, n: number, help = '') =>
  `<div><span>${label}</span><strong>${cash(n)}</strong>${help ? '<small>' + help + '</small>' : ''}</div>`
const stats = (...items: (string | number)[]) =>
  '<div class="ecoStats">' +
  items.map((it, i) => (i % 2 ? '' : figure(String(it), Number(items[i + 1])))).join('') +
  '</div>'
function chart(list: Period[], stable: boolean) {
  if (!list.length) return stable
    ? '<p>尚无市政收支记录。工资、房租和税款将在恢复季度结算后入账。</p>'
    : '<p>按「下一季」发放工资、收取房租并结算税款。这里会逐季记录市政收支。</p>'
  const recent = list.slice(-8),
    max = Math.max(1, ...recent.flatMap((b) => [revenue(b), expense(b)]))
  return `<div class="ecoChart">${recent.map((b) => `<div title="${when(b.quarter - 1)} · 税收 ${cash(revenue(b))} · 支出 ${cash(expense(b))}"><div><i style="height:${(100 * revenue(b)) / max}%"></i><i style="height:${(100 * expense(b)) / max}%"></i></div><span>${Math.ceil(b.quarter / 4)}${'春夏秋冬'[(b.quarter - 1) % 4]}</span></div>`).join('')}</div>`
}
function treasury(w: Simulation, preview: boolean) {
  const m = w.money,
    b = m.last ?? period(),
    delta = revenue(b) - expense(b)
  const rows = (Object.keys(titles) as PolicyKey[]).map((k) => {
    const [min, max] = policyBounds[k],
      v = m.policy[k],
      label = titles[k]
    return `<div class="ecoRule" data-policy="${k}"><div><b>${label}</b><small>${hint[k]}</small></div>
   <span>${cash(b[k])}</span>${btn('down-' + k, '−', preview || v === min, '', '降低' + label)}<b>${v}%</b>${btn('up-' + k, '+', preview || v === max, '', '提高' + label)}</div>`
  })
  return `<div class="ecoGrid"><div><article class="ecoHero">
 <header>${icon('chart', 20)}市政结余 <small>湾元 · ${m.last ? when(b.quarter - 1) + ' 已结算' : '起始资金'}</small></header>
 <div class="ecoCash">${cash(m.balance)} <small>${delta > 0 ? '+' : ''}${cash(delta)}</small></div>
 <div class="ecoTotals"><span>税收 ${cash(revenue(b))}</span><span>支出 ${cash(expense(b))}</span></div>
 ${m.committed ? '<p>已预付扩建款 ' + cash(m.committed) + ' 湾元，下季列入支出。</p>' : ''}
 ${b.capital ? '<p>上季支出含扩建款 ' + cash(b.capital) + ' 湾元。</p>' : ''}
 ${chart(m.history, w.stable)}</article>
 <article><header>${icon('people')}居民生活<small>上季 · 全城</small></header>
 ${stats('工资总额', b.payroll, '消费总额', b.spending, '支付房租', b.rent, '房价中位数', b.medianPrice)}
 <p>本季有 ${w.people.length} 位居民与 ${m.firms.size} 家企业。进入家庭账单查看工资和租金，或为商店调整售价。</p></article></div>
 <article><header>税收<small>上季金额 / 当前税率</small></header>${rows.slice(0, 3).join('')}
 <header>市政预算<small>上季实付 / 预算比例</small></header>${rows.slice(3).join('')}
 <p>每季按常住人口拨款，100% 为标准预算。资金不足时，四项支出按比例缩减。消费税在付款时计提。</p></article></div>`
}
function firm(w: Simulation, id: number, preview: boolean) {
  const l = w.jobs.find((l) => l.id === id) ?? w.jobs[0]
  if (!l) return '<article>建起商铺、写字楼后，就可以经营企业了。</article>'
  const m = w.money,
    f = m.firms.get(l.id)!,
    list = w.jobs,
    idx = list.indexOf(l)
  return `<div class="ecoGrid"><article data-firm="${l.id}">
 <header>${icon('build')}${safe(address(l))}<small>${idx + 1} / ${list.length}</small></header>
 <div class="ecoActions">${btn('prev', '上一家')}${btn('shop', '下一家商店')}${btn('next', '下一家')}</div>
 ${w.era?.active ? '<p>行业订单指数 ' + Math.round(w.era.industries.multiplier(l) * 100) + ' · 订单和工资随景气变动</p>' : ''}
 <p>${sector(l)} · ${f.level} 级 · ${f.staff} 人在职${f.losses ? ' · 连亏 ' + f.losses + ' 季' : ''}</p>
 ${stats('营运现金', f.cash, '上季利润', f.profit, '营业收入', f.sales, '工资支出', f.payroll, '进货与经营', f.cost, '税款', f.tax, '产业补助', f.grants, '上季零售量', f.units)}
 <button data-nav="b${l.id}">${icon('pin', 16)}前往企业</button></article>
 <article><header>经营策略<small>${w.stable ? '恢复结算后生效' : '选择后即时生效'}</small></header>
 ${['薄利多销', '稳健经营', '精品路线'].map((s, i) => btn('mode-' + i, `<b>${s}</b> ${retail(l) ? unitPrice[i] + ' 湾元 / 件 · ' : ''}${['低成本，批量备货', '平衡成本与订单', '高成本，争取大单'][i]}`, preview, 'ecoPick' + (f.mode === i ? ' chosen' : ''))).join('')}
 <p>${retail(l) ? '库存 ' + f.stock + ' 件，本季已售 ' + f.orders + ' 件。居民会比较距离、售价和门店等级。' : '员工、经营策略和市场需求决定每季订单。'} 盈利充足可升级，连续亏损会降级。</p>
 ${
   f.staff
     ? '<header>在职居民<small>查看个人账单</small></header><div class="ecoStaff">' +
       w.people
         .filter((p) => p.work === l && wage(w, p))
         .map((p) => btn('person-' + p.id, safe(p.name)))
         .join('') +
       '</div>'
     : ''
 }</article></div>`
}
function household(w: Simulation, id: number) {
  const p = w.profiles[id]
  if (!p?.home) return '<article>等待第一户居民入住。</article>'
  const a = w.money.account(id),
    q = w.money.quote(w, p.home),
    group = w.life.kin(id)
  return `<div class="ecoGrid"><article><header>${icon('people')}${safe(p.name)}<small>${safe(p.job)} · ${p.age} 岁</small></header>
 <div class="ecoActions">${btn('prev', '上一位')}${btn('next', '下一位')}<button data-nav="tab11">家庭人生</button></div>
 ${stats('个人现金', a.cash, '本季消费', a.purchases, '上季工资', a.gross, '工资税', a.tax, '上季消费', a.spent, '住房补贴', a.aid, '实付房租', a.rent, '累计欠租', a.arrears)}
 <p>按当前职级及出勤，本季预计工资 ${cash(wage(w, p))} 湾元。</p>
 ${p.work && w.money.firms.has(p.work.id) && wage(w, p) ? btn('employer-' + p.work.id, '工作单位 · ' + safe(address(p.work)), false, 'ecoPick') : ''}</article>
 <article><header>${icon('home')}${safe(address(p.home))}</header>
 ${p.farm === undefined ? stats('户型估价', q.price, '每人季租', q.rent, '生活便利度', q.access, '入住率 %', q.demand) : '<p>自营农场，免租居住。</p>'}
 <p>房价会随周边就业、商业、交通和入住率变动。未成年人免租。成年后，欠租顺延至下一季。</p>
 ${group
   .filter((i) => i !== id && w.profiles[i]?.home)
   .map((i) =>
     btn(
       'person-' + i,
       safe(w.profiles[i].name) + ' · 现金 ' + cash(w.money.account(i).cash),
       false,
       'ecoPick',
     ),
   )
   .join('')}</article></div>`
}
export class EconomyPanel {
  id = -1
  private firm = -1
  private page = 'city'
  private notice = ''
  show(w: Simulation, id?: number) {
    this.id = id !== undefined && w.profiles[id]?.home ? id : w.life.featured(w)
    this.firm =
      w.jobs.find((l) => retail(l) && w.money.firms.get(l.id)?.staff)?.id ??
      w.jobs.find(retail)?.id ??
      w.jobs[0]?.id ??
      -1
    this.page = 'city'
    this.notice = ''
  }
  action(w: Simulation, cmd: string, persist?: () => boolean): 'top' | '' | undefined {
    const [, act, n] = cmd.split('-'),
      m = w.money
    this.notice = ''
    if (['city', 'firm', 'home'].includes(act)) {
      this.page = act
      return 'top'
    }
    if (act === 'person' && w.profiles[+n]?.home) {
      this.page = 'home'
      this.id = +n
      return 'top'
    }
    if (act === 'employer' && m.firms.has(+n)) {
      this.firm = +n
      this.page = 'firm'
      return 'top'
    }
    if (['prev', 'next', 'shop'].includes(act)) {
      const which = this.page === 'firm',
        list = which ? w.jobs : w.people
      const i = list.findIndex((l) => l.id === (which ? this.firm : this.id)),
        step = act === 'prev' ? -1 : 1
      for (let j = 1; j <= list.length; j++) {
        const idx = (i + j * step + list.length) % list.length
        if (which) {
          if (act === 'shop' && !retail(w.jobs[idx])) continue
          this.firm = list[idx].id
        } else this.id = list[idx].id
        break
      }
      return 'top'
    }
    if (!persist) return
    const k = n as PolicyKey
    if ((act === 'up' || act === 'down') && Object.hasOwn(policyBounds, k)) {
      const [min, max] = policyBounds[k],
        step = max === 150 ? 10 : 1
      const value = Math.min(max, Math.max(min, m.policy[k] + step * (act === 'up' ? 1 : -1)))
      if (!m.set(k, value)) return
      this.notice = titles[k] + '已调整至 ' + value + '%'
    } else if (act === 'mode' && this.page === 'firm' && m.manage(this.firm, +n))
      this.notice = '已更新企业经营策略'
    else if (!w.stable && (act === 'quarter' || act === 'year')) this.notice = w.life.advance(w, act === 'year' ? 4 : 1)
    else return
    if (!persist()) this.notice += ' · 自动保存失败，请导出存档'
    return ''
  }
  render(w: Simulation, preview: boolean) {
    if (!w.profiles[this.id]?.home) this.id = w.life.featured(w)
    if (!w.money.firms.has(this.firm)) this.firm = w.jobs[0]?.id ?? -1
    const status = w.stable
      ? [preview ? '存档预览' : this.notice, '稳定生活下暂停季度结算。可在「偏好设置」切回「持续演进」。'].filter(Boolean).join(' · ')
      : preview ? '存档预览 · 进入城市后可调整经济政策。'
      : this.notice || '每天零点自动结算。快进季节也会推进居民人生。'
    return `<section class="ecoPage" data-quarter="${w.money.quarter}">
  <div class="ecoTabs">${['city', 'firm', 'home'].map((s, i) => btn(s, ['市政收支', '企业经营', '家庭账单'][i], false, this.page === s ? 'chosen' : '')).join('')}
  <b>${when(w.life.quarter)}</b>${btn('quarter', '下一季', preview || w.stable)}${btn('year', '过一年', preview || w.stable)}</div>
  <div class="ecoNote" role="status">${safe(status)}</div>
  ${this.page === 'city' ? treasury(w, preview) : this.page === 'firm' ? firm(w, this.firm, preview) : household(w, this.id)}</section>`
  }
}
