import { type Lot, built, plans, type Kind } from './city.ts'
import { designCount, design } from './designs.ts'
import { facilities } from './landmarks.ts'
export const variants = Object.keys(plans).flatMap((k) =>
  Array.from({ length: designCount(k as Kind) }, (_, i) => k + '-' + i),
)
export const cells = [...variants, 'planned', 'crane', ...new Set(facilities.map((f) => f.image))]
export function imageOf(l: Lot) {
  return built(l) ? l.kind + '-' + design(l) : l.growth?.progress ? 'crane' : 'planned'
}
export function tile(key: string) {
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
