import type { Dog } from './pets.ts'
import type { Game } from './game.ts'
import { icon } from './icons.ts'
import { room } from './interiors.ts'
import { district, type Lot } from './city.ts'
import { titleOf, numberOf } from './designs.ts'
import { roomsOf } from './sectionRooms.ts'
import { unitCount, dwelling } from './units.ts'
import { clock } from './math.ts'
import { type Section } from './sectionView.ts'
import { opened } from './venues.ts'

const button = (action: string, label: string, glyph = '', title = label, active = false) =>
  `<button type="button" data-do="${action}" class="${active ? 'current' : ''}" title="${title}" aria-label="${title}"${active ? ' aria-pressed="true"' : ''}>${glyph ? icon(glyph, 18) : ''}${label}</button>`
export function switcher(inside: boolean) {
  return (
    '<div class="angle-switch" role="group" aria-label="建筑视角">' +
    button(
      inside ? 'cutBack' : 'locate',
      '外观',
      'home',
      inside ? '返回外观 · Esc' : '聚焦建筑外观',
      !inside,
    ) +
    button('cutOpen', '内部', 'layers', inside ? '2.5D 室内剖视' : '查看 2.5D 内部 · I', inside) +
    '</div>'
  )
}
function levels(l: Lot, v: Section) {
  const names = roomsOf(l)
  return names.map((name, i) => button('cutFloor-' + i, name, '', name, i === v.floor)).join('')
}
export function sectionHTML(v: Section, pet?: Dog) {
  const l = v.lot,
    units = unitCount(l),
    live = room(l)
  const selects =
    units > 1
      ? '<div class="cutUnits">' +
        Array.from({ length: units }, (_, j) =>
          button(
            'cutUnit-' + j,
            String.fromCharCode(65 + j) + ' 户',
            '',
            String.fromCharCode(65 + j) + ' 户',
            v.unit === j,
          ),
        ).join('') +
        '</div>'
      : ''
  return `<header class="cutTop">
  <div class="cutName"><div class="cutMark">${icon('layers', 22)}</div><div><b>${titleOf(l)}</b><small>${district(l)} · ${numberOf(l)}</small></div></div>
  ${switcher(true)}
  <div class="cutTime"><time id="cutTime"></time>${button('cutPause', '', 'pause', '暂停或继续 · 空格')}${button('cutSpeed', '1×', '', '切换速度')}${button('cutPhoto', '', 'camera', '拍照 · P')}</div>
 </header>
 <div class="cutLevel"><div class="cutRow">${live ? '' : '<em>示意</em>'}${levels(l, v)}</div>${selects}</div>
 <div id="cutPerson" hidden><button data-do="cutFollow" type="button"><b></b><small></small>${icon('follow', 16)}</button></div>
 <footer class="cutControls">
 ${
   pet
     ? '<div class="cutPet cutRow"><div><b>' +
       pet.name +
       '</b><small id="dogStatus"></small></div>' +
       button('pet-come', '唤来') +
       button('pet-pat', '摸摸') +
       button('pet-ball', '抛球') +
       button('pet-food', '喂食', '', '消耗一份鲜食') +
       '</div>'
     : ''
 }
 <div class="cutActions">
  ${button('cutLeft', '', 'spin', '向左转 90° · Q')}${button('cutRight', '', 'spin', '向右转 90° · R')}
  <i></i>${button('cutMinus', '', 'minus', '缩小')}${button('cutReset', '', 'full', '重置视角')}${button('cutPlus', '', 'plus', '放大')}
  <i></i>${button('cutPlan', v.plan ? '斜视' : '俯视', '', v.plan ? '恢复斜视' : '垂直俯视', v.plan)}
  ${v.plan ? '' : button('cutLow', v.low ? '还原墙' : '矮墙', '', '切换矮墙', v.low)}
  ${dwelling(l) ? button('cutLight', '', 'sun', '切换这户的灯光', v.nearLight) : ''}
  ${live ? '<i></i>' + button('cutWalk', '走进去', 'walk', '进入当前室内 · E') : ''}
 </div>
 <div id="cutInfo"></div>
 </footer>`
}
export function tickSection(g: Game, refresh: boolean) {
  const v = g.section!,
    el = document.getElementById('cutPanel')!,
    w = g.world
  const link = el.querySelector<HTMLElement>('#cutPerson')!
  const target = v.people.find((a) => a.p === v.hot)
  link.hidden = !target
  if (target) {
    const x = (target.head.x + 1) * 0.5 * innerWidth,
      y = (1 - target.head.y) * 0.5 * innerHeight
    link.style.left = Math.min(innerWidth - 92, Math.max(92, x)) + 'px'
    link.style.top = Math.max(162, Math.min(innerHeight - 92, y - 15)) + 'px'
    const b = link.querySelector('b')!,
      s = link.querySelector('small')!
    if (b.textContent !== target.p.name) b.textContent = target.p.name
    if (s.textContent !== target.p.action + ' · 跟随') s.textContent = target.p.action + ' · 跟随'
  }
  if (!refresh) return
  const text = (key: string, s: string) => {
    const a = el.querySelector(key)
    if (a && a.textContent !== s) a.textContent = s
  }
  text('#cutTime', clock(w.minutes))
  text('[data-do="cutSpeed"]', (w.speed || 0) + '×')
  const pause = el.querySelector('button[data-do="cutPause"]')!
  const key = w.speed ? 'pause' : 'play'
  if (pause.getAttribute('data-state') !== key) {
    pause.setAttribute('data-state', key)
    pause.innerHTML = icon(key, 18)
  }
  el.querySelector('[data-do="cutLight"]')?.classList.toggle('current', v.nearLight)
  const l = v.lot
  const pet = !v.floor && w.pets.at(l, v.unit)
  if (pet) text('#dogStatus', pet.label)
  let status = ''
  if (room(l)) {
    if (!dwelling(l)) status = (opened(l, w.minutes) ? '营业中' : '休息中') + '　·　'
    status += v.people.length ? '本层 ' + v.people.length + ' 人　·　点选人物可跟随' : '本层暂时无人'
  } else {
    const present = w.people.filter((p) => p.at === l).length
    status = '代表性空间　·　整处到访 ' + present + ' 人'
  }
  text('#cutInfo', status)
}
