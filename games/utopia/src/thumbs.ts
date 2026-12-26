import { type Lot, built, civic, plans, type Kind } from './city.ts'
import { designCount, design } from './designs.ts'
import { facilities } from './landmarks.ts'
export const variants = Object.keys(plans)
  .filter((k) => !civic(k))
  .flatMap((k) => Array.from({ length: designCount(k as Kind) }, (_, i) => k + '-' + i))
export const cells = [...variants, 'planned', 'crane', ...new Set(facilities.map((f) => f.image))]
export function imageOf(l: Lot) {
  return built(l) ? l.kind + '-' + design(l) : l.growth?.progress ? 'crane' : 'planned'
}
export function tile(key: string) {
  const kind = key.split('-')[0]
  if (civic(kind)) {
    const [color, sign] = {
      hospital: ['#148c7c', '医'],
      police: ['#3163ad', '警'],
      fire: ['#d34d33', '消'],
      school: ['#b2692f', '学'],
    }[kind]
    return `<svg class="lot-model" aria-hidden="true" viewBox="0 0 80 66" style="background:none">
    <path fill="#cadece" d="M2 47L39 28L78 45L40 64Z"/><path fill="#f5ebd7" d="M10 17L45 26V58L10 47Z"/>
    <path fill="${color}" d="M10 17L34 7L70 15L45 28ZM45 28L70 15V45L45 58Z"/>
    <path stroke="#52808d" stroke-width="5" d="M14 29L23 32M14 38L23 41M34 55V42"/>
    <circle cx="39" cy="22" r="13" fill="${color}" stroke="white" stroke-width="2"/><text x="39" y="27" font-size="15" font-weight="700" fill="white" text-anchor="middle">${sign}</text></svg>`
  }
  if (/^works[0-3]$|^ride[0-6]$/.test(key))
    return '<i class="lot-model photoTile ' + key + '" aria-hidden="true"></i>'

  const id = Math.max(0, cells.indexOf(key))
  return (
    '<i class="lot-model" aria-hidden="true" style="background-position:' +
    ((id % 7) * 100) / 6 +
    '% ' +
    (Math.floor(id / 7) * 100) / 7 +
    '%"></i>'
  )
}
