import metadata from '../package.json' with { type: 'json' }
import { socialCard } from './social.ts'
import { lifeCard, schoolName, schoolOf, student } from './lifePanel.ts'
import { play } from './pets.ts'
import { cycleArea } from './cycleArt.ts'
import { inside } from './map.ts'
import { bridges } from './bridges.ts'
import { onLink, worksOutline } from './places.ts'
import { reports } from './civic.ts'
import { Board } from './board.ts'
import { navigate } from './navigation.ts'
import { operator, vehicleTask } from './distribution.ts'
import { robotName } from './works.ts'
import { duty } from './supply.ts'
import { marine } from './leisure.ts'
import { stops } from './northLine.ts'
import { sectionHTML, switcher, tickSection } from './sectionPanel.ts'
import { planTools, refreshPlanning, tickPlanning } from './planningPanel.ts'
import { trafficTools, refreshTraffic, tickTraffic, trafficAction, walkNewBridge } from './trafficPanel.ts'
import { hasSection, roomsOf } from './sectionRooms.ts'
import { sites, isSite, siteKeys } from './quarters.ts'
import { street } from './interiors.ts'
import { size } from './city.ts'
import { tile, imageOf } from './thumbs.ts'
import { address, diary, remoteWork } from './routines.ts'
import { driveMap } from './driveMap.ts'
import { finishes } from './coupe.ts'
import { garages, slotCount } from './parking.ts'
import type { Activity } from './rides.ts'
import { portCalls } from './water.ts'
import { flightAt } from './flights.ts'
import { Catalog } from './catalog.ts'
import { isCoffee, titleOf, designCount, design, numberOf } from './designs.ts'
import { built, capacity, type Zone } from './city.ts'
import { potential, status, zoneTitles, zoning } from './growth.ts'
import { sales, hoursText, opened } from './venues.ts'
import { dwelling, unitName, unitCount } from './units.ts'
import { room } from './interiors.ts'
import { arm, isSlip, through } from './express.ts'
import { type Car } from './simulation.ts'
import { dist } from './math.ts'
import { postcard } from './postcard.ts'
import { icon, logo } from './icons.ts'
import { Game, type Tool } from './game.ts'
import { isLot, viewpoints } from './camera.ts'
import { civicKinds, plans, population, district, type Kind, type Lot } from './city.ts'
import { clock, pi } from './math.ts'
import { type Person } from './simulation.ts'
import { read, parse, weatherNames, download, encode } from './save.ts'
const by = (s: string) => document.getElementById(s)!
const areaName = (p: { x: number; z: number }) =>
  cycleArea(p)
    ? '海上循环站'
    : p.x >= 276 && (onLink(p) || inside(p, worksOutline))
      ? '澄光智造岛'
      : district(p)
const btn = (key: string, title: string, symbol = '', cls = '') =>
  `<button type="button" data-do="${key}" title="${title}" class="${cls}">${symbol ? icon(symbol) : ''}${title}</button>`
const ib = (key: string, title: string, symbol = key) =>
  `<button type="button" data-do="${key}" title="${title}" aria-label="${title}" class="icon">${icon(symbol)}</button>`
const sep = '<i class="sep"></i>'
const header = (title: string, act = 'close') =>
  `<header class="bet"><h3>${title}</h3>${ib(act, '关闭', 'close')}</header>`
const fields = (pairs: (string | number)[][]) =>
  '<div class="fields">' +
  pairs.map(([k, v]) => `<div class="field"><span>${k}</span><b>${v}</b></div>`).join('') +
  '</div>'
const tabs = (arr: string[], selected: number, cmd: string) =>
  '<div class="tabs">' +
  arr.map((n, i) => btn(cmd + '-' + i, n, '', selected === i ? 'active' : '')).join('') +
  '</div>'
const lifeMode = (stable: boolean) =>
  `<h4 class="bet">生活模式<small>随城市保存</small></h4>
   <button type="button" data-do="lifeMode" role="switch" aria-label="稳定生活" aria-checked="${stable}" aria-describedby="modeHint">
     <span>持续演进</span><i></i><span>稳定生活</span>
   </button>
   <p id="modeHint">${stable
     ? '居民照常生活，年龄、家庭和收支不再自动变化。工地暂停施工，仍可手动建造。'
     : '每天午夜推进一季，居民成长，城市结算收支。切到稳定生活，日常作息仍会继续。'}</p>`
const n = (value: number) => value.toLocaleString('zh-CN')
const toolNames: Record<Exclude<Tool, 'traffic'>, string> = {
  browse: '浏览',
  build: '建造',
  plan: '筑路',
  move: '移动',
  remove: '拆除',
}
const roadEditor = (tool: Tool) => tool === 'plan' || tool === 'traffic'
const act = (s: string) => document.querySelector<HTMLButtonElement>('[data-do="' + s + '"]')!
function miniature(kind: Kind) {
  const colors: Record<Kind, string> = {
    library: '#387585',
    campus: '#a95b40',
    lab: '#3f9a9e',
    market: '#c6753d',
    lake: '#55a18c',
    marina: '#4186a5',
    depot: '#698393',
    clinic: '#db6458',
    hospital: '#0e9580',
    police: '#3564b5',
    fire: '#d8543f',
    school: '#dd9c32',
    spire: '#367a90',
    twin: '#3b8f8d',
    tower: '#5881ab',
    villa: '#d6764a',
    flats: '#d3a174',
    shop: '#cd7050',
    park: '#68a773',
    garden: '#398e71',
    needle: '#ea6c42',
    wheel: '#dd7456',
    bikes: '#4a89a0',
    mall: '#de9761',
    shell: '#75a5c3',
    hotel: '#917eae',
  }
  const c = colors[kind]
  let shape = ''
  const add = (x: number, y: number, w: number, h: number, color = c) => {
    shape +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      w +
      '" height="' +
      h +
      '" rx="1.5" fill="' +
      color +
      '"/><rect x="' +
      (x + w * 0.69) +
      '" y="' +
      y +
      '" width="' +
      w * 0.31 +
      '" height="' +
      h +
      '" fill="#15394c" opacity=".24"/>'
    for (let i = y + 3; i < y + h - 2; i += 4)
      shape +=
        '<path d="M' +
        (x + 2) +
        ' ' +
        i +
        'h' +
        (w * 0.63 - 2) +
        '" stroke="#fff" stroke-width="1.7" opacity=".82"/>'
  }
  if (kind === 'wheel')
    shape =
      '<path d="M16 37l8-19 8 19M6 19h36M24 2v34M12 7l24 24M12 31L36 7" stroke="#719195"/><circle cx="24" cy="19" r="16" fill="none" stroke-width="3" stroke="' +
      c +
      '"/><circle cx="24" cy="19" r="4" fill="' +
      c +
      '"/>'
  else if (kind === 'needle')
    shape =
      '<path d="M16 38L24 4l8 34M24 36V1" stroke="' +
      c +
      '" stroke-width="2"/><circle cx="24" cy="15" r="7" fill="' +
      c +
      '"/><path d="M17 15h14" stroke="#fff" stroke-width="2"/>'
  else if (kind === 'park' || kind === 'garden') {
    shape =
      '<ellipse cx="23" cy="34" rx="20" ry="6" fill="#8fc882"/><ellipse cx="26" cy="33" rx="9" ry="4" fill="#71cfda"/>'
    for (let i of [12, 24, 35])
      shape +=
        '<rect x="' +
        (i - 1) +
        '" y="20" width="2" height="14" fill="#9b7552"/><circle cx="' +
        i +
        '" cy="' +
        (i === 24 ? 14 : 22) +
        '" r="8.5" fill="' +
        (i === 24 ? c : '#7dbd6a') +
        '"/>'
  } else if (kind === 'shell')
    shape =
      '<ellipse cx="24" cy="34" rx="19" ry="4" fill="#6a9aac"/><path d="M10 34L4 14Q25 17 26 34L18 5Q34 9 33 34L32 10L44 31Z" stroke="#759ca7" fill="#e7f5f4"/>'
  else if (kind === 'twin') {
    add(9, 7, 12, 30)
    add(27, 3, 12, 34)
    add(9, 13, 30, 6)
  } else if (kind === 'spire') {
    add(14, 16, 21, 22)
    add(17, 8, 15, 12)
    add(20, 2, 10, 11)
  } else if (kind === 'flats') {
    add(6, 15, 17, 22, '#edc596')
    add(24, 15, 17, 22, '#daab83')
    shape +=
      '<path d="M4 16L14 6L24 16L33 6L43 16Z" fill="' +
      c +
      '"/><path d="M11 37v-8h5v8M29 37v-8h5v8" fill="#745141"/>'
  } else if (kind === 'villa' || kind === 'shop' || kind === 'bikes') {
    add(9, 19, 31, 18, '#e4b686')
    shape +=
      '<path d="M5 21l18-13 20 13Z" fill="' +
      c +
      '"/><rect x="21" y="27" width="6" height="10" fill="#795543"/>'
  } else {
    add(9, 15, 17, 22, '#9eb9ba')
    add(20, 5, 19, 32)
  }
  return (
    '<svg width="43" height="43" viewBox="0 0 48 42"><ellipse cx="24" cy="37" rx="20" ry="3.5" fill="#cfdfdc"/>' +
    shape +
    '</svg>'
  )
}
export class Interface {
  board: Board
  catalog: Catalog
  fixedName = ''
  private lastAlert = 0
  panel = ''
  censusPage = 0
  censusFilter = ''
  censusHome = 0
  census() {
    const w = this.g.world
    const list = w.people.filter(
      (p) =>
        (!this.censusHome || p.home?.id === this.censusHome) &&
        (
          p.name +
          p.job +
          p.hobby +
          this.address(p) +
          (student(p) ? schoolName(p) : p.work ? address(p.work) : '') +
          (p.gate ? '北河线' + stops[p.gate.station].name : '') +
          p.dest +
          p.action
        ).includes(this.censusFilter),
    )
    const pages = Math.max(1, Math.ceil(list.length / 10))
    this.censusPage = Math.min(Math.max(this.censusPage, 0), pages - 1)
    const start = this.censusPage * 10
    const rows = list
      .slice(start, start + 10)
      .map(
        (p) =>
          '<button class="tenant" data-do="person-' +
          p.id +
          '"><span><strong>' +
          p.name +
          '</strong>　' +
          p.job +
          '<small>' +
          this.address(p) + (schoolOf(p) ? ' · 就读于' + schoolName(p) : '') +
          '</small></span><i id="live' +
          p.id +
          '">' +
          p.action +
          '</i></button>',
      )
      .join('')
    by('censusList').innerHTML =
      (rows || '<p>没有找到匹配的居民</p>') +
      '<div class="bet">' +
      btn('prevpage', '上一页', '', 'ghost') +
      '<small>' +
      (this.censusPage + 1) +
      ' / ' +
      pages +
      ' · ' +
      list.length +
      ' 人</small>' +
      btn('nextpage', '下一页', '', 'ghost') +
      '</div>'
  }
  address(p: Person) {
    return p.farm !== undefined
      ? '禾风岛 · ' + (p.farm + 1) + ' 号农舍'
      : p.home
        ? address(p.home) + unitName(p.home, p.id)
        : '等待迁入'
  }
  toast = 0
  speed = 1
  lastTick = 0
  lastAction = ''
  hidden = false
  streetHint = -1
  constructor(public g: Game) {
    by('ui').innerHTML = `
   <div id="brand" class="glass"><button data-do="files" title="城市与存档">${logo}<span><b>Carrick Utopia</b><small>晴屿湾</small></span>${icon('down', 14)}</button>${sep}<button id="population" data-do="data" title="城市简报">${icon('people')}<span id="pop"></span></button></div>
   <div id="weather" class="glass"><button id="sky" data-do="time" title="时间与天气"><span class="row" id="condition"></span><span id="clock"></span>${icon('down', 14)}</button>${sep}${ib('pause', '暂停 / 继续 · 空格')}<button id="speed" title="切换速度" data-do="speed">1×</button></div>
   <div id="utilities" class="glass">${ib('sound', '声音与音乐', 'mute')}${ib('photo', '保存无界面照片 · P', 'camera')}${ib('gear', '偏好设置与操作')}</div>
   <div id="vertical" class="glass"><button data-do="north" title="正北朝上" class="icon"><svg id="needle" width="30" height="30" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="none" stroke="#afc5c5"/><path d="M11 17L16 4l5 13-5-2z" fill="#e66b4b"/><path d="M11 17l5-2 5 2-5 11z" fill="#54938b"/></svg></button>${ib('home', '回到全景 · Home')}${sep}${ib('plus', '拉近')}${ib('minus', '拉远')}${sep}
   <button type="button" data-do="traffic" title="交通管理 · J" aria-keyshortcuts="J">${icon('traffic')}交通</button>${ib('hide', '隐藏界面 · H')}</div>
   <canvas id="driveMap" width="360" height="338" aria-label="车头朝上 · 蓝色 P 为最近停车场入口" hidden></canvas>
   <div id="guide"></div><div id="streetbar" class="glass"></div>
   <nav id="dock" class="glass">${(Object.entries(toolNames) as [Tool, string][]).map(([v, s]) => btn(v, s, v)).join('')}${btn('grow', '规划', 'grow')}${sep}${btn('explore', '漫游', 'walk')}${btn('tour', '巡游', 'tour')}${btn('catalog', '建筑', 'catalog')}${btn('board', '看板', 'chart')}</nav>
   <div id="cityBoard" hidden></div><div id="waterControls" hidden></div>
   <dialog id="atlas" aria-labelledby="atlasTitle"></dialog><div id="fixedTitle" class="glass" hidden></div>
   <div id="shelf" class="window"></div><div id="toolbar" class="glass"></div>
   <section id="planEditor" class="glass editPanel" aria-label="潮汐新城筑路" hidden></section>
   <section id="trafficEditor" class="glass editPanel" aria-label="交通管理" hidden></section>
   <div id="details" class="window"></div><div id="panel" class="window"></div>
   <section id="cutPanel" aria-label="室内剖视" hidden></section>
   <div id="follow"></div><div id="mark" hidden></div><div id="notice"></div>
   <input type="file" accept=".json,application/json" hidden id="file"/>
  `
    this.board = new Board(
      by('cityBoard'),
      () => g.world,
      (key) => {
        this.panel = ''
        navigate(g, key, (k) => this.action(k))
      },
      false,
      () => {
        const saved = g.save()
        this.refresh()
        return saved
      },
    )
    this.board.expandCity = build => g.expandCity(build)
    this.board.visitDistrict = stage => {
      this.panel = ''
      g.mode('browse')
      g.visitDistrict(stage)
    }
    this.board.commitCivic = (lots) => {
      g.mode('browse')
      g.commit(lots)
    }
    this.catalog = new Catalog(by('atlas') as HTMLDialogElement, (record) => {
      this.panel = ''
      if (record.lot) {
        this.fixedName = ''
        g.follow(record.lot)
      } else if (record.facility) {
        g.mode('browse')
        const { x, z, span, y, pitch, yaw, name } = record.facility
        g.camera.stop()
        g.camera.goal = { x, z, y, d: span, pitch, yaw }
        this.fixedName = name
        this.refresh()
      }
    })
    by('ui').onclick = (e) => {
      let b = (e.target as Element).closest('button')
      if (b && b.dataset.do) this.action(b.dataset.do)
    }
    by('file').onchange = async (e) => {
      const input = e.target as HTMLInputElement,
        f = input.files?.[0]
      input.value = ''
      if (!f) return
      try {
        const state = parse(await f.text())
        g.save('backup')
        this.panel = ''
        g.load(state)
        this.note('已载入存档')
      } catch (e) {
        this.note(e instanceof SyntaxError ? '无法识别文件格式' : (e as Error).message)
      }
    }
    g.showStation = (i) => this.action('riverstop-' + i)
    g.notify = (s, ms) => this.note(s, ms)
    g.change = () => this.refresh()
    g.tick = () => this.tick()
    this.bind()
    this.refresh()
    if (g.qualityHint && !location.search.includes('qa'))
      this.note('检测到软件渲染，建议在浏览器中开启硬件加速', 6000)
  }
  note(s: string, ms = 2350) {
    clearTimeout(this.toast)
    by('notice').textContent = s
    this.toast = window.setTimeout(() => (by('notice').textContent = ''), ms)
  }
  updatePanel() {
    const g = this.g,
      w = g.world,
      d = g.display,
      p = by('panel')
    p.className = 'window ' + this.panel
    if (!this.panel) {
      p.innerHTML = ''
      return
    }
    let html = ''
    if (this.panel === 'time') {
      html =
        header('时间与天气') +
        `<div class="bet"><b class="big" id="displayTime">${clock(w.minutes)}</b>${btn('lock', w.locked ? '已锁定时刻' : '锁定时刻', '', w.locked ? 'active' : 'ghost')}</div>
   <input id="range" type="range" min="0" max="1439" value="${Math.floor(w.minutes)}" aria-label="设置时刻">
   <div class="row">${['清晨', '正午', '黄昏', '夜景'].map((s, i) => btn('hour-' + [399, 750, 1064, 1215][i], s, '', 'ghost')).join('')}</div>
   <h4>天气　${btn('autoWeather', w.supply.state.random ? '随机天气 · 已开启' : '开启随机天气', 'cloud', w.supply.state.random ? 'active' : 'ghost')}</h4><p id="wxHint"></p>${tabs(weatherNames, w.weather, 'weather')}
   <h4>城市速度</h4>${tabs(['暂停', '1×', '2×', '4×'], [0, 1, 2, 4].indexOf(w.speed), 'rate')}
   <p>锁定时刻后，市民和交通仍会继续活动。</p>` +
        lifeMode(w.stable)
    } else if (this.panel === 'explore') {
      const coffee = w.lots.some(isCoffee)
      const books = w.lots.some((l) => l.kind === 'library')
      html =
        header('漫游晴屿湾') +
        '<div class="lineMenu"><b>湾岸自驾</b><span>' + Math.floor(w.coupe.distance) + ' m · 泊车 ' + w.coupe.parks + ' 次</span><div class="row">' +
        btn('coupe', w.coupe.owned ? '回到我的车' : '自由驾驶 · N', 'car', 'cta') +
        btn('paint', '换色 · '+['赤橙','薄荷','明黄','海蓝','莓紫'][finishes.indexOf(w.coupe.color)], '', 'ghost') +
        '</div><small>选择停车场调车 · P 自动出入库</small><div class="row">' +
        garages.map((g,i) => btn('coupe-'+i,g.name,'','ghost')).join('')+'</div></div>' +
        '<div class="row lifeEntry">' +
        btn('board-7', '南湾乐园与近海', 'pin', 'cta') +
        btn('board-5', '澄光机器人', 'layers', 'ghost') +
        btn('board-10', '生活手记与小狗', 'heart', 'ghost') +
        btn('life', '家庭人生', 'family', 'ghost') +
        '</div>' +
        '<div class="row gap">' +
        btn('goto-site0', '自动化工厂', '', 'ghost') +
        btn('goto-site1', '云端休息室', '', 'ghost') +
        btn('board-6', '能源站', '', 'ghost') +
        '</div>' +
        '<div class="lineMenu"><b>北河线</b><span>白石溪至中环</span><div class="row">' +
        btn('commute-450', '早高峰 07:30', '', 'cta') +
        btn('commute-1080', '晚高峰 18:00', '', 'ghost') +
        '</div><small>中环站 · 从站台经站厅到滨河步道</small><div class="row">' +
        btn('stationWalk-8', '扶梯出站', '', 'ghost') +
        btn('stationWalk-9', '直梯出站', '', 'ghost') +
        '</div></div>' +
        '<div class="precincts">' +
        siteKeys
          .map((k) => {
            const a = w.lots.find((l) => l.kind === k)
            return a
              ? '<button data-do="district-' +
                  a.id +
                  '"><i>' +
                  tile(imageOf(a)) +
                  '</i><span>' +
                  sites[k].title +
                  '<small>' +
                  sites[k].district +
                  '</small></span></button>'
              : ''
          })
          .join('') +
        '</div>' +
        '<div class="row">' +
        btn('walk', '就地步行', 'walk', 'cta') +
        btn('drive', '附近驾车', 'car', 'ghost') +
        '</div>' +
        '<h4>室内生活</h4>' +
        (w.lots.some(hasSection)
          ? '<div class="row gap">' + btn('cutSample', '2.5D 室内剖视', 'layers', 'cta') + '</div>'
          : '') +
        '<div class="row">' +
        (coffee
          ? btn('inside-shop', '海风咖啡', '', 'ghost') +
            btn('staff', '跟随咖啡师', '', 'ghost') +
            btn('board-8', '早餐配送', '', 'ghost')
          : '') +
        (books ? btn('inside-library', '图书馆', '', 'ghost') : '') +
        '</div><div class="row gap">' +
        (['villa', 'flats', 'clinic'] as Kind[])
          .map((k, i) =>
            w.lots.some((l) => l.kind === k && room(l))
              ? btn('inside-' + k, ['独栋', '联排', '诊所'][i], '', 'ghost')
              : '',
          )
          .join('') +
        '</div>' +
        '<div class="row gap">' +
        btn('board-13','公共服务 · 集章 '+w.coupe.stamps.length+'/4','','ghost') +
        civicKinds.map((k, i) => w.lots.some((l) => l.kind === k && room(l))
          ? btn('inside-' + k, ['医院', '消防站', '警局', '学校'][i], '', 'ghost') : '').join('') +
        '</div><div class="row gap">' +
        btn('journey', w.trip.owner ? '继续跟随旅客' : '空港之旅', 'train', 'ghost') +
        btn('hall', '候机大厅', '', 'ghost') +
        '</div>' +
        '<h4>北郊与河谷</h4><div class="row">' +
        btn('view-26', '北郊全景', '', 'ghost') +
        btn('view-27', '联排别墅', '', 'ghost') +
        btn('view-28', '独栋花园', '', 'ghost') +
        '</div><div class="row gap">' +
        btn('garage-0', '珊瑚湾停车场', 'car', 'ghost') +
        btn('garage-2', '晴川里停车场', '', 'ghost') +
        '</div>' +
        '<h4>南湾乐园</h4><div class="row">' +
        btn('play-bumper', '碰碰车', 'car', 'cta') +
        btn('play-horses', '旋转木马', '', 'ghost') +
        btn('view-19', '沙滩', '', 'ghost') +
        '</div><div class="row gap">' +
        btn('play-coaster', '过山车', '', 'ghost') +
        btn('play-wheel', '摩天轮', '', 'ghost') +
        btn('play-ship', '海盗船', '', 'ghost') +
        btn('play-swing', '飞椅', '', 'ghost') +
        '</div><div class="row gap">' +
        btn('play-dive', '浮潜', '', 'cta') +
        btn('play-ski', '摩托艇', '', 'ghost') +
        btn('play-surf', '冲浪', '', 'ghost') +
        '</div>' +
        '<h4>栖霞山与禾风岛</h4><div class="row">' +
        btn('play-climb', '登山', 'walk', 'ghost') +
        btn('play-lift', '乘缆车', '', 'ghost') +
        btn('view-18', '远眺雪岭', '', 'ghost') +
        '</div><div class="row gap">' +
        btn('view-16', '禾风岛', '', 'ghost') +
        btn('play-ferry', '乘渡轮', '', 'ghost') +
        btn('farmer', '跟随岛民', '', 'ghost') +
        '</div>' +
        '<div class="row gap">' +
        btn('view-22', '全城鸟瞰', '', 'ghost') +
        btn('view-20', '空港轻轨', '', 'ghost') +
        btn('view-17', '栖霞山', '', 'ghost') +
        '</div>' +
        '<h4>滨海取景</h4><div class="row">' +
        btn('view-14', '月湾弧桥', '', 'ghost') +
        btn('view-15', '青岚环岛', '', 'ghost') +
        '</div><div class="row gap">' +
        btn('view-9', '中环天际线', '', 'ghost') +
        btn('view-10', '临海栈桥', '', 'ghost') +
        '</div><div class="row gap">' +
        btn('view-11', '镜水河道', '', 'ghost') +
        btn('view-13', '西港林岛', '', 'ghost') +
        '</div>' +
        '<h4>空港岛</h4><div class="row">' +
        btn('view-5', '空港全景', '', 'ghost') +
        btn('view-12', '廊桥机位', '', 'ghost') +
        '</div>' +
        '<div class="row gap">' +
        btn('airshow', '跟看起降', 'tour', 'cta') +
        btn('shuttle', '接驳巴士', 'car', 'ghost') +
        '</div>' +
        '<h4>人行天桥</h4><div class="row">' +
        btn('overpass-0', '步行过中环', 'walk', 'ghost') +
        btn('overpass-1', '青岚南接线', 'walk', 'ghost') +
        btn('overpass-2', '北桥快速路', 'walk', 'ghost') +
        '</div><div class="row gap">' +
        btn('planTraffic', '交通管理', 'traffic', 'ghost') +
        (w.mobility.bridges.length || w.mobility.rapid.length
          ? btn('trafficWalk', '走上新区天桥', 'walk', 'cta')
          : '') +
        '</div><p>快速路禁止横穿。靠近直梯，面朝想去的方向按 E 过街。</p>' +
        '<h4>北湾新区</h4><div class="row">' +
        btn('view-6', '青岚立交', 'layers', 'ghost') +
        btn('ride', '开上快速路', 'car', 'ghost') +
        '</div>' +
        '<div class="row gap">' +
        btn('view-7', '鹭洲新城', '', 'ghost') +
        btn('view-8', '松涛里', '', 'ghost') +
        '</div>' +
        '<p>在街上按住鼠标拖动环顾，走到门前按 E 入内。也可以点选车辆，接管驾驶。</p>'
    } else if (this.panel === 'grow') {
      html =
        header('街区规划') +
        '<div class="bet"><b>自然生长</b>' +
        (w.stable
          ? '<button data-do="growth" disabled>已暂停</button>'
          : btn('growth', w.growth ? '已开启' : '已暂停', '', w.growth ? 'active' : 'ghost')) +
        '</div>' +
        (w.stable
          ? '<p>稳定生活期间可以划地。请在偏好设置中切回持续演进，再按原设置施工。</p>'
          : '<p>选好用途，点击一块空地。工地会逐步建成，等居民或商户迁入后，发展条件好的楼房会加盖新楼层。</p>') +
        '<div class="zones">' +
        (Object.keys(zoning) as Zone[])
          .map(
            (key) =>
              '<button data-do="zone-' +
              key +
              '">' +
              miniature(zoning[key]) +
              '<span><b>' +
              zoneTitles[key] +
              '</b><small>' +
              {
                home: '联排住宅 · 靠近公园和工作地',
                business: '街铺 · 需要周边客流',
                office: '写字楼 · 需要居民和交通',
              }[key] +
              '</small>' +
              icon('plus', 17) +
              '</span></button>',
          )
          .join('') +
        '</div><h4>城市进度</h4><div class="stats"><div>规划与施工<b id="planned"></b></div><div>已投入使用<b id="opened"></b></div></div>' +
        '<div class="row gap">' +
        (w.lots.some((l) => l.growth) ? btn('project', '查看发展地块', 'pin', 'ghost') : '') +
        btn('kind-library', '建图书馆', '', 'ghost') +
        btn('kind-clinic', '建诊所', '', 'ghost') +
        '</div>'
    } else if (this.panel === 'gear') {
      html =
        header('偏好设置') +
        lifeMode(w.stable) +
        '<h4>画质</h4>' +
        tabs(['流畅', '均衡', '精致'], d.level, 'level') +
        '<h4>镜头与声音</h4><div class="row">' +
        btn('dof', '微缩景深', '', d.fx.dof.value ? 'active' : 'ghost') +
        btn('toggleSound', '环境音', '', g.sound.playing ? 'active' : 'ghost') +
        btn('music', '钢琴曲', '', g.sound.music ? 'active' : 'ghost') +
        '</div>' +
        '<h4>精选机位</h4><div class="spots">' +
        viewpoints.map((v, i) => btn('view-' + i, v.name, '', 'ghost')).join('') +
        '</div>' +
        (w.lots.some(isCoffee)
          ? '<div class="row" style="margin-top:6px">' + btn('seat', '去海风咖啡坐坐', '', 'cta') + '</div>'
          : '') +
        '<h4>视角</h4><div class="row">' +
        btn('iso', '等角俯视', 'layers', 'ghost') +
        btn('full', '全屏', 'full', 'ghost') +
        '</div>' +
        '<h4>性能 · 144 FPS 目标</h4><p>1080p 高画质 · 每帧预算 6.94 毫秒</p><div id="perf" class="sub"></div><div class="row">' +
        btn('bench', '当前视角 15 秒', '', 'ghost') +
        btn('testRoute', '1080p 四景巡测', '', 'ghost') +
        '</div><div class="sub" id="benchText"></div><div class="sub" id="gpuName"></div>' +
        fields([
          ['平移', '左键拖动 / WASD'],
          ['旋转与俯仰', '按住右键拖动'],
          ['缩放', '滚轮'],
          ['旋转建筑', 'R'],
          ['筑路 / 取消起点', 'L / Esc'],
          ['交通管理 / 切换工具', 'J / 1–5'],
          ['自由驾驶 / 泊车 / 切换视角', 'N / P / V'],
          ['转向 / 倒车 / 急停 / 下车','AD / S / Shift / F'],
          ['家庭人生', 'K'],
          ['城市经济', 'Y'],
          ['公共服务', 'U'],
          ['城市演化', 'O'],
          ['建筑总览', 'G'],
          ['撤销 / 重做', 'Ctrl + Z / Y'],
          ['隐藏 / 显示界面', 'H'],
          ['步行 / 快走', 'WASD / Shift'],
          ['进门或出门', 'E'],
          ['上车、下车或入座', 'F'],
          ['加速 / 刹车 / 巡航', 'W / S / Q'],
          ['左转 / 直行 / 右转', 'A / ↑ / D'],
          ['选择匝道', 'R'],
          ['返回', 'Esc'],
        ]) +
        '<div class="sub">Carrick Utopia　V' +
        metadata.version +
        '</div>'
    } else if (this.panel === 'files') {
      const manual = read('manual'),
        bk = read('backup')
      html =
        header('Carrick Utopia') +
        '<div class="bayquote">晴屿湾 <span>·</span> V' +
        metadata.version +
        '<br><small>从山间的第一班车，到海湾的最后一盏灯</small></div>' +
        '<div class="row gap">' +
        btn('postcard', '保存当前画面为明信片', 'camera', 'ghost') +
        '</div><h4>城市存档</h4>' +
        '<p>每 15 秒和编辑后自动保存。浏览器可能会按文件路径分别保存进度，迁移前可导出备份。</p>' +
        '<div class="list">' +
        btn('save', '保存到手动存档', 'save') +
        (manual ? btn('restore', '读取手动存档 · ' + clock(manual.time)) : '') +
        '<div class="row">' +
        btn('export', '导出存档') +
        btn('import', '导入存档') +
        '</div></div><div class="row gap">' +
        btn('menu', '保存并返回开始页', 'home', 'ghost') +
        '</div>' +
        (bk ? btn('backup', '返回上次备份', 'undo', 'ghost') : '')
    } else if (this.panel === 'census') {
      html =
        header('居民名册') +
        '<input id="tenantSearch" type="search" placeholder="姓名、职业、住址、学校或工作地" aria-label="查找居民" autocomplete="off"><div id="censusList"></div>'
    } else if (this.panel === 'data') {
      html =
        header('城市运行') +
        btn('board', '打开全城看板', 'chart', 'cta') +
        `<div class="stats">${[
          ['常住人口', '<span id="dataPop">' + n(w.people.length) + '</span>'],
          ['已建地块', '<span id="dataBuilt">' + w.lots.filter(built).length + '</span>'],
          ['户外居民', '<span id="outdoor"></span>'],
          ['停放车辆 / 车位', '<span id="parkingCount"></span>'],
        ]
          .map(([i, j]) => '<div>' + i + '<b>' + j + '</b></div>')
          .join('')}</div>
    <div class="row lifeEntry">${btn('catalog', '建筑总览', 'catalog', 'ghost')}${btn('census', '居民名册', 'people', 'ghost')}${btn('life', '家庭人生', 'family', 'ghost')}</div>
    <div class="row gap">${btn('board-14', '城市演化 · 扩建与世代 · O', 'grow', 'ghost')}</div>
    <div class="row gap">${btn('economy', '城市经济 · Y', 'chart', 'ghost')}${btn('board-13', '公共服务 · U', 'heart', 'ghost')}</div>
    <h4 class="bet">中环通勤 <b id="cbdJobs"></b></h4>
    <div class="jobs"><div>北郊通勤<b id="workers"></b></div><div>乘车中<b id="ontrain"></b></div><div>已到岗<b id="working"></b></div></div>
    <div class="row gap">${btn('commute', '跟随通勤者', 'people', 'ghost')}${btn('train-3', '跟随北河线', 'train', 'ghost')}</div>
    <div class="bet"><span id="delivered"></span>${btn('courier', '跟随货车', '', 'ghost')}</div>
    <h4 class="bet">正在行驶的车辆 <b id="flow"></b></h4><div class="meter"><i id="meter"></i></div>
    <h4>跟随观察</h4><div class="row">${btn('trace-car', '车辆', 'car', 'ghost')}${btn('trace-person', '居民', 'people', 'ghost')}${btn('trace-train', '列车', 'train', 'ghost')}</div>
    <h4>停车场 · 已停放 / 车位</h4>${garages.map((p, i) => '<div class="bet"><span>' + p.name + '　<b id="garage' + i + '"></b></span>' + btn('garage-' + i, '定位', 'pin', 'ghost') + '</div>').join('')}
    <h4>晴屿轻轨 · 空港环线与北河线</h4><div class="stationList">${stops.map((s) => btn('riverstop-' + s.index, s.name.replace(/站$/, ''))).join('')}</div><div id="trains"></div>
    <h4>海上运输与对外航线</h4>
    <div class="bet"><span id="recycle"></span>${btn('goto-cycle0', '循环站', '', 'ghost')}</div>
    <div class="bet"><span id="flight0"></span>${btn('airshow', '跟看起降', '', 'ghost')}</div>
    <div class="bet"><span id="flight1"></span>${btn('view-5', '空港全景', '', 'ghost')}</div>
    <div class="bet"><span id="freight"></span>${btn('view-23', '西港码头', '', 'ghost')}</div>
    <div class="bet"><span id="river"></span>${btn('view-24', '河口航道', '', 'ghost')}</div>
    <h4>收藏的居民</h4>${g.stars.size ? [...g.stars].map((i) => btn('person-' + i, w.profiles[i].name, 'heart', 'ghost')).join(' ') : '<p>点击街上的居民，可查看去向并收藏。</p>'}
    <div class="sub">人口按入住名册统计，含禾风岛居民。点击姓名可以跟随。</div>`
    }
    p.innerHTML = html
    if (this.panel === 'census') {
      const input = by('tenantSearch') as HTMLInputElement
      input.value = this.censusFilter
      input.oninput = () => {
        this.censusHome = 0
        this.censusFilter = input.value.trim()
        this.censusPage = 0
        this.census()
      }
      this.census()
    }
    if (this.panel === 'time') by('range').onchange = () => w.setTime(w.minutes)
    if (this.panel === 'time')
      by('range').oninput = (e) => {
        w.minutes = Number((e.target as HTMLInputElement).value)
        this.tick(true)
      }
  }
  inspect() {
    const g = this.g,
      o = g.selected,
      p = by('details')
    if (!o || this.panel) {
      p.innerHTML = ''
      return
    }
    if (isLot(o)) {
      p.innerHTML =
        header(titleOf(o) + ' · ' + numberOf(o), 'dismiss') +
        (hasSection(o) ? switcher(false) : '') +
        (o.growth ? '<div id="projectInfo" data-built="' + built(o) + '"></div>' : '') +
        fields([
          ['所在街区', district(o)],
          ...(o.growth ? [['规划用途', zoneTitles[o.growth.zone]] as [string, string]] : []),
          ['建筑高度', '<span id="height"></span>'],
          [
            capacity(o) ? '入住 / 容量' : o.kind === 'campus' ? '师生人数' : '工作人数',
            '<span id="occupied"></span>',
          ],
        ]) +
        (isSite(o.kind)
          ? '<p>' +
            sites[o.kind].detail +
            '</p><div class="row gap">' +
            btn('stroll', '实地散步', 'walk', 'cta') +
            btn('tenantjob', '跟随一人', 'people', 'ghost') +
            '</div>'
          : '') +
        '<div class="design-row">' +
        btn('catalog', '建筑总览', 'catalog', 'ghost') +
        (built(o) && designCount(o.kind) > 1
          ? btn('restyle', o.kind === 'shop' ? '更换店铺' : '更换款式', 'spin', 'ghost')
          : '') +
        '</div>' +
        (capacity(o)
          ? '<div class="row gap">' + btn('household-' + o.id, '查看住户', 'people', 'ghost') + '</div>'
          : '') +
        (room(o)
          ? '<div class="row gap">' +
            (unitCount(o) > 1
              ? Array.from({ length: unitCount(o) }, (_, j) =>
                  btn('inside-' + j, '进入 ' + String.fromCharCode(65 + j) + ' 户', '', 'ghost'),
                ).join('')
              : btn('inside', '进入' + titleOf(o), 'walk', 'cta')) +
            '</div>'
          : '') +
        (isCoffee(o)
          ? '<div class="row" style="margin-bottom:7px">' +
            btn('seat', '坐到露台上', '', 'cta') +
            btn('board-8', '早餐配送', '', 'ghost') +
            '</div>'
          : '') +
        '<div class="row">' +
        btn('locate', '近看', 'follow', 'cta') +
        (isSite(o.kind)
          ? ''
          : btn('relocate', '移动', 'move', 'ghost') + btn('rotate', '旋转', 'spin', 'ghost')) +
        '</div><div class="row">' +
        btn('bulldoze', '拆除建筑', 'remove', 'warn') +
        '</div>'
    } else {
      const a = o as Person,
        res = o.type === 'person',
        f = g.camera.following === o

      let ps: (string | number)[][] = res
        ? [
            ['年龄与身份', '<span id="residentRole"></span>'],
            ['爱好', a.hobby],
            ['住所', '<button class="placeLink" data-do="visitHome" id="lives" title="定位住宅"></button>'],
            [
              '<span id="residentPlace"></span>',
              '<button class="placeLink" data-do="visitWork" id="works"></button>',
            ],
          ]
        : []
      if (res && a.gate) ps.push(['通勤线路', '北河线 · ' + stops[a.gate.station].name])
      ps.push(['当前状态', '<span id="activity"></span>'], ['目的地', '<span id="destination"></span>'])
      if (o.type === 'car') {
        ps.push(['驾驶者', '<span id="operator"></span>'])
        if ((o as Car).ev)
          ps.push(['车队状态', '<span id="dispatch"></span>'], ['电量', '<span id="charge"></span>'])
      }
      if (!res) ps.push(['当前时速', '<span id="velocity"></span>'])
      p.innerHTML =
        header(o.name, 'dismiss') +
        fields(ps) +
        (o.type === 'car' ? '<div id="vehicleDetails"></div>' : res ? '<div id="rideLinks"></div>' : '') +
        (res ? '<h4>最近行踪</h4><div id="diary"></div><p id="forth"></p>' : '') +
        (o.type === 'car'
          ? (o as Car).response
            ? '<div class="row gap">' + btn('board-13', '查看出勤与现场', 'heart', 'ghost') + '</div>'
            : (o as Car).delivery
            ? '<div class="row gap">' + btn('board-8', '排班与鲜食批次', '', 'ghost') + '</div>'
            : (o as Car).ev
              ? '<div class="row gap">' +
                btn('board-3', '查看车队', 'car', 'ghost') +
                btn('hail', '跟看接送', 'people', 'cta') +
                '</div>'
              : '<div class="row gap">' + btn('drive', '驾驶这辆车', 'car', 'cta') + '</div>'
          : '') +
        '<div class="row">' +
        (res && g.world.fleet.eligible(g.world, a) ? btn('call', '叫无人车', 'car', 'ghost') : '') +
        btn(f ? 'stopFollow' : 'locate', f ? '结束跟随' : '跟随观察', 'follow', 'cta') +
        (res
          ? btn('portrait', '特写', '', 'ghost') +
            btn(
              'star',
              g.stars.has(o.id) ? '已收藏' : '收藏',
              'heart',
              g.stars.has(o.id) ? 'active' : 'ghost',
            )
          : '') +
        '</div>'
    }
  }
  refresh() {
    const g = this.g,
      w = g.world,
      d = g.camera
    const cut = g.section
    const surface = by('cutPanel')
    by('ui').classList.toggle('cutMode', !!cut)
    surface.hidden = !cut
    if (cut) {
      if (g.canvas.dataset.view !== 'section') this.transition()
      g.canvas.dataset.view = 'section'
      g.canvas.classList.remove('onfoot')
      surface.innerHTML = sectionHTML(cut, cut.floor ? undefined : w.pets.at(cut.lot, cut.unit))
      this.tick(true)
      return
    }
    surface.innerHTML = ''
    if (
      g.selected ||
      g.tool !== 'browse' ||
      this.panel ||
      d.street ||
      d.activity ||
      d.airwatch ||
      d.tour ||
      d.seat ||
      d.following
    )
      this.fixedName = ''
    by('fixedTitle').hidden = !this.fixedName
    const station = stops.findIndex((s) => s.name === this.fixedName)
    by('fixedTitle').innerHTML = this.fixedName
      ? '<b>' +
        this.fixedName +
        '</b>' +
        (station < 0
          ? btn('catalog', '建筑总览', 'catalog', 'ghost')
          : btn('stationWalk-' + 2 * station, '扶梯出站', '', 'cta') +
            btn('stationWalk-' + (2 * station + 1), '直梯出站', '', 'ghost')) +
        ib('unpin', '关闭', 'close')
      : ''
    by('pop').textContent = n(w.people.length)
    const person = d.street
    const mode = person?.mode ?? 'city'
    if (g.canvas.dataset.view && g.canvas.dataset.view !== mode && typeof g.canvas.animate === 'function')
      g.canvas.animate([{ opacity: 0.58 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' })
    g.canvas.dataset.view = mode
    g.canvas.classList.toggle('onfoot', !!person)
    by('ui').classList.toggle('first', !!person)
    by('driveMap').hidden = !w.coupe.active
    const sbar = by('streetbar')
    sbar.classList.toggle('coupeBar',w.coupe.active)
    if (person) {
      const car = person.car
      sbar.innerHTML = w.coupe.active
        ? '<div class="speed"><b id="km"></b> km/h</div><div class="directions"><b id="turns"></b><small id="driveHelp"></small></div>' +
          btn('parkCar', '泊车 · P', '', 'cta') +
          btn('perspective', w.coupe.cockpit ? '跟车 · V' : '车内 · V', '', 'ghost') +
          btn('stepOut', '下车 · F') + ib('exitView', '返回全景 · Esc', 'close')
        : person.hall
        ? '<div class="directions"><b>湾区空港 · A3 候机厅</b><small>WASD 行走 · 拖动环顾</small></div>' +
          btn('exitView', '返回全景 · Esc')
        : car
          ? '<div class="speed"><b id="km"></b> km/h</div><div class="directions"><b id="turns"></b><small id="driveHelp"></small></div>' +
            btn('cruise', '巡航', '', 'ghost') +
            btn('stepOut', '下车 · F') +
            ib('exitView', '返回全景 · Esc', 'close')
          : person.building
            ? '<div class="directions"><b>' +
              titleOf(person.building) +
              unitName(person.building, person.unit) +
              '</b><small id="roomStatus">' +
              (person.sitting ? '拖动环顾' : 'WASD 行走 · 拖动环顾') +
              '</small></div>' +
              btn('cutOpen', '剖视', 'layers', 'ghost') +
              (dwelling(person.building)
                ? btn('stairs', person.upstairs ? '下楼' : '上楼', '', 'ghost')
                : '') +
              (!person.upstairs && w.pets.at(person.building, person.unit)
                ? btn('pet-come', '唤小狗', '', 'cta') + btn('pet-ball', '抛球', '', 'ghost')
                : '') +
              btn('buy', sales(person.building, w.rooms.pocket.loan), '', 'ghost') +
              (person.building === w.breakfast.shop
                ? btn('sandwich', '三明治', '', 'cta') + btn('board-8', '批次', '', 'ghost')
                : '') +
              btn(
                'sit',
                person.sitting
                  ? '起身 · F'
                  : dwelling(person.building) || person.building.kind === 'clinic'
                    ? '坐下 · F'
                    : '靠窗坐下 · F',
                '',
                'ghost',
              ) +
              btn('leave', '出门 · E') +
              ib('exitView', '返回全景 · Esc', 'close')
            : '<div class="directions"><b id="streetName"></b><small id="footHelp">WASD 行走 · Shift 快走 · 拖动环顾</small></div>' +
              btn('enter', '进门 · E', '', 'cta') +
              btn('liftExit', '直梯出站 · F', '', 'ghost') +
              btn('drive', '驾车 · F', 'car', 'ghost') +
              ib('exitView', '返回全景 · Esc', 'close')
    } else sbar.innerHTML = ''
    act('grow').classList.toggle('active', this.panel === 'grow' || !!g.zone)
    act('explore').classList.toggle('active', this.panel === 'explore')
    g.canvas.classList.toggle('tool', g.tool !== 'browse')
    for (let t in toolNames)
      act(t).classList.toggle(
        'active',
        t === g.tool && !d.tour && !g.zone && !['grow', 'explore'].includes(this.panel),
      )
    act('tour').classList.toggle('active', d.tour)
    act('tour').innerHTML = icon(d.tour ? 'pause' : 'tour') + (d.tour ? '结束' : '巡游')
    act('sound').innerHTML = icon(g.sound.playing ? 'volume' : 'mute')
    act('pause').innerHTML = icon(w.speed ? 'pause' : 'play')
    by('speed').textContent = (w.speed || this.speed) + '×'
    g.hints()
    const build = g.tool === 'build' && !g.kind,
      bar = by('toolbar')
    by('shelf').innerHTML = build
      ? header('自由建造 · 无限资源', 'browse') +
        '<div class="goods">' +
        (Object.keys(plans) as Kind[])
          .filter((k) => !isSite(k) || !w.lots.some((l) => l.kind === k))
          .map(
            (k) =>
              `<button data-do="kind-${k}" class="${g.kind === k ? 'active' : ''}">${miniature(k)}${plans[k][0]}</button>`,
          )
          .join('') +
        '</div>'
      : ''
    bar.className = build ? 'glass shelf' : 'glass'
    const hint =
      g.tool === 'remove'
        ? '点击建筑拆除'
        : g.tool === 'move'
          ? g.moving
            ? '点击空地确认移动'
            : '选择要移动的建筑'
          : g.kind
            ? '点击空地连续建造'
            : '选择建筑后点击空地'
    bar.innerHTML =
      g.tool !== 'browse' && !roadEditor(g.tool)
        ? ib('undo', '撤销 · Ctrl+Z') +
          ib('redo', '重做 · Ctrl+Y') +
          sep +
          (g.zone
            ? btn('grow', '换规划', 'grow', 'ghost')
            : g.kind
              ? btn('build', '换建筑', 'layers', 'ghost')
              : '') +
          '<span id="tip">' +
          hint +
          '</span>' +
          (g.kind || g.moving
            ? ib('rotate', '旋转 · R', 'spin') + btn('find', '找空地', 'pin', 'ghost')
            : '') +
          ib('browse', '结束编辑 · Esc', 'close')
        : ''
    by('ui').classList.toggle('planMode', roadEditor(g.tool))
    refreshPlanning(g)
    refreshTraffic(g)
    if (g.tool !== 'browse') {
      act('undo').disabled = !g.prev.length
      act('redo').disabled = !g.next.length
    }
    const ride = d.activity?.mode
    const pad = by('waterControls')
    const foot = !!person && !person.car && !person.guide && !!window.matchMedia?.('(any-pointer: coarse)').matches
    pad.hidden = !foot && (!ride || !marine(ride))
    pad.classList.toggle('roadPad',foot)
    if (foot) {
      pad.innerHTML = ['KeyA','KeyD','KeyS','KeyW',...(w.coupe.active?['ShiftLeft']:[])]
        .map((key,i)=>'<button data-key="'+key+'">'+['左','右','退','进','刹'][i]+'</button>').join('')
      for (const button of pad.querySelectorAll<HTMLButtonElement>('[data-key]')) {
        const key = button.dataset.key!
        button.onpointerdown = (event) => {
          event.preventDefault()
          button.setPointerCapture(event.pointerId)
          d.keys.add(key)
        }
        button.onlostpointercapture = button.onpointercancel = button.onpointerup = () => d.keys.delete(key)
      }
    } else if (!pad.hidden) {
      pad.innerHTML =
        ['A', 'W', 'S', 'D']
          .map((s, i) => '<button data-paddle="' + s + '">' + ['←', '↑', '↓', '→'][i] + '</button>')
          .join('') + btn('pilot', '领航')
      for (const b of pad.querySelectorAll<HTMLButtonElement>('[data-paddle]')) {
        const key = b.dataset.paddle!
        b.onpointerdown = (e) => {
          b.setPointerCapture(e.pointerId)
          w.rides.breakers.hold.add(key)
        }
        b.onlostpointercapture = () => w.rides.breakers.hold.delete(key)
      }
    }
    by('follow').innerHTML = ride
      ? '<span id="rideTitle"></span>' +
        (marine(ride)
          ? btn('play-' + ride, '重开')
          : ride === 'robot'
            ? btn('board-5', '名册')
            : ride === 'bumper'
              ? btn('play-bumper', '重开')
              : ride === 'climb'
                ? btn('autowalk', w.rides.auto ? '停步' : '自动走')
                : ride === 'ferry'
                  ? btn('view-16', '去岛上')
                  : ride === 'lift'
                    ? btn('view-17', '看全山')
                    : '') +
        btn('exitView', '退出')
      : d.airwatch
        ? '<span id="flightTitle">空港 · 跟看起降</span>' + btn('exitView', '退出')
        : d.seat
          ? '露台小坐 · 右键环顾 ' + btn('exitView', '起身')
          : d.tour
            ? icon('tour', 17) + ' 自动巡游 ' + btn('exitView', '退出')
            : d.following
              ? icon('follow', 17) +
                ' 跟随 ' +
                d.following.name +
                (w.trip.owner === d.following ? '<span id="tripStep"></span>' : '') +
                btn('exitView', '退出')
              : ''
    by('guide').innerHTML =
      g.tool !== 'browse' || d.following || d.activity || d.airwatch || d.tour || d.seat
        ? ''
        : '<span>' +
          icon('pin', 16) +
          '<b id="where"></b></span><small>拖动平移 · 右键旋转 · 滚轮缩放</small>'
    this.updatePanel()
    this.inspect()
    this.tick(true)
  }

  tick(force = false) {
    const g = this.g,
      w = g.world,
      c = g.camera,
      d = g.display,
      o = g.selected
    if (g.section) {
      const now = performance.now(),
        update = force || now - this.lastTick > 158
      if (update) this.lastTick = now
      tickSection(g, update)
      return
    }
    const mark = by('mark')
    mark.hidden = true
    if (o && !isLot(o) && !this.panel && !c.following) {
      const q = c.screen(o.x, o.y + (o.type === 'train' ? 2 : 1.26), o.z)
      if (q.show) {
        mark.style.left = q.x + 'px'
        mark.style.top = q.y + 'px'
        mark.hidden = false
      }
    }
    by('needle').style.transform = 'rotate(' + -c.now.yaw + 'rad)'
    const t = performance.now()
    if (t - this.lastTick < 200 && !force) return
    this.lastTick = t
    this.catalog.tick(w.lots, w.revision)
    if (g.tool === 'plan') tickPlanning(g)
    if (g.tool === 'traffic') tickTraffic(g)
    this.board.tick(t)
    if (w.services.state.next <= this.lastAlert) this.lastAlert = 0
    const alert = w.services.state.calls.find((a) => !a.exercise && a.no > this.lastAlert)
    if (alert && !this.board.open) {
      this.lastAlert = alert.no
      this.note(reports[alert.kind] + ' · 按 U 查看出勤与现场', 4800)
    }
    const put = (id: string, v: string) => {
      const el = by(id)
      if (el && el.textContent !== v) el.textContent = v
    }
    if (c.activity) {
      const id = w.rides.robot,
        bot = duty(id, w.supply.state.time)
      put(
        'rideTitle',
        (w.speed ? '' : '已暂停 · ') +
          (w.rides.mode === 'robot'
            ? robotName(id) +
              '　' +
              (bot.pose === 'work' && !w.supply.rate ? '产线待机' : bot.task) +
              '　' +
              Math.round(bot.battery) +
              '%'
            : w.rides.title(w.t)),
      )
      if (w.rides.mode === 'climb') act('autowalk').textContent = w.rides.auto ? '停步' : '自动走'
    }
    if (c.airwatch) {
      const a = flightAt(w.t, 0),
        b = flightAt(w.t, 1)
      const first = a.phase < 100 ? a : b,
        second = first === a ? b : a
      const f = first.phase < 26 || (first.phase >= 43.5 && first.phase < 69.5) ? first : second
      put(
        'flightTitle',
        '湾区空港 · ' +
          (f.id ? '湾航 208' : '湾航 107') +
          ' · ' +
          f.action +
          (f.phase >= 35 && f.phase < 161 ? ' · ' + (f.phase < 97 ? '飞往' : '来自') + f.city : ''),
      )
    }
    put('where', areaName(c.now))
    put('pop', n(w.people.length))
    put('dataPop', n(w.people.length))
    if (this.panel === 'census') {
      for (const row of document.querySelectorAll<HTMLElement>('.tenant i')) {
        const p = w.profiles[Number(row.id.slice(4))]
        if (p) put(row.id, p.action)
      }
    }
    put('dataBuilt', String(w.lots.filter(built).length))
    if (this.panel === 'grow') {
      put('planned', String(w.lots.filter((l) => !built(l)).length))
      put('opened', String(w.lots.filter((l) => l.growth && built(l)).length))
    }
    if (o && isLot(o) && !this.panel) {
      put('height', built(o) ? '约 ' + Math.round(o.h * 2) + ' 米' : '施工中')
      put(
        'occupied',
        capacity(o)
          ? population([o]) + ' / ' + capacity(o)
          : w.people.filter((p) => p.work === o).length + ' 人',
      )
      if (o.growth && by('projectInfo')) {
        const h = o.growth,
          score = potential(o, w.lots, w.cars, w.network.edges)
        const label = h.zone === 'home' ? '入住' : '入驻'
        const text =
          '<div class="bet"><b>' +
          status(o) +
          '</b><span>' +
          (w.growing ? '等级 ' + h.level + ' / 3' : '已暂停') +
          '</span></div><div class="meter"><i style="width:' +
          Math.round(100 * (built(o) ? h.fill : h.progress)) +
          '%"></i></div><div class="sub">' +
          label +
          ' ' +
          Math.floor(100 * h.fill) +
          '% · 发展评分 ' +
          Math.round(100 * score.score) +
          '<br>交通 ' +
          Math.round(100 * score.road) +
          '　绿地 ' +
          Math.round(100 * score.park) +
          '　服务 ' +
          Math.round(100 * score.service) +
          '　需求 ' +
          Math.round(100 * score.demand) +
          (h.level < 3 && score.score < (h.level === 1 ? 0.32 : 0.52)
            ? '<br>增加附近公园、图书馆或诊所可改善条件。'
            : '') +
          '</div>'
        if (by('projectInfo').dataset.built !== String(built(o))) {
          this.inspect()
          by('projectInfo').dataset.built = String(built(o))
          put('height', built(o) ? '约 ' + Math.round(o.h * 2) + ' 米' : '施工中')
          put(
            'occupied',
            capacity(o)
              ? population([o]) + ' / ' + capacity(o)
              : w.people.filter((p) => p.work === o).length + ' 人',
          )
        }
        by('projectInfo').innerHTML = text
      }
    }
    if (c.street) {
      const v = c.street
      if (w.coupe.active) {
        const car = w.coupe
        driveMap(by('driveMap') as HTMLCanvasElement,w)
        put('km', String(Math.round(Math.abs(car.speed)*3.6)))
        const m = car.assist
        const status = m ? (m.phase==='exit'||m.phase==='back'?'自动出库':'自动入库') :
          car.bay>=0 ? '已停好 · P 出库' : car.speed<0 ? '倒车' : '自由驾驶'
        put('turns', car.message || status + ' · ' + car.road)
        put('driveHelp', m ? 'P 取消辅助' : 'W 加速 · S 减速倒车 · AD 转向 · Shift 急停')
        act('parkCar').textContent = (m||car.queued?'取消':car.bay>=0?'出库':'泊车')+' · P'
        act('stepOut').hidden = car.bay<0
      } else if (v.car) {
        put('km', String(Math.round(v.car.speed * 7.2)))
        put('turns', v.roadName)
        put('driveHelp', (v.car.speed < 0.2 ? v.car.action + ' · ' : '') + 'W 加速 · S 刹车 · Q 巡航')
        act('cruise').classList.toggle('active', w.cruise)
      } else if (v.building) {
        const l = v.building,
          r = w.rooms
        const status = dwelling(l)
          ? '家中 · ' + (v.upstairs ? '楼上' : '一楼')
          : (opened(l, w.minutes) ? '营业中 ' : '休息中 ') + hoursText(l)
        put(
          'roomStatus',
          r.purchase
            ? '准备中 · ' + Math.ceil(r.purchase.remain) + ' 秒'
            : r.message || status + ' · 拖动环顾',
        )
        const buy = act('buy')
        if (buy && buy.textContent !== sales(l, r.pocket.loan)) buy.textContent = sales(l, r.pocket.loan)
        if (l === w.breakfast.shop) {
          const order = act('sandwich')
          const label = '三明治 · ' + w.breakfast.cold + ' 份'
          if (order && order.textContent !== label) order.textContent = label
        }
      } else if (!v.building && !v.hall) {
        const onPlatform = !!v.guide && !v.guide.route.length
        put('streetName', v.stationText || areaName(v))
        put(
          'footHelp',
          v.guide
            ? onPlatform
              ? '拖动环顾 · 选择出站方式'
              : '自动引导 · 拖动环顾 · 空格暂停'
            : 'WASD 行走 · Shift 快走 · 拖动环顾',
        )
        const drive = by('streetbar').querySelector<HTMLButtonElement>('[data-do=drive]')
        if (drive) {
          drive.hidden = !!v.guide
          if (w.coupe.owned && dist(w.coupe,v)<10) drive.textContent='回到我的车 · F'
        }
        act('enter').hidden = !v.nearby && !v.stationDoor && !v.bridgeDoor && !onPlatform
        if (onPlatform) act('enter').textContent = '扶梯出站 · E'
        else if (v.bridgeDoor) act('enter').textContent = v.bridgeDoor.name + ' · 过街 · E'
        else if (v.stationDoor)
          act('enter').textContent =
            stops[v.stationDoor.gate.station].name +
            (v.stationDoor.lift ? ' · 直梯进站' : ' · 扶梯进站') +
            ' · E'
        else if (v.nearby) act('enter').textContent = '进入' + titleOf(v.nearby) + ' · E'
        const alt = act('liftExit')
        if (alt) alt.hidden = !onPlatform
      }
    }
    put('clock', clock(w.minutes))
    put('displayTime', clock(w.minutes))
    if (this.panel === 'time') {
      put(
        'wxHint',
        w.supply.state.random
          ? '约 ' + Math.ceil(w.supply.state.timer) + ' 秒后变化 · 点选天气即可锁定'
          : '已锁定 · ' + weatherNames[w.weather],
      )
      for (let i = 0; i < 5; i++) act('weather-' + i)?.classList.toggle('active', i === w.weather)
    }
    put('tripStep', w.trip.owner ? ' · ' + w.trip.owner.action : '')
    const code =
      w.weather === 1 || w.weather === 4
        ? 'cloud'
        : w.weather
          ? 'rain'
          : w.minutes > 1110 || w.minutes < 351
            ? 'moon'
            : 'sun'
    if (by('condition').dataset.state !== code) {
      by('condition').dataset.state = code
      by('condition').innerHTML = icon(code, 23)
      by('condition').style.color = code === 'sun' ? '#f1aa30' : code === 'moon' ? '#6173aa' : '#4d90b0'
    }
    if (this.panel === 'time' && !by('range').matches(':active'))
      (by('range') as HTMLInputElement).value = String(Math.floor(w.minutes))
    if (this.panel === 'gear') put('gpuName', g.gpuName)
    if (this.panel === 'gear')
      put('benchText', g.timing ? '采样中 · 还剩 ' + Math.ceil(15 - g.benchmarkElapsed) + ' 秒' : g.report)
    if (this.panel === 'gear')
      put(
        'perf',
        g.fps.toFixed(1) +
          ' FPS　' +
          g.canvas.width +
          ' × ' +
          g.canvas.height +
          '　' +
          (d.triangles / 10000).toFixed(0) +
          ' 万三角形',
      )
    if (this.panel === 'data') {
      const calls = portCalls(w.t)
      put('recycle', calls.recycle)
      put('freight', calls.freight)
      put('river', calls.river)
      for (let i = 0; i < 2; i++) {
        const f = flightAt(w.t, i)
        put(
          'flight' + i,
          (i ? '湾航 208' : '湾航 107') +
            ' · ' +
            (f.phase >= 97 && f.phase < 187 ? f.city + ' 来航' : '飞往 ' + f.city) +
            ' · ' +
            (f.visible ? f.action : '城外'),
        )
      }
      const flow = w.cars.filter((v) => v.speed > 0.15).length
      const parked = w.cars.filter((c) => c.parking?.phase === 'park')
      put('parkingCount', parked.length + ' / ' + slotCount)
      put('outdoor', String(w.people.filter((p) => !p.hidden).length))
      garages.forEach((g, i) =>
        put('garage' + i, parked.filter((c) => c.parking?.space.garage === g).length + ' / ' + g.count),
      )
      put('flow', flow + ' / ' + w.cars.length)
      by('meter').style.width = (100 * flow) / w.cars.length + '%'
      const commuters = w.people.filter((p) => p.gate)
      put('cbdJobs', w.people.filter((p) => p.work && district(p.work) === '晴屿中环').length + ' 人就业')
      put('workers', String(commuters.length))
      put('ontrain', String(commuters.filter((p) => p.ride?.phase === 'ride').length))
      put('working', String(commuters.filter((p) => p.at === p.work).length))
      put('delivered', '本次配送到达 ' + w.deliveries + ' 趟')
      const info = w.trains
        .map(
          (t) =>
            '<div class="bet"><span>' +
            t.name +
            '</span>' +
            btn('train-' + t.id, t.action + ' · ' + t.dest) +
            '</div>',
        )
        .join('')
      if (info !== this.lastAction || !by('trains').innerHTML) {
        by('trains').innerHTML = info
        this.lastAction = info
      }
    }
    if (o && !isLot(o)) {
      if (o.type === 'person') {
        const a = o as Person
        const own = w.drivers.owners.get(a.id)
        const ride = a.cab ?? (a === w.trip.owner ? w.trip.car : undefined)
        const links =
          lifeCard(w, a) +
          socialCard(w, a) +
          (ride ? btn('goto-c' + ride.id, '定位 · ' + ride.name, 'car', 'ghost') : '') +
          (own && own !== ride ? btn('goto-c' + own.id, '家庭车 · ' + own.name, 'car', 'ghost') : '')
        const box = by('rideLinks')
        if (box && box.dataset.html !== links) box.innerHTML = box.dataset.html = links
        put('lives', this.address(a))
        put('residentRole', a.age + ' 岁 · ' + a.job)
        put('residentPlace', student(a) ? '学习地点' : '工作地')
        const link = by('works') as HTMLButtonElement
        if (link) {
          link.disabled = student(a) && !schoolOf(a)
          link.title = student(a) ? '定位学校' : '定位工作地'
        }
        put(
          'works',
          student(a)
            ? schoolName(a)
            : a.farm !== undefined
            ? '禾风岛 · 海风农场'
            : remoteWork(a)
              ? '居家办公'
              : a.work
                ? address(a.work)
                : '社区服务',
        )
        put('diary', diary(a, w.lots).join('\n'))
        if (a.home)
          put(
            'forth',
            w.trip.owner === a
              ? w.trip.detail
              : a.farm !== undefined
                ? '农忙随天气和时刻安排'
                : '下一站　' + w.schedule(a).next,
          )
        const portrait = document.querySelector<HTMLButtonElement>('[data-do="portrait"]')
        if (portrait) {
          portrait.hidden = !!a.hidden
          portrait.disabled = !!a.hidden
        }
      }
      if (o.type === 'car') {
        const car = o as Car
        put('operator', operator(w, car))
        const info = by('vehicleDetails')
        const detail = w.drivers.html(w, car)
        if (info && info.dataset.html !== detail) info.innerHTML = info.dataset.html = detail
        const drive = act('drive')
        if (drive) drive.hidden = !!w.drivers.book[car.id].order || car === w.trip.car
        if (car.ev) {
          put('dispatch', vehicleTask(car))
          put('charge', Math.floor(car.ev.soc) + '%')
        }
      }
      put('activity', o.action)
      put('destination', o.dest)
      put('velocity', Math.round(o.speed * 7.2) + ' km/h')
    }
    if (g.ghost && by('tip')) {
      put(
        'tip',
        g.reason ||
          (g.zone ? zoneTitles[g.zone] : titleOf(g.ghost)) +
            ' · ' +
            (g.moving ? '点击落位' : '点击建造') +
            ' · R 旋转',
      )
      by('tip').className = g.reason ? 'warn' : ''
    }
  }
  transition() {
    const el = this.g.canvas
    if (typeof el.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      el.animate(
        [
          { opacity: 0.35, transform: 'scale(.978)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        { duration: 280, easing: 'ease-out' },
      )
  }
  hide() {
    this.hidden = !this.hidden
    by('ui').classList.toggle('hide', this.hidden)
    gCursor(this.g.canvas, this.hidden)
  }
  escape() {
    const g = this.g
    if (g.tourBench) {
      g.endTourBench()
      return
    }
    if (this.catalog.open) {
      this.catalog.close()
      return
    }
    if (g.section) {
      if (this.hidden) this.hide()
      else this.action('cutBack')
      return
    }
    if (this.fixedName) this.fixedName = ''
    else if (this.hidden) this.hide()
    else if (this.panel) this.panel = ''
    else if (g.camera.street) this.action('exitView')
    else if (g.camera.seat) g.camera.reset()
    else if (g.camera.activity || g.camera.tour || g.camera.airwatch || g.camera.following) {
      g.camera.stop()
      g.selected = null
    } else if (g.tool === 'plan' && g.plan.start) g.setPlanTool(g.plan.tool)
    else if (g.tool === 'traffic' && g.traffic.start) g.setTrafficTool(g.traffic.tool)
    else if (g.moving) g.mode('move')
    else if (g.zone) {
      g.zone = null
      g.mode('browse')
      this.panel = 'grow'
    } else if (g.kind) g.kind = null
    else if (g.tool !== 'browse') g.mode('browse')
    else g.selected = null
    this.refresh()
  }
  action(cmd: string) {
    const [a, x] = cmd.split('-'),
      i = Number(x)
    const g = this.g,
      d = g.display,
      w = g.world,
      c = g.camera,
      o = g.selected
    if (g.tourBench) g.endTourBench()
    if (a === 'pet' && (x === 'come' || x === 'pat' || x === 'food' || x === 'ball')) {
      const l = g.section?.lot ?? c.street?.building
      if (!l || c.street?.upstairs || g.section?.floor) return
      const dog = w.pets.at(l, g.section?.unit ?? c.street?.unit ?? 0)
      if (!dog) return
      const hint = dog.start(w, x)
      if (hint) this.note(hint)
      else c.street?.facePet(x === 'ball' ? { ...play, back: 2.48 } : play)
      return
    }
    if (a === 'journal' || a === 'life' || a === 'economy') {
      this.board.resident = Number.isInteger(i) ? i : o && !isLot(o) && o.type === 'person' ? o.id : undefined
      this.action(a === 'economy' ? 'board-12' : a === 'life' ? 'board-11' : 'board-10')
      return
    }
    if (a === 'board') {
      c.keys.clear()
      this.panel = ''
      this.refresh()
      this.board.show(i || 0)
      return
    }
    if (a === 'goto') {
      this.panel = ''
      navigate(g, x, (k) => this.action(k))
      return
    }
    if (a === 'pilot') {
      w.rides.breakers.guided = true
      return
    }
    if (a === 'call' && o && !isLot(o) && o.type === 'person') {
      const cab = w.hail(o as Person)
      if (cab) {
        this.note(cab.name + ' 已接单 · ' + o.name)
        g.follow(cab)
      } else this.note('请在路口附近叫车，或等待空车')
      return
    }
    if (a === 'hail') {
      this.board.action('hail')
      return
    }
    if (a === 'cutSample' || a === 'cutOpen') {
      if (g.section) return
      const place =
        a === 'cutSample'
          ? (w.lots.find((l) => isCoffee(l) && hasSection(l)) ?? w.lots.find(hasSection))
          : (c.street?.building ?? (o && isLot(o) ? o : undefined))
      if (!place || !hasSection(place)) return
      this.panel = ''
      this.fixedName = ''
      if (g.tool !== 'browse') g.mode('browse')
      g.openSection(place, c.street?.unit ?? 0, c.street?.upstairs ? 1 : 0)
      return
    }
    if (g.section && a.startsWith('cut')) {
      const v = g.section,
        l = v.lot
      switch (a) {
        case 'cutBack':
          g.closeSection()
          this.refresh()
          return
        case 'cutFloor':
          if (i !== v.floor) {
            v.level(i)
            this.transition()
          }
          break
        case 'cutUnit':
          if (i !== v.unit) {
            v.select(i)
            this.transition()
          }
          break
        case 'cutLeft':
        case 'cutRight':
          if (v.plan) v.plan = false
          v.roll(a === 'cutRight' ? 1 : -1)
          break
        case 'cutMinus':
        case 'cutPlus':
          v.magnify(a === 'cutPlus' ? -166 : 166)
          return
        case 'cutReset':
          v.home()
          break
        case 'cutPlan':
          v.plan = !v.plan
          v.panX = 0
          v.panY = 0
          break
        case 'cutLow':
          v.low = !v.low
          break
        case 'cutLight':
          if (dwelling(l)) this.note(w.rooms.switch(l, v.unit, w.minutes))
          break
        case 'cutPause':
          this.action('pause')
          return
        case 'cutSpeed':
          this.action('speed')
          return
        case 'cutPhoto':
          this.action('photo')
          return
        case 'cutFollow':
          if (v.hot) g.follow(v.hot)
          return
        case 'cutWalk': {
          if (!room(l)) return
          const j = v.unit,
            upstairs = v.floor === 1
          g.mode('browse')
          const player = c.explore(w)
          player.arrive(l, j)
          if (upstairs) player.stairs()
          break
        }
      }
      this.refresh()
      return
    }
    if (a in toolNames) {
      this.panel = ''
      if (a === 'plan') g.beginPlan()
      else g.mode(a as Tool)
      return
    }
    if (['gear', 'time', 'files', 'data', 'grow', 'explore'].includes(a)) {
      if (g.tool !== 'browse') g.mode('browse')
      this.panel = this.panel === a ? '' : a
      if (this.panel) g.selected = null
      this.refresh()
      return
    }
    switch (a) {
      case 'traffic':
      case 'planTraffic':
        this.panel = ''
        g.beginTraffic()
        return
      case 'trafficPlan':
        g.beginPlan()
        return
      case 'trafficWalk':
        this.panel = ''
        walkNewBridge(g)
        break
      case 'trafficTool':
      case 'trafficTiming':
      case 'trafficFocus':
      case 'trafficExample':
        trafficAction(g, a, x)
        return
      case 'planTool': {
        const tool = planTools.find((k) => k === x)
        if (g.tool === 'plan' && tool && !act(cmd).disabled) g.setPlanTool(tool)
        return
      }
      case 'planExample':
        if (g.tool === 'plan') g.planExample()
        return
      case 'planCancel':
      case 'trafficCancel':
        this.escape()
        return
      case 'planDone':
      case 'trafficDone':
        g.mode('browse')
        return
      case 'visitHome':
      case 'visitWork': {
        if (!o || isLot(o) || o.type !== 'person') break
        const resident = o as Person
        const place = a === 'visitHome' ? resident.home
          : student(resident) ? schoolOf(resident) : remoteWork(resident) ? resident.home : resident.work
        if (!place) break
        if (resident.farm === undefined) {
          g.follow(place)
          return
        }
        g.mode('browse')
        Object.assign(c.goal, {
          x: place.x,
          y: 0.6,
          z: place.z,
          d: 24,
          pitch: 0.78,
          yaw: place.z > 0 ? 0.18 : Math.PI + 0.18,
        })
        break
      }
      case 'household':
      case 'census':
        this.panel = 'census'
        this.censusHome = a === 'household' ? i : 0
        this.censusFilter = this.censusHome ? numberOf({ id: i } as Lot) : ''
        this.censusPage = 0
        g.selected = null
        break
      case 'nextpage':
      case 'prevpage':
        this.censusPage += a === 'prevpage' ? -1 : 1
        this.census()
        return
      case 'garage': {
        this.panel = ''
        g.mode('browse')
        c.stop()
        const park = garages[i]
        Object.assign(c.goal, {
          ...park.center,
          y: 0.32,
          d: i < 2 ? 33 : 46,
          pitch: 0.87,
          yaw: park.p.a + 0.28,
        })
        this.note(park.name + '停车场 · ' + park.count + ' 个车位')
        break
      }
      case 'catalog': {
        if (this.catalog.open) {
          this.catalog.close()
          return
        }
        this.panel = ''
        if (this.hidden) this.hide()
        if (g.tool !== 'browse' || c.street) g.mode('browse')
        c.keys.clear()
        this.refresh()
        this.catalog.show(w.lots, w.revision, o && isLot(o) ? o : undefined, w.roads, w.mobility, w.era?.stage ?? 0)
        return
      }
      case 'unpin':
        this.fixedName = ''
        break
      case 'restyle':
        if (o && isLot(o) && built(o) && designCount(o.kind) > 1) {
          const next = { ...o, design: (design(o) + 1) % designCount(o.kind) }
          if (next.kind === 'shop' && next.design === 0 && w.lots.some(isCoffee)) next.design = 1
          g.commit(w.lots.map((l) => (l === o ? next : l)))
          g.selected = next
          this.note(titleOf(next) + ' · ' + (design(next) + 1) + ' / ' + designCount(next.kind))
        }
        break
      case 'project': {
        const lots = w.lots.filter((l) => l.growth)
        if (!lots.length) break
        this.panel = ''
        this.streetHint = (this.streetHint + 1) % lots.length
        g.follow(lots[this.streetHint])
        return
      }
      case 'lifeMode': {
        const focused = document.activeElement === act(a)
        w.stable = !w.stable
        if (!g.save()) this.note('模式已切换，无法保存到本机，请导出城市存档', 4500)
        this.refresh()
        if (focused) act(a)?.focus({ preventScroll: true })
        return
      }
      case 'growth':
        if (w.stable) return
        w.growth = !w.growth
        g.save()
        break
      case 'zone': {
        this.panel = ''
        g.mode('build')
        g.zone = x as Zone
        g.kind = zoning[g.zone]
        g.lastX = -1
        g.turn = 0
        this.refresh()
        if (w.lots.length > 45 || isSite(x)) g.findPad()
        if (w.stable) this.note('稳定生活期间暂停施工，可在偏好设置切回持续演进')
        else if (!w.growth) this.note('自然生长已暂停，可在规划中开启')
        return
      }
      case 'district': {
        const l = w.lots.find((q) => q.id === i)
        if (l) {
          this.panel = ''
          g.follow(l)
          return
        }
        break
      }
      case 'stroll': {
        if (!o || !isLot(o) || !isSite(o.kind)) break
        this.panel = ''
        g.mode('browse')
        c.explore(w).walk(street(o, 0, size(o) / 2 - 1.17))
        break
      }
      case 'tenantjob': {
        const p = w.people
          .filter((p) => p.work === o)
          .sort((a, b) => Number(b.job === '大学生') - Number(a.job === '大学生'))[0]
        if (!p) {
          this.note('暂无常驻人员')
          break
        }
        this.panel = ''
        g.follow(p)
        return
      }
      case 'riverstop': {
        const s = stops[i]
        this.panel = ''
        g.mode('browse')
        this.fixedName = s.name
        Object.assign(c.goal, {
          x: s.x - (i === 4 ? 1.74 : 0),
          z: s.z,
          y: i === 4 ? 4.02 : 5.87,
          d: i === 4 ? 41.2 : 54,
          yaw: i === 4 ? -0.84 : -0.958,
          pitch: i === 4 ? 0.25 : 0.394,
        })
        break
      }
      case 'courier': {
        const car = w.cars.find((c) => c.dest.includes('配送')) ?? w.cars.find((c) => c.kind === 10)
        if (car) {
          this.panel = ''
          g.follow(car)
          return
        }
        break
      }
      case 'commute': {
        const team = w.people.filter((p) => p.gate)
        if (!team.length) {
          this.note('需有北郊住户和中环办公楼')
          break
        }
        if (Number.isFinite(i)) {
          w.setTime(i)
          if (!w.speed) w.speed = 1
        }
        const p =
          team.find((p) => p.ride?.phase === 'ride') ??
          team.find((p) => p.ride?.phase === 'wait') ??
          team.find((p) => p.ride) ??
          team[0]
        this.panel = ''
        g.follow(p)
        this.note(p.ride ? '北河线 · ' + p.name + '的通勤途中' : '当前不在通勤途中，可从漫游选择早晚高峰')
        return
      }
      case 'overpass': {
        this.panel = ''
        g.mode('browse')
        if (!w.speed) w.speed = 1
        const name = ['中环天桥', '青岚天桥', '北桥西天桥'][i]
        const b = bridges.find((b) => b.name === name)!
        c.explore(w).crossRoad(b, b.lifts[3], i === 2 ? 0 : Math.PI / 2)
        break
      }
      case 'stationWalk': {
        this.panel = ''
        g.mode('browse')
        if (!w.speed) w.speed = 1
        const station = Math.floor(i / 2)
        c.explore(w).rideStation({ id: stops[station].gates[0], station }, true, !!(i % 2))
        break
      }
      case 'walk': {
        const point = { ...c.now }
        this.panel = ''
        g.mode('browse')
        c.explore(w).walk(point)
        break
      }
      case 'paint':
        w.coupe.color = finishes[(finishes.indexOf(w.coupe.color)+1)%finishes.length]
        break
      case 'coupe': {
        const car = w.coupe
        if (x !== undefined ? !car.garage(w,i) : !car.owned && !garages.some((_,j)=>car.garage(w,j))) {
          this.note('车位已满，请换一处停车场')
          break
        }
        this.panel=''
        g.mode('browse')
        c.explore(w).pilot()
        w.speed=1
        this.note(car.bay>=0?'P 自动出库 · F 下车步行':'WASD 驾驶 · V 切换视角')
        break
      }
      case 'perspective':
        if (c.street && w.coupe.active) {
          w.coupe.cockpit = !w.coupe.cockpit
          c.street.pitch = w.coupe.cockpit ? .07 : .34
        }
        break
      case 'parkCar':
        if (w.coupe.active) this.note(w.coupe.park(w))
        break
      case 'ride':
      case 'drive': {
        if (c.street?.guide) {
          if (c.street.guide.gate && !c.street.guide.route.length)
            c.street.rideStation(c.street.guide.gate, true, true)
          break
        }
        if (a==='drive' && c.street && w.coupe.owned && dist(w.coupe,c.street)<10) {
          this.action('coupe')
          return
        }
        const point = c.street || c.now
        const pool = w.cars.filter(
          (car) =>
            !w.reserved(car) &&
            !car.parking &&
            (a !== 'ride' || through(car.from, car.to) || isSlip(car.from, car.to)),
        )
        const approaching = w.cars.filter((car) => arm(car.to) >= 0 && car.turn < 0)
        const list = pool.length ? pool : approaching.length ? approaching : w.cars
        const origin = a === 'ride' ? { x: -60, z: -136 } : point
        const vehicle =
          o && !isLot(o) && o.type === 'car'
            ? (o as Car)
            : list.reduce((a, b) => (dist(a, origin) < dist(b, origin) ? a : b))
        this.panel = ''
        g.mode('browse')
        if (vehicle.response) {
          this.note('应急车辆由救援人员驾驶，可跟车查看')
          g.follow(vehicle)
          return
        }
        if (vehicle.delivery) {
          this.note('冷链班车执行自动排班，可跟看配送')
          g.follow(vehicle)
          return
        }
        if (w.supply.state.cargo.some((row) => row.car === vehicle.id)) {
          this.note('车辆正在配送社区物资，可跟看货运')
          g.follow(vehicle)
          return
        }
        if (w.drivers.book[vehicle.id].order) {
          this.note('车辆正在接送居民，可跟看行程')
          g.follow(vehicle)
          return
        }
        if (vehicle.ev) {
          this.note('星环车辆由系统驾驶，可以跟看行程')
          g.follow(vehicle)
          return
        }
        if (vehicle === w.trip.car) {
          this.note('车主正在出行，可从漫游继续跟随')
          break
        }
        c.explore(w).drive(vehicle)
        if (a === 'ride' && !pool.length) w.steer('ramp')
        w.speed = 1
        this.note('已接管' + vehicle.name + ' · 自动跟车与等灯', 2900)
        break
      }
      case 'cruise':
        w.cruise = !w.cruise
        break
      case 'stepOut':
        if (w.coupe.active) {
          c.keys.clear()
          if (!c.street?.dismount()) this.note('请先在停车场泊车')
        } else if (c.street?.car) c.street.walk({ ...c.street })
        break
      case 'liftExit':
      case 'enter':
        if (c.street?.guide) {
          if (c.street.guide.gate && !c.street.guide.route.length)
            c.street.rideStation(c.street.guide.gate, true, cmd === 'liftExit')
        } else if (c.street?.bridgeDoor) {
          if (!w.speed) w.speed = 1
          c.street.crossRoad(c.street.bridgeDoor)
        } else if (c.street?.stationDoor) {
          if (!w.speed) w.speed = 1
          c.street.rideStation(c.street.stationDoor.gate, false, c.street.stationDoor.lift)
        } else if (c.street?.nearby) c.street.arrive(c.street.nearby, c.street.unit)
        break
      case 'journey': {
        const message = w.trip.start(w)
        if (message) {
          this.note(message)
          break
        }
        this.panel = ''
        g.follow(w.trip.owner!)
        if (!w.speed) w.speed = 1
        this.note(w.trip.detail)
        return
      }
      case 'hall':
        this.panel = ''
        g.mode('browse')
        c.explore(w).terminal()
        break
      case 'staff': {
        const p = w.people.find((p) => p.work && isCoffee(p.work))
        if (p) {
          this.panel = ''
          g.follow(p)
          return
        }
        this.note('尚未有店员到岗')
        break
      }
      case 'inside': {
        const l =
          (!x || /^\d+$/.test(x)) && o && isLot(o) && room(o)
            ? o
            : x === 'shop'
              ? w.lots.find(isCoffee)
              : w.lots.find((l) => room(l) && l.kind === x)
        if (l) {
          this.panel = ''
          g.mode('browse')
          c.explore(w).arrive(l, x && /^\d+$/.test(x) ? i : 0)
        }
        break
      }
      case 'stairs':
        c.street?.stairs()
        break
      case 'sandwich':
      case 'buy': {
        const v = c.street,
          l = v?.building
        if (l && v) {
          const msg =
            a === 'sandwich' && l === w.breakfast.shop
              ? w.breakfast.order(w)
              : dwelling(l)
                ? w.rooms.switch(l, v.unit, w.minutes)
                : w.rooms.order(l, w.minutes)
          w.rooms.message = msg
          this.note(msg)
        }
        break
      }
      case 'sit':
        if (c.street?.building) c.street.sit()
        break
      case 'leave':
        c.street?.leave()
        break
      case 'close':
        this.panel = ''
        break
      case 'dismiss':
        g.selected = null
        break
      case 'play':
        this.panel = ''
        g.mode('browse')
        if (!w.speed) w.speed = 1
        c.startActivity(x as Activity, w)
        break
      case 'autowalk':
        w.rides.auto = !w.rides.auto
        break
      case 'farmer': {
        const person = w.people.find((p) => p.farm === 1)
        this.panel = ''
        if (person) g.follow(person)
        return
      }
      case 'airshow':
        this.panel = ''
        g.mode('browse')
        c.stop()
        c.airwatch = true
        break
      case 'shuttle': {
        this.panel = ''
        g.mode('browse')
        const bus = w.cars.find((b) => b.shuttle)
        if (bus) g.follow(bus)
        break
      }
      case 'tour': {
        this.panel = ''
        if (c.tour) c.stop()
        else {
          g.mode('browse')
          c.voyage()
        }
        break
      }
      case 'seat': {
        const target = o && isLot(o) && isCoffee(o) ? o : w.lots.find(isCoffee)
        this.panel = ''
        g.mode('browse')
        if (target) c.sit(target)
        break
      }
      case 'exitView':
        if (c.street) {
          if (w.coupe.active && w.coupe.bay<0) this.note('15 秒后自动移车入库 · 按 N 继续驾驶')
          c.stop()
          Object.assign(c.goal, { pitch: 0.776, d: 67, y: 3 })
        } else if (c.seat) c.reset()
        else c.stop()
        g.selected = null
        break
      case 'stopFollow':
        c.stop()
        break
      case 'planFocus':
      case 'home':
        if (g.tool === 'traffic') {
          g.traffic.focus(g, g.traffic.tool === 'heat' || g.traffic.tool === 'signal' ? 'city' : 'district')
          return
        }
        if (g.tool === 'plan') {
          g.beginPlan()
          return
        }
        this.fixedName = ''
        c.reset()
        g.selected = null
        this.panel = ''
        break
      case 'north':
        c.stop()
        c.goal.yaw = 0
        break
      case 'iso':
        c.stop()
        c.goal.pitch = 0.66
        c.goal.yaw = pi / 4
        c.goal.d = Math.max(55, c.now.d)
        this.panel = ''
        break
      case 'plus':
      case 'minus':
        c.zoom(a === 'plus' ? -248 : 248, innerWidth / 2, innerHeight / 2)
        break
      case 'hide':
        this.hide()
        return
      case 'full': {
        try {
          const p = document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen()
          p.catch(() => this.note('浏览器未允许全屏，可以按 F11'))
        } catch {
          this.note('可按 F11 进入全屏')
        }
        break
      }
      case 'postcard':
      case 'photo': {
        const selection = g.selected,
          tool = g.kind,
          moving = g.moving
        g.selected = g.kind = g.moving = null
        try {
          g.frame(0)
          const stamp = clock(w.minutes)
          const isCard = a === 'postcard'
          const canvas = isCard ? postcard(g.canvas, stamp, weatherNames[w.weather]) : g.canvas
          canvas.toBlob((b) => {
            if (!b) return this.note('图片生成失败，请重试')
            download(
              b,
              'Carrick-Utopia-晴屿湾-' + (isCard ? '明信片-' : '') + stamp.replace(':', '') + '.png',
            )
            this.note(isCard ? '已保存晴屿湾明信片' : '已保存无界面照片')
          }, 'image/png')
        } catch {
          this.note('图片生成失败，请重试')
        } finally {
          g.selected = selection
          g.moving = moving
          g.kind = tool
        }
        break
      }
      case 'toggleSound':
      case 'sound':
        try {
          g.sound.toggle()
        } catch {
          this.note('当前环境未提供音频输出')
        }
        break
      case 'music':
        g.sound.music = !g.sound.music
        if (g.sound.music && !g.sound.playing) g.sound.toggle()
        break
      case 'dof':
        d.fx.dof.value = 1 - d.fx.dof.value
        if (d.level === 0) this.note('景深在均衡和精致画质下生效')
        g.save()
        break
      case 'level':
        d.resize(i)
        g.save()
        break
      case 'view':
        this.panel = ''
        c.fly(i)
        g.selected = null
        break
      case 'testRoute':
        this.panel = ''
        g.startTourBench()
        break
      case 'bench':
        g.startBench()
        this.panel = ''
        this.note('已开始采样，可自由移动镜头')
        break
      case 'pause':
        if (w.speed) {
          this.speed = w.speed
          w.speed = 0
        } else w.speed = this.speed
        break
      case 'speed':
        w.speed = (w.speed || this.speed) === 4 ? 1 : (w.speed || this.speed) * 2
        this.speed = w.speed
        break
      case 'rate':
        w.speed = [0, 1, 2, 4][i]
        this.speed = w.speed || this.speed
        break
      case 'hour':
        w.setTime(i)
        break
      case 'lock':
        w.locked = !w.locked
        break
      case 'autoWeather':
      case 'weather':
        w.supply.setWeather(w, a === 'weather' ? i : -1)
        break
      case 'trace': {
        this.panel = ''
        // A resident riding in a car or already inside may still have a speed.
        // Random follow should offer the street portrait when a walker is available.
        const arr = x === 'car' ? w.cars : x === 'person' ? w.people.filter(p=>!p.hidden && !p.cab) : w.trains
        const list = arr
          .filter((v) => v.speed > 0.25 || v.type === 'train')
          .sort((a, b) => Math.hypot(a.x - c.now.x, a.z - c.now.z) - Math.hypot(b.x - c.now.x, b.z - c.now.z))
        const target = list[0] ?? arr[0] ?? w.people[0]
        if (target) g.follow(target)
        else this.note('暂无可跟随的居民')
        return
      }
      case 'train':
      case 'person':
        this.panel = ''
        if (a === 'person' && w.life.exits.has(i)) {
          this.action('life-' + i)
          return
        }
        if (a === 'person' && !w.profiles[i]?.home) {
          this.note('这位居民正在等待新住所')
          break
        }
        g.follow(a === 'person' ? w.profiles[i] : w.trains[i])
        return
      case 'portrait':
        if (o && !isLot(o) && o.type === 'person') {
          if (c.following !== o) g.follow(o)
          c.portrait(o as Person, w.weather)
        }
        break
      case 'star':
        if (o && !isLot(o)) {
          if (g.stars.has(o.id)) g.stars.delete(o.id)
          else g.stars.add(o.id)
          g.save()
        }
        break
      case 'locate':
        if (o) g.follow(o)
        return
      case 'relocate':
        if (o && isLot(o)) g.mode('move', o)
        return
      case 'bulldoze':
        if (o && isLot(o)) {
          g.commit(w.lots.filter((l) => l !== o))
          this.note('已拆除，可按 Ctrl + Z 撤销')
        }
        return
      case 'kind':
        if (this.panel || g.tool !== 'build') {
          this.panel = ''
          g.mode('build')
        }
        g.zone = null
        g.kind = x as Kind
        g.turn = 0
        g.lastX = -1
        this.refresh()
        if (w.lots.length > 45 || isSite(x)) g.findPad()
        return
      case 'find':
        g.findPad()
        return
      case 'rotate':
        g.rotate()
        break
      case 'undo':
      case 'redo':
        g.undo(a === 'redo')
        break
      case 'save':
        this.note(g.save('manual') ? '已保存到手动存档' : '无法写入本地存档，请使用导出')
        break
      case 'export':
        download(
          new Blob([encode(g.state())], { type: 'application/json' }),
          'Carrick-Utopia-晴屿湾-V' + metadata.version + '.json',
        )
        break
      case 'import':
        by('file').click()
        break
      case 'menu':
        if (!g.save()) {
          this.note('存储空间不足，请先导出存档')
          return
        }
        location.reload()
        return
      case 'backup':
      case 'restore': {
        const dest = a === 'restore' ? read('manual') : read('backup')
        if (!dest) {
          this.note('未找到有效存档')
          break
        }
        if (!g.save('backup') && !confirm('浏览器无法自动备份，仍要切换城市吗？')) return
        this.panel = ''
        g.load(dest)
        this.note('城市已载入')
        break
      }
    }
    this.refresh()
  }
  bind() {
    const g = this.g,
      el = g.canvas,
      c = g.camera
    let down = false,
      dx = 0,
      dy = 0,
      right = false,
      moved = false,
      lastX = 0,
      lastY = 0
    const fingers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const gap = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    el.oncontextmenu = (e) => e.preventDefault()
    el.onpointerdown = (e) => {
      if (e.button !== 0 && e.button !== 2 && e.button !== 1) return
      if (this.hidden && e.pointerType === 'touch') {
        this.hide()
        return
      }
      if (this.fixedName) {
        this.fixedName = ''
        by('fixedTitle').hidden = true
      }
      el.setPointerCapture(e.pointerId)
      if (g.section || roadEditor(g.tool)) {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (fingers.size > 1) {
          pinch = gap()
          moved = true
          g.lastX = -1
          return
        }
      }
      down = true
      moved = false
      dx = lastX = e.clientX
      dy = lastY = e.clientY
      right = e.button === 2
      if (this.panel) {
        this.panel = ''
        this.refresh()
        moved = true
      }
    }
    el.onpointermove = (e) => {
      const x = e.clientX,
        y = e.clientY
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x, y })
      if (fingers.size > 1) {
        const current = gap()
        if (current > 2 && pinch > 2) {
          const zoom = -Math.log(current / pinch)
          if (g.section) g.section.magnify(zoom / 0.00165)
          else if (roadEditor(g.tool)) {
            const [a, b] = [...fingers.values()]
            c.zoom(zoom / 0.00134, (a.x + b.x) / 2, (a.y + b.y) / 2)
          }
        }
        pinch = current
        return
      }
      if (g.section) {
        const v = g.section
        if (down) {
          if (Math.hypot(x - dx, y - dy) > 4) moved = true
          if (moved && !right) v.pan((x - lastX) / innerWidth, (y - lastY) / innerHeight)
          lastX = x
          lastY = y
        } else if (!this.hidden) el.style.cursor = v.pick(x, y, innerWidth, innerHeight) ? 'pointer' : ''
        return
      }
      g.lastX = x
      g.lastY = y
      if (down) {
        if (Math.hypot(x - dx, y - dy) > 4) moved = true
        if (moved) {
          const cut = c.tour || c.airwatch || c.following || c.seat
          if (right || c.street) c.rotate(x - lastX, y - lastY)
          else c.pan(x - lastX, y - lastY)
          if (cut && !c.following && !c.seat) this.refresh()
        }
        lastX = x
        lastY = y
      }
    }
    el.onpointerleave = () => {
      if (!down) g.lastX = -1
    }
    el.onpointerup = (e) => {
      fingers.delete(e.pointerId)
      if (roadEditor(g.tool) && fingers.size) {
        down = false
        return
      }
      if (g.section && down) {
        if (fingers.size) {
          moved = true
          down = false
          return
        }
        down = false
        if (right && Math.abs(e.clientX - dx) > 25) {
          this.action(e.clientX > dx ? 'cutRight' : 'cutLeft')
        } else if (!moved && !this.hidden) {
          g.section.hot = g.section.pick(e.clientX, e.clientY, innerWidth, innerHeight)
          this.tick(true)
        }
        return
      }
      if (!down) return
      down = false
      if (roadEditor(g.tool) && (e.button === 1 || Math.hypot(e.clientX - dx, e.clientY - dy) > 4)) return
      if (!moved) {
        if (right) {
          if (g.kind || g.moving || roadEditor(g.tool)) this.escape()
        } else if (!this.hidden && !c.street) g.click(e.clientX, e.clientY)
      }
    }
    el.onpointercancel = () => {
      down = false
      fingers.clear()
    }
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (g.section) {
          g.section.magnify(
            e.deltaY * (e.deltaMode === 1 ? 20 : 1),
            e.clientX / innerWidth,
            e.clientY / innerHeight,
          )
          return
        }
        const was = c.tour || c.airwatch
        c.zoom(e.deltaY * (e.deltaMode === 1 ? 20 : 1), e.clientX, e.clientY)
        if (was) this.refresh()
      },
      { passive: false },
    )
    addEventListener('keydown', (e) => {
      const field = e.target as HTMLElement | null
      if (field?.dataset?.do === 'lifeMode' && e.code === 'Space') return
      const editing = field && (field.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(field.tagName))
      if ((e.code === 'KeyY' || e.code === 'KeyU' || e.code === 'KeyO') && (editing || e.isComposing)) return
      if (this.board.open) {
        if ((e.code === 'KeyK' || e.code === 'KeyY' || e.code === 'KeyU' || e.code === 'KeyO') && !e.ctrlKey && !e.metaKey && !e.altKey &&
            !e.repeat && !e.isComposing && !editing) {
          e.preventDefault()
          const tab = e.code === 'KeyO' ? 14 : e.code === 'KeyU' ? 13 : e.code === 'KeyY' ? 12 : 11
          if (this.board.tab === tab) this.board.close()
          else this.board.show(tab)
          return
        }
        if (
          e.code === 'Escape' ||
          (e.code === 'KeyM' && (e.target as Element)?.tagName !== 'INPUT' && !e.repeat)
        ) {
          e.preventDefault()
          this.board.close()
        }
        return
      }
      if (this.panel === 'census' && (e.target as HTMLElement)?.tagName === 'INPUT' && e.code !== 'Escape')
        return
      if (this.catalog.open) {
        if (e.isComposing) return
        if (
          e.code === 'Escape' ||
          (e.code === 'KeyG' && !e.repeat && (e.target as HTMLElement)?.tagName !== 'INPUT')
        ) {
          e.preventDefault()
          this.catalog.close()
        }
        return
      }
      if (e.code === 'Escape') {
        if (roadEditor(g.tool)) {
          down = false
          if (e.repeat) return
        }
        this.escape()
        return
      }
      if (g.section) {
        if (e.ctrlKey || e.metaKey) {
          if (e.code === 'KeyS') {
            e.preventDefault()
            this.action('save')
          }
          return
        }
        const keys: Record<string, string> = {
          KeyI: 'cutBack',
          KeyQ: 'cutLeft',
          KeyR: 'cutRight',
          ArrowLeft: 'cutLeft',
          ArrowRight: 'cutRight',
          KeyE: 'cutWalk',
          KeyH: 'hide',
          KeyP: 'photo',
          Space: 'cutPause',
          Home: 'cutReset',
          KeyV: 'cutPlan',
          Equal: 'cutPlus',
          Minus: 'cutMinus',
        }
        if (e.code === 'PageUp' || e.code === 'PageDown') {
          const next = g.section.floor + (e.code === 'PageUp' ? 1 : -1)
          if (next >= 0 && next < roomsOf(g.section.lot).length) this.action('cutFloor-' + next)
          e.preventDefault()
          return
        }
        if (keys[e.code]) {
          e.preventDefault()
          if (!e.repeat) this.action(keys[e.code])
        }
        return
      }
      if (e.code === 'KeyI' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        this.action('cutOpen')
        return
      }
      if (
        c.activity &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        [
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ShiftLeft',
          'ShiftRight',
        ].includes(e.code)
      ) {
        e.preventDefault()
        c.keys.add(e.code)
        return
      }
      if (c.street && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const v = c.street
        if (g.world.coupe.active && ['KeyP','KeyV','KeyF','KeyE','ArrowDown'].includes(e.code)) {
          e.preventDefault()
          if (e.repeat) return
          if (e.code === 'ArrowDown') c.keys.add(e.code)
          else this.action(e.code === 'KeyP' ? 'parkCar' : e.code==='KeyV'?'perspective':'stepOut')
          return
        }
        if (!['KeyH', 'KeyP', 'Space', 'Home'].includes(e.code)) {
          if (e.repeat) return
          if (v.hall && ['KeyE', 'KeyF'].includes(e.code)) return
          if (e.code === 'KeyE') {
            this.action(v.building ? 'leave' : 'enter')
            return
          }
          if (e.code === 'KeyF') {
            this.action(v.car ? 'stepOut' : v.building ? 'sit' : 'drive')
            return
          }
          if (e.code === 'KeyQ' && v.car) {
            this.action('cruise')
            return
          }
          if (
            [
              'KeyW',
              'KeyA',
              'KeyS',
              'KeyD',
              'KeyR',
              'ArrowLeft',
              'ArrowRight',
              'ArrowUp',
              'ShiftLeft',
              'ShiftRight',
            ].includes(e.code)
          ) {
            e.preventDefault()
            if (v.car && ['KeyA', 'KeyD', 'KeyR', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
              const dir =
                e.code === 'KeyA' || e.code === 'ArrowLeft'
                  ? 'left'
                  : e.code === 'KeyD' || e.code === 'ArrowRight'
                    ? 'right'
                    : e.code === 'KeyR'
                      ? 'ramp'
                      : 'straight'
              if (!g.world.steer(dir)) this.note('当前路段无法向该方向转弯', 1250)
              this.tick(true)
            } else c.keys.add(e.code)
          }
          return
        }
      }
      if (e.ctrlKey || e.metaKey) {
        if (c.street && e.code !== 'KeyS') return
        if (['KeyZ', 'KeyY', 'KeyS'].includes(e.code)) {
          e.preventDefault()
          this.action(e.code === 'KeyS' ? 'save' : e.code === 'KeyY' || e.shiftKey ? 'redo' : 'undo')
        }
        return
      }
      if (e.altKey || e.repeat) return
      if (roadEditor(g.tool) && e.code.startsWith('Digit')) {
        const tool = (g.tool === 'plan' ? planTools : trafficTools)[Number(e.code.slice(5)) - 1]
        if (tool) {
          e.preventDefault()
          down = false
          this.action(g.tool + 'Tool-' + tool)
        }
        return
      }
      const map: Record<string, string> = {
        KeyH: 'hide',
        KeyP: 'photo',
        KeyR: 'rotate',
        Space: 'pause',
        Home: 'home',
        KeyT: 'tour',
        KeyM: 'board',
        KeyK: 'life',
        KeyY: 'economy',
        KeyU: 'board-13',
        KeyO: 'board-14',
        KeyN: 'coupe',
        KeyB: 'build',
        KeyL: 'plan',
        KeyJ: 'traffic',
        KeyG: 'catalog',
      }
      if (map[e.code]) {
        e.preventDefault()
        this.action(map[e.code])
        return
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        if (c.tour || c.airwatch || c.following || c.seat) {
          c.stop()
          this.refresh()
        }
        c.keys.add(e.code)
      }
    })
    addEventListener('keyup', (e) => c.keys.delete(e.code))
    addEventListener('blur', () => {
      fingers.clear()
      down = false
      c.keys.clear()
    })
  }
}
function gCursor(canvas: HTMLCanvasElement, hide: boolean) {
  canvas.style.cursor = hide ? 'none' : ''
}
