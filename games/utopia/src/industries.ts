import { district, type Lot } from './city.ts'
import type { Simulation } from './simulation.ts'

export const sectorNames = ['商贸物流', '文旅休闲', '科教服务']

export function sector(l?: Lot): number {
  if (!l || ['shop', 'mall', 'market', 'depot', 'bikes'].includes(l.kind)) return 0
  if (['park', 'garden', 'wheel', 'hotel', 'marina', 'needle', 'shell'].includes(l.kind)) return 1
  return 2
}

const bound = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v))

export class Industries {
  focus = -1
  levels: number[] = [100, 100, 100]

  multiplier(l?: Lot): number {
    return this.levels[sector(l)] / 100
  }

  // Use only the last closed quarter. The next payroll and orders respond
  // together, independent of settlement order within a sector.
  update(w: Simulation): void {
    const money = w.money
    const groups = sectorNames.map(() => ({
      sites: 0,
      staff: 0,
      losses: 0,
      output: 0,
      capacity: 0,
      districts: new Set<string>(),
    }))
    for (const l of w.jobs) {
      const f = money.firms.get(l.id)
      if (!f) continue
      const g = groups[sector(l)]
      g.sites++
      g.staff += f.staff
      g.losses += Number(f.profit < 0)
      g.output += f.sales
      g.capacity += 1100 + f.staff * 8000 + (f.level - 1) * 500
      if (f.staff) g.districts.add(district(l))
    }

    let workers = 0,
      income = 0,
      adults = 0
    for (const p of w.people) {
      if (p.age < 18 || p.job === '大学生') continue
      adults++
      const a = money.account(p.id)
      if (a.gross) workers++
      income += a.gross - a.tax - a.rent
    }
    const purchasing = money.last ? bound(income / Math.max(1, adults) / 3600 - 1, 0.8) : 0
    const employment = money.last ? workers / Math.max(1, adults) - 0.85 : 0
    const funding = [money.funded('commerce'), money.funded('transit'), money.funded('services')]
    const taxes = [money.policy.sales - 5, money.policy.business - 15, money.policy.income - 10]
    this.levels = groups.map((g, i) => {
      const focus = this.focus < 0 ? 0 : this.focus === i ? 18 : -9
      const market = money.last && g.capacity ? bound(g.output / g.capacity - 1, 0.6) * 12 : 0
      const reach = g.sites ? Math.min(5, g.districts.size) - (12 * g.losses) / g.sites : -8
      const demand = purchasing * [16, 20, 8][i] + employment * 12
      const support = (funding[i] - 100) * 0.12 - taxes[i] * 0.45
      const cycle = 24 * Math.sin(w.life.quarter * 0.72 + i * 1.55)
      const target = focus + market + reach + demand + support + cycle
      return 100 + Math.round(bound((this.levels[i] - 100) * 0.55 + target * 0.45, 40))
    })
  }
}
