import type { Person, Simulation } from './simulation.ts'
import { capacity, district, type Lot } from './city.ts'
import { numberOf, titleOf } from './designs.ts'
import { address } from './routines.ts'
import { unitCount, unitName } from './units.ts'
import { icon } from './icons.ts'
import { dist } from './math.ts'
import { imageOf, tile } from './thumbs.ts'

const safe = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const stableHint = '稳定生活下，居民年龄不变。可在「偏好设置」切回「持续演进」。'
const season = (q: number) => '第 ' + (Math.floor(q / 4) + 1) + ' 年 · ' + '春夏秋冬'[q % 4]
const button = (cmd: string, label: string, cls = '', disabled = false) =>
  `<button type="button" data-nav="${cmd}" class="${cls}"${disabled ? ' disabled' : ''}>${label}</button>`
const place = (l: Lot) => button('b' + l.id, icon('pin', 16) + safe(address(l)), 'lifeLink')
const occupation = (p: Person) => p.age + ' 岁 · ' + safe(p.job)
const grade = (p: Person) => p.age < 6 ? 0 : p.age < 12 ? 1 : p.age < 18 ? 2 : 3
export const student = (p: Person) => p.age < 18 || p.job === '大学生'
export const schoolOf = (p: Person) => p.age < 18 ? p.school : p.job === '大学生' ? p.work : undefined
export const schoolName = (p: Person) => {
  const school = schoolOf(p)
  return school ? address(school) : p.age < 6 ? '在家成长' : '等待入学'
}

// Keep the colours of the resident's actual outfit, including on a child's birthday.
function portrait(p: Person) {
  const shirt = '#' + p.clothes.toString(16).padStart(6, '0')
  const hair = p.age >= 60 ? '#aab2b2' : ['#633f39', '#263942', '#433139'][p.id % 3]
  const background = ['#fbd8ad', '#b0e0cd', '#f6ccbf', '#badedd'][p.id % 4]
  const child = p.age < 12
  const style = p.age < 3 ? 'M35 21q5-9 10 0q-4-2-10 0'
    : ['M18 39Q10 8 40 10T62 38L51 23Q40 34 24 27Z',
       'M18 40Q9 11 38 9T61 41L54 27L46 29L43 21Q37 33 22 31Z',
       'M18 38Q13 10 40 10T62 38Q54 33 51 28Q32 21 18 38'][p.id % 3]
  return `<svg class="lifeAvatar" viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="40" fill="${background}"/>
    <path d="M11 68Q15 54 40 54T69 68A40 40 0 0 1 11 68" fill="${shirt}"/>
    <path d="M29 55Q40 70 51 55" fill="#fff7e9"/>
    <g transform="translate(0 ${child ? 4 : 0})">
      <path d="M17 36a5 6 0 1 0 2 10h42a5 6 0 1 0 2-10" fill="#efa683"/>
      <rect x="18" y="14" width="44" height="45" rx="21" fill="#ffdbb6"/>
      <path d="${style}" fill="${hair}"/>
      <path d="M30 39v2m20-2v2m-14 7q4 4 8 0" stroke="#51382e" stroke-width="2.4" stroke-linecap="round" fill="none"/>
      <path d="M23 46h4m26 0h4" stroke="#f3a283" stroke-width="3.6" stroke-linecap="round"/>
      ${!child && p.id % 5 === 0 ? '<path d="M22 36h15v6q-7 7-15 0Zm21 0h15v6q-7 7-15 0Zm-6 2h6" fill="none" stroke="#314d55" stroke-width="1.6"/>' : ''}
    </g></svg>`
}
const person = (p: Person, focus: boolean, label?: string) =>
  button((focus ? 'p' : 'life-select-') + p.id,
    portrait(p) + '<strong>' + safe(p.name) + '</strong><small>' + (label ?? occupation(p)) + '</small>' +
      '<span>' + (focus ? '跟随观察' : '查看人生') + ' ›</span>',
    'lifePerson' + (focus ? ' primary' : ''))

export function lifeCard(w: Simulation, p: Person) {
  const r = w.life.get(p.id)
  const exit = w.life.exits.get(p.id)
  const state = r.partner !== undefined && !exit && w.life.exits.has(r.partner) ? '家庭记录' : exit ? exit.away ? '已迁出' : '家庭纪念' : p.age < 18 ? '成长记录' : r.married ? '已婚' : r.partner !== undefined ? '恋爱中' : '单身'
  return `<div class="scInline"><button type="button" data-do="life-${p.id}"><b>家庭人生</b>
    <span>第 ${r.generation} 代 · ${state}</span><b>›</b></button></div>`
}

function progress(labels: string[], current: number) {
  return '<ol class="lifeProgress">' + labels.map((label, i) =>
    `<li${i === current ? ' aria-current="step"' : i < current ? ' class="passed"' : ''}>${label}</li>`,
  ).join('') + '</ol>'
}

function scene(w: Simulation, p: Person, preview: boolean) {
  const life = w.life, r = life.get(p.id)
  const partner = r.partner === undefined ? undefined : w.profiles[r.partner]
  const kids = life.children(p.id)
  const match = !partner ? life.suitor(w, p.id) : undefined
  const arrived = life.arrived.get(p.id)
  const companion = partner ?? match
  const wait = Math.max(0, 2 - life.quarter + r.since)
  const departed = partner && life.exits.get(partner.id)
  const story = departed ? partner.name + '于' + season(departed.at) + (departed.away ? '迁出了晴屿湾。' : '离世。点开头像，回顾共同的时光。')
    : p.age < 18 ? (r.parents.map(i => w.profiles[i]?.name).join('和') + '的孩子，喜欢' + p.hobby + '。')
    : !partner ? (match ? '喜欢' + p.hobby + '的' + p.name + '，遇见了喜欢' + match.hobby + '的' + match.name + '。'
      : p.farm !== undefined ? '在禾风岛照料农田，闲时喜欢' + p.hobby + '。' : '暂时没有合适的对象，可以先专注事业。')
    : w.stable && !r.married ? '两人从' + season(r.since) + '开始交往。'
    : !r.married ? (wait ? '再过 ' + wait + ' 季，若有合适的家，两人将结婚并搬到一起。' : '等两人结束行程并找到可同住的房子，就能结婚。')
    : kids.length ? '孩子' + kids.map(i => w.profiles[i].name + (life.exits.has(i) ? life.exits.get(i)?.away ? '已迁出' : '已离世' : '今年 ' + w.profiles[i].age + ' 岁')).join('、') + '，点选家人可以查看成长记录。'
    : w.stable || Math.max(p.age, partner.age) > 45 ? '从' + season(r.since) + '起，两人一起生活。'
    : wait ? '再过 ' + wait + ' 季，双方满 20 岁并有空床位，就有机会迎来孩子。'
    : '双方 20 至 45 岁、同户有空床位且结束出行后，可以迎来孩子。'
  const arc = departed ? '' : p.age < 18 ? progress(['童年', '小学', '中学', '成年'], grade(p))
    : companion ? progress(['相识', '相恋', '成家', '育儿'], kids.length ? 3 : r.married ? 2 : partner ? 1 : 0) : ''
  return `<article class="lifeScene">
    <div class="lifeControls">
      <button data-nav="life-prev" aria-label="上一位居民">${icon('back',17)}</button>
      ${button('life-featured', '故事主角')}
      <button data-nav="life-next" aria-label="下一位居民">${icon('forward',17)}</button>
      ${button('life-journal', icon('book',16) + '生活手记')}
    </div>
    <div class="lifePair">${person(p,true)}
      ${companion ? `<div class="lifeBond">${icon(partner ? 'heart' : 'sun', 23)}${r.married ? '伴侣' : partner ? '恋人' : '相识'}</div>` + person(companion,false,departed ? departed.away ? '已迁出' : '已离世' : undefined) : ''}
    </div>
    ${arc}
    <div class="lifeIntro"><span>${arrived === undefined ? '' : season(arrived) + ' 迁入晴屿湾。'}${safe(story)}</span>
      ${match ? button('life-meet', icon('heart',16) + '开始交往', 'lifeMeet',preview) : ''}
    </div>
  </article>`
}

function career(w: Simulation, p: Person, preview: boolean) {
  const r = w.life.get(p.id)
  const school = schoolOf(p)
  if (student(p))
    return `<article class="lifeCareer"><h3>${icon('school')}成长与学习</h3>
      <strong>${safe(p.job)}</strong>
      ${school ? place(school) : '<p>' + schoolName(p) + '</p>'}
      <p>${['6 岁进入小学','12 岁升入中学','18 岁开始独立生活','毕业并正式上岗后可以进修'][grade(p)]}。</p></article>`
  const employed = p.work && p.work !== p.home && p.farm === undefined
  const trained = r.trained === w.life.quarter
  const max = r.rank >= 5
  return `<article class="lifeCareer"><h3>${icon('career')}事业
    <small>职级 ${r.rank} / 5</small></h3>
    <strong>${safe(p.job)}</strong>
    ${employed ? place(p.work!) : '<p>' + (p.farm !== undefined ? '禾风岛 · 海风农场' : '正式上岗后可以进修。') + '</p>'}
    <div class="lifeXp"><span>${max ? '最高职级' : '晋升经验'}</span><b>${max ? '已满级' : r.xp + ' / 100'}</b></div>
    <progress value="${max ? 100 : r.xp}" max="100" aria-label="晋升经验"></progress>
    ${button('life-train', max ? '已达最高职级' : trained ? '本季已进修' : '进修 · 经验 +45', 'lifePrimary',preview || !employed || max || trained)}
    <small>每季可进修一次，经验满 100 晋升。</small></article>`
}

function kin(w: Simulation, p: Person) {
  const r = w.life.get(p.id)
  const family = [...(r.partner !== undefined && w.life.exits.has(p.id) ? [r.partner] : []), ...r.parents, ...w.life.children(p.id)].map((id) => {
    const q = w.profiles[id]
    const exit = w.life.exits.get(id)
    return button('life-select-' + id, portrait(q) + '<span><b>' + safe(q.name) +
      '</b><small>' + (id === r.partner ? '伴侣' : r.parents.includes(id) ? '家长' : '子女') + ' · ' + (exit ? exit.away ? '已迁出' : '已离世' : occupation(q)) + '</small></span>' + icon('forward',15),'lifeKin')
  })
  return family.length ? '<div class="lifeRelatives">' + family.join('') + '</div>' : ''
}

function room(w: Simulation, p: Person, l: Lot) {
  const door = unitCount(l)
  const occupied = w.people.filter(q => q.home === l)
  const sharing = occupied.filter(q => q.id % door === p.id % door).length
  return Math.min(4 - sharing, Math.floor(capacity(l) * (l.growth?.fill ?? 1)) - occupied.length)
}

const amount = (n: number) => n.toLocaleString('zh-CN')
const homeSize = 3
function housing(w: Simulation, p: Person, page: number, preview: boolean) {
  const group = w.life.household(w,p.id)
  const current = p.home!
  const wallet = w.money?.account(p.id)
  const rent = p.age >= 18 && p.farm === undefined ? w.money?.quote(w,current).rent : 0
  const account = wallet ? `<div class="lifeWallet">
    <span>个人现金 <b>${amount(wallet.cash)}</b></span>
    <span>上季工资 <b>${amount(wallet.gross)}</b></span>
    <span>当前租金 <b>${amount(rent)} / 季</b></span>
    ${button('tab12','城市经济 ›','lifeLink')}
  </div>` : ''
  const home = p.farm !== undefined ? '禾风岛 · 农舍 ' + (p.farm + 1)
    : button('b' + current.id, '<span class="lifeModel">' + tile(imageOf(current)) + '</span><span>' +
      safe(address(current) + unitName(current,p.id)) + '<small>同户空床 ' + Math.max(0, room(w,p,current)) + ' 个 · 定位住所 ›</small></span>', 'lifeLink')
  let list = ''
  if (page >= 0) {
    const all = w.life.homes(w,p.id)
    const pages = Math.ceil(all.length / homeSize)
    page = Math.max(0,Math.min(page,pages-1))
    const homes = all.slice(page*homeSize,(page+1)*homeSize).map(l => {
      const work = student(p) ? schoolOf(p) : p.work !== p.home ? p.work : undefined
      const length = work ? ' · 距' + (student(p) ? '学校' : '工作地') + '约 ' + Math.round(dist(l,work)) + ' 米' : ''
      const quote = w.money?.quote(w,l)
      return `<div class="lifeChoice">
        <div>${button('b' + l.id, safe(district(l) + ' · ' + titleOf(l) + ' ' + numberOf(l)), 'lifeLink')}
          <small>空床 ${room(w,p,l)} 个${length}</small>
          ${quote ? `<small class="lifeQuote">房价 ${amount(quote.price)} / 套 · 租金 ${amount(quote.rent)} / 成人每季</small>` : ''}</div>
        ${button('life-move-' + l.id,'搬入','lifePrimary',preview)}
      </div>`
    })
    list = `<article id="lifeHomes"><div class="lifeHomeHeader"><small>同行 · ${group.map(id=>safe(w.profiles[id].name)).join('、')}</small>
      ${pages > 1 ? button('life-page-' + (page+1)%pages,'换一批 · ' + (page+1) + ' / ' + pages,'lifeSoft') : ''}</div>
      ${homes.join('') || '<p>暂无合适房源，试试新建独栋住宅。</p>'}
    </article>`
  }
  return `<article class="lifeHome"><h3>${icon('home')}住处与家人<small>第 ${w.life.get(p.id).generation} 代</small></h3>
    ${home}${account}${kin(w,p)}
    ${p.farm === undefined ? button('life-homes', page < 0 ? '选房搬家 · ' + group.length + ' 人' : '收起房源','lifeSoft') : ''}
    </article>${list}`
}

function memory(w: Simulation, p: Person) {
  const life = w.life, exit = life.exits.get(p.id)!
  const heir = w.profiles[exit.heir]
  const next = life.children(p.id).find(id => w.profiles[id]?.home && !life.exits.has(id))
  const arrived = life.arrived.get(p.id)
  return `<article class="lifeScene lifeMemory">
    <div class="lifeControls">${button('life-featured','故事主角')}${button('life-journal','生活手记')}</div>
    ${portrait(p)}<h3>${safe(p.name)} · ${exit.away ? '已迁出' : '家庭纪念'}</h3>
    <p>${arrived === undefined ? '' : season(arrived) + ' 迁入 · '}${season(exit.at)} ${exit.away ? '迁出晴屿湾，离开时' : '离世，享年'} ${p.age} 岁</p>
    <p>在晴屿湾的日子里，${safe(p.name)}喜欢${safe(p.hobby)}。</p>
    ${next === undefined ? '' : button('life-select-'+next, '走近下一代 · '+safe(w.profiles[next].name), 'lifeSoft')}
  </article>
  <article class="lifeCareer"><h3>${exit.away ? '旧日时光' : '家庭传承'}</h3>
    <p>${safe(p.job)} · 第 ${life.get(p.id).generation} 代</p>
    ${exit.away ? '' : '<p>遗产 ' + amount(exit.estate) + '</p>' + (heir ? button('life-select-'+heir.id,'继承人 · '+safe(heir.name)+' ›','lifeLink') : '<p>没有继承人</p>')}
  </article>
  <article class="lifeHome"><h3>${icon('family')}家庭谱系</h3>${kin(w,p) || '<p>暂无亲属记录。</p>'}</article>`
}

const eventIcons: Record<string,string> = { birth:'family', school:'school', career:'career', date:'heart', wedding:'home', move:'pin', study:'book', adult:'people' }
export class LifePanel {
  id = -1
  private notice = ''
  private page = -1
  private city = false
  private limit = 6
  show(w: Simulation, id?: number) {
    this.id = id !== undefined && (w.profiles[id]?.home || w.life.exits.has(id)) ? id : w.life.featured(w)
    this.notice = ''
    this.page = -1
    this.city = false
    this.limit = 6
  }
  action(w: Simulation, cmd: string, persist?: () => boolean) {
    const [, act, n] = cmd.split('-')
    const id = this.id, people = w.people
    const life = w.life
    if (!w.profiles[id]?.home && !life.exits.has(id)) return
    if (act === 'prev' || act === 'next' || act === 'featured' || act === 'select') {
      const step = act === 'prev' ? -1 : 1
      const i = (people.findIndex(p => p.id === id) + step + people.length) % people.length
      this.show(w, act === 'featured' ? life.featured(w) : act === 'select' ? +n : people[i]?.id)
      return 'top'
    }
    if (act === 'history') {
      this.city = !this.city
      this.limit = 6
      return
    }
    if (act === 'more') {
      this.limit += 6
      return
    }
    if (life.exits.has(id) && act !== 'quarter' && act !== 'year') return
    if (act === 'homes' || act === 'page') {
      this.page = act === 'page' ? Number(n) : this.page < 0 ? 0 : -1
      return this.page < 0 ? '' : '#lifeHomes'
    }
    if (!persist) return
    if (act === 'meet') this.notice = life.meet(w,id)
    else if (act === 'train') this.notice = life.train(w,id)
    else if (act === 'move' && this.page >= 0) {
      this.notice = life.move(w,id,Number(n))
      if (w.profiles[id].home?.id === +n) this.page = -1
    } else if (act === 'quarter' || act === 'year') {
      if (w.stable) return
      this.notice = life.advance(w,act === 'year' ? 4 : 1)
    } else return
    if (!persist()) this.notice += ' · 自动保存失败，请导出存档'
    return '#lifeStatus'
  }
  render(w: Simulation, preview: boolean) {
    if (!w.profiles[this.id]?.home && !w.life.exits.has(this.id)) this.show(w)
    const p = w.profiles[this.id]
    if (!p) return '<article>还没有居民。' + (w.stable ? stableHint : '先在城里建造住宅，等第一户人家搬进来。') + '</article>'
    const life = w.life
    const family = new Set([p.id,...life.kin(p.id)])
    const events = life.events.filter(e=>this.city || e.ids.some(id=>family.has(id)))
    const history = events.slice(0,this.limit).map(e => {
      const actor = e.ids.find(id=>w.profiles[id]?.home || life.exits.has(id))
      return `<li>${icon(eventIcons[e.kind] ?? 'book',17)}<time>${season(e.quarter)}</time>
        <span>${safe(e.text)}</span>${this.city && actor !== undefined ? button('life-select-'+actor,'查看','lifeLink') : ''}</li>`
    })
    const status = w.stable ? [preview ? '存档预览' : this.notice, stableHint].filter(Boolean).join(' · ')
      : preview ? '存档预览 · 进入城市后可交往、进修和推进人生。'
      : this.notice || '每天零点换季。快进人生时，城市时钟不变。'
    return `<section class="lifePage" data-resident="${p.id}" data-season="${life.quarter%4}">
      <div class="lifeCalendar">
        <b>${icon('sun',19)}${season(life.quarter)}</b>
        <span id="lifeStatus" role="status">${safe(status)}</span>
        ${button('life-quarter','下一季','lifeSoft',preview || w.stable)}
        ${button('life-year','过一年','lifePrimary',preview || w.stable)}
      </div>
      <div class="lifeGrid">
        ${life.exits.has(p.id) ? memory(w,p) : scene(w,p,preview) + career(w,p,preview) + housing(w,p,this.page,preview)}
        <article id="lifeEvents"><h3>${icon('book')}${this.city?'全城大事':'家庭大事'}
          ${button('life-history',this.city?'只看家人':'查看全城')}</h3>
          <ol>${history.join('')}</ol>
          ${history.length ? '' : '<p>相恋、搬家、入学和晋升都会记录在这里。</p>'}
          ${this.limit < events.length ? button('life-more','更早的记录','lifeSoft') : ''}
        </article>
      </div></section>`
  }
}
