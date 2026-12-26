import { districtShore, gate, reclaimed, type RoadLink } from './planning.ts'
import type { Simulation } from './simulation.ts'

export function blueprintMap(w: Simulation): string {
  const stage = w.era.stage
  const shore = (s: number) =>
    districtShore(s)
      .map(([x, z]) => `${x - 340},${z + 644}`)
      .join(' ')
  const links = (roads: readonly RoadLink[]) =>
    roads.map(({ a, b }) => `M${a.x - 340} ${a.z + 644}L${b.x - 340} ${b.z + 644}`).join('')
  const roads = links([{ a: { x: 260, z: gate.z }, b: gate }, ...w.roads])
  const raised = links([...w.mobility.rapid, ...w.mobility.raised])
  const lots = w.lots
    .filter((l) => reclaimed(l, stage))
    .map((l) => {
      const color =
        l.kind === 'park'
          ? '#579852'
          : l.kind === 'shop' || l.kind === 'hotel'
            ? '#d4784b'
            : l.kind === 'tower'
              ? '#486b97'
              : l.kind === 'villa' || l.kind === 'flats'
                ? '#288e81'
                : '#906d96'
      return `<rect x="${l.x - 344}" y="${l.z + 640}" width="8" height="8" rx="2" fill="${color}"/>`
    })
    .join('')
  const next = ['东岬港', '星湾里'][stage]
  const title = '潮汐新城路网与地块' + (next ? '，橙色虚线标示拟扩建的' + next : '，两区已开放')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 206" width="100%" style="display:block;height:auto" role="img" aria-label="${title}" fill="#fff9df" font-size="10" font-weight="600">
    <defs>
      <pattern id="utSea" width="32" height="14" patternUnits="userSpaceOnUse"><path d="M2 6q4 3 8 0t8 0" fill="none" stroke="#96d8cb" opacity=".29"/></pattern>
      <pattern id="utLand" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#c4e4ce"/><path d="M0 20V0H20" fill="none" stroke="#91c1a6"/></pattern>
    </defs>
    <rect width="300" height="206" rx="12" fill="#236771"/>
    <rect width="300" height="206" fill="url(#utSea)"/>
    <g transform="translate(52 16) scale(.7)" stroke-linejoin="round">
      <polygon points="${shore(stage)}" fill="none" stroke="#88d3c7" opacity=".55" stroke-width="13"/>
      ${next ? `<polygon points="${shore(stage + 1)}" fill="#ffe2ac" stroke="#ff944a" stroke-width="3" stroke-dasharray="7 4"/>` : ''}
      <polygon points="${shore(stage)}" fill="url(#utLand)" stroke="#fff9df" stroke-width="4"/>
      ${stage ? '<path d="M200 60V240" stroke="#689a83" stroke-dasharray="4 4"/>' : ''}
      ${stage === 2 ? '<path d="M0 60H280" stroke="#689a83" stroke-dasharray="4 4"/>' : ''}
      ${lots}
      <g fill="none" stroke-linecap="round">
        <path d="${roads}" stroke="#517e80" stroke-width="7"/>
        <path d="${roads}" stroke="#fffdf0" stroke-width="4"/>
        <path d="${raised}" stroke="#284869" stroke-width="6"/>
        <path d="${raised}" stroke="#ffbb63" stroke-width="2"/>
      </g>
      <circle cx="20" cy="160" r="5" fill="#ed7743" stroke="white" stroke-width="2"/>
    </g>
    <text x="9" y="119">西桥</text>
    <text x="97" y="199">潮汐新城</text>
    <text x="203" y="199">东岬港</text>
    ${stage ? '<text x="135" y="12">星湾里</text>' : ''}
    ${next ? `<g transform="translate(${stage ? '150 37' : '220 121'})" fill="#873e1b" text-anchor="middle"><text y="-2">${next}</text><text y="12">拟扩建</text></g>` : ''}
    <text x="276" y="22" text-anchor="middle">N</text>
    <path d="M276 26l-7 20 7-5 7 5Z"/><path d="M276 26v15l7 5Z" fill="#ffab58"/>
    <path d="M9 185v4h35v-4" stroke="#fff9df" fill="none"/><text x="13" y="182">50 m</text>
  </svg>`
}
