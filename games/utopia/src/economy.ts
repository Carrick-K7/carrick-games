import { dist } from './math.ts'
import { type Lot } from './city.ts'
import type { Simulation, Person } from './simulation.ts'
import { homeQuote } from './property.ts'
import { wage, sector } from './wages.ts'
import {
  standardPolicy,
  enterprise,
  wallet,
  period,
  expense,
  revenue,
  policyBounds,
  type Ledger,
  type PolicyKey,
  type Period,
  type Wallet,
  type Firm,
} from './finance.ts'

const percent = (sum: number, rate: number) => Math.floor((sum * rate) / 100)
export const retail = (l: Lot) => ['shop', 'mall', 'market'].includes(l.kind)
export const unitPrice = [52, 68, 92]
export class Economy {
  quarter = 0
  policy = standardPolicy()
  balance = 500000
  history: Period[] = []
  private wallets: Wallet[] = []
  firms = new Map<number, Firm>()
  private pending = 0
  committed = 0
  // Reserve capital now so the same funds cannot be spent twice. The next
  // closing statement includes the expense alongside ordinary programmes.
  invest(cost: number) {
    if (!Number.isSafeInteger(cost) || cost <= 0 || cost > this.balance) return false
    this.balance -= cost
    this.committed += cost
    return true
  }
  private starting(p: Person) {
    return { ...wallet(), cash: p.age >= 18 ? 8000 + ((p.id * 4711) % 8000) : 0 }
  }
  account(id: number): Wallet {
    return this.wallets[id] ?? wallet()
  }
  get last() {
    return this.history.at(-1)
  }
  connect(w: Simulation) {
    for (let i = this.wallets.length; i < w.profiles.length; i++)
      this.wallets.push(this.starting(w.profiles[i]))
    const sites = new Set(w.jobs.map((l) => l.id))
    for (const id of this.firms.keys()) if (!sites.has(id)) this.firms.delete(id)
    for (const l of w.jobs)
      if (!this.firms.has(l.id)) this.firms.set(l.id, { ...enterprise(l.id), stock: retail(l) ? 320 : 0 })
    for (const f of this.firms.values()) f.staff = 0
    for (const p of w.people)
      if (p.work && p.work !== p.home && p.age >= 18 && p.job !== '大学生') {
        const f = this.firms.get(p.work.id)
        if (f) f.staff++
      }
  }
  load(w: Simulation, data?: Ledger) {
    this.quarter = w.life.quarter
    if (data) {
      this.balance = data.balance
      this.history = data.history.map((b) => ({ ...b }))
      this.pending = data.pending
      this.committed = data.committed ?? 0
      this.policy = { ...data.policy }
      this.wallets = data.wallets.map((a) => ({ ...a }))
      this.firms = new Map(data.firms.map((f) => [f.id, { ...f }]))
    }
    this.connect(w)
  }
  snapshot(): Ledger {
    return {
      quarter: this.quarter,
      balance: this.balance,
      policy: { ...this.policy },
      history: this.history.map((b) => ({ ...b })),
      pending: this.pending,
      ...(this.committed ? { committed: this.committed } : {}),
      wallets: this.wallets.map((a) => ({ ...a })),
      firms: [...this.firms.values()].map((f) => ({ ...f })),
    }
  }
  set(key: PolicyKey, value: number) {
    const bound = policyBounds[key]
    if (!Array.isArray(bound) || !Number.isInteger(value) || value < bound[0] || value > bound[1]) return false
    this.policy[key] = value
    return true
  }
  manage(id: number, mode: number) {
    const f = this.firms.get(id)
    if (!f || !Number.isInteger(mode) || mode < 0 || mode > 2) return false
    f.mode = mode
    return true
  }
  buy(p: Person, l: Lot, quantity = 1) {
    const f = this.firms.get(l.id),
      a = this.wallets[p.id]
    if (!a || !f || !retail(l) || !p.home || p.age < 18 || !Number.isSafeInteger(quantity) || quantity < 1)
      return 0
    const price = unitPrice[f.mode],
      qty = Math.min(f.stock, quantity, Math.floor(a.cash / price))
    if (!qty) return 0
    const paid = price * qty,
      tax = percent(paid, this.policy.sales)
    a.cash -= paid
    a.purchases += paid
    f.stock -= qty
    f.orders += qty
    f.receipts += paid - tax
    f.cash += paid - tax
    this.pending += tax
    return paid
  }
  // Streets and buildings still grow in real simulation time. Only funded
  // programmes can change the rate, preserving the pre-budget starting pace.
  funded(key: 'housing' | 'commerce' | 'services' | 'transit') {
    const b = this.last
    if (!b || !b.population) return 100
    const cost = key === 'transit' ? 170 : key === 'services' ? 210 : key === 'housing' ? 190 : 130
    return Math.round((b[key] * 100) / (b.population * cost))
  }
  pace(l: Lot) {
    if (!this.last) return 1
    const index = this.funded(l.growth?.zone === 'home' ? 'housing' : 'commerce')
    return 1 + (this.funded('transit') - 100) * 0.002 + (index - 100) * 0.003
  }
  quote(w: Simulation, l: Lot) {
    return homeQuote(w, l, this.funded('housing'))
  }
  private allocate(b: Period) {
    const needs = { housing: 190, commerce: 130, transit: 170, services: 210 }
    const funds = b.opening + b.income - (b.capital ?? 0)
    const estimate = Object.keys(needs) as (keyof typeof needs)[]
    const cost = (k: keyof typeof needs) => percent(b.population * needs[k], this.policy[k])
    const total = estimate.reduce((s, k) => s + cost(k), 0)
    for (const key of estimate) b[key] = Math.floor(cost(key) * Math.min(1, funds / Math.max(1, total)))
  }
  settle(w: Simulation) {
    if (this.quarter >= w.life.quarter) return
    this.quarter = w.life.quarter
    this.connect(w)
    if (w.era?.active) w.era.industries.update(w)
    const b = period()
    b.opening = this.balance + this.committed
    if (this.committed) b.capital = this.committed
    this.committed = 0
    b.quarter = this.quarter
    b.population = w.people.length
    const workers = new Map<number, number>()
    for (const p of w.people) {
      const a = this.wallets[p.id]
      a.gross = wage(w, p)
      a.tax = percent(a.gross, this.policy.income)
      a.cash += a.gross - a.tax
      b.payroll += a.gross
      b.income += a.tax
      if (p.work && a.gross && p.farm === undefined)
        workers.set(p.work.id, (workers.get(p.work.id) ?? 0) + a.gross)
    }
    this.allocate(b)
    const quotes = new Map(
      w.homes.map((l) => [
        l.id,
        homeQuote(w, l, b.population ? Math.round((b.housing * 100) / (b.population * 190)) : 100),
      ]),
    )
    const values = [...quotes.values()].map((v) => v.price).sort((a, b) => a - b)
    b.medianPrice = values[Math.floor(values.length / 2)] ?? 0
    const stores = w.jobs.filter(retail)
    const aid = Math.floor(
      b.housing / Math.max(1, w.people.filter((p) => p.age >= 18 && p.farm === undefined).length),
    )
    for (const p of w.people) {
      const a = this.wallets[p.id]
      const adult = p.age >= 18 && p.farm === undefined
      a.aid = adult ? aid : 0
      a.cash += a.aid
      const due = (adult ? (quotes.get(p.home!.id)?.rent ?? 0) : 0) + a.arrears
      a.rent = Math.min(a.cash, due)
      a.cash -= a.rent
      a.arrears = due - a.rent
      b.rent += a.rent
      b.arrears += a.arrears
      if (adult && stores.length && a.cash >= 52) {
        // Stock, price and walking distance influence which shop wins the order.
        const wish = Math.max(3, Math.floor((a.gross * 0.28 + 100 - Math.min(900, a.purchases)) / 68))
        let chosen: Lot | undefined,
          score = Infinity
        for (const shop of stores) {
          const f = this.firms.get(shop.id)!
          if (!f.stock || unitPrice[f.mode] > a.cash) continue
          const cost =
            dist(p.home!, shop) +
            unitPrice[f.mode] * 0.44 -
            f.level * 3 +
            ((shop.id * 13 + p.id * 43 + b.quarter) % 11)
          if (cost < score) {
            score = cost
            chosen = shop
          }
        }
        if (chosen) this.buy(p, chosen, wish)
      }
      a.spent = a.purchases
      b.spending += a.spent
      a.purchases = 0
    }
    b.sales = this.pending
    this.pending = 0
    const grant = Math.floor(b.commerce / Math.max(1, this.firms.size))
    for (const l of w.jobs) {
      const f = this.firms.get(l.id)!
      f.payroll = workers.get(l.id) ?? 0
      f.grants = grant
      const cycle = sector(l)
      const demand = 100 + Math.round(16 * Math.sin(0.62 * b.quarter + cycle.charCodeAt(0)))
      // Actual headcount already reflects occupancy. Remote work and local
      // contracts let a new office earn revenue before the rest of its block fills.
      const contacts = 0.92 + 0.08 * (l.growth?.fill ?? 1)
      const recovery = f.cash < 0 ? Math.min(-f.cash, f.payroll * 0.24 + 400) : 0
      const orders = Math.floor(
        recovery +
          (f.staff * 5300 + f.payroll * 0.48 + 1100) *
            demand *
            0.01 *
            (w.era?.active ? w.era.industries.multiplier(l) : 1) *
            contacts *
            (0.84 + 0.1 * f.mode + f.level * 0.04),
      )
      const target = retail(l) ? (120 + f.staff * 38 + f.level * 30) * [1.25, 1, 0.8][f.mode] : 0
      const budget = Math.max(0, Math.floor((f.cash + grant + orders - f.payroll) / 27))
      const refill = Math.min(budget, Math.max(0, Math.round(target) - f.stock))
      f.stock += refill
      f.units = f.orders
      f.sales = orders + f.receipts
      f.cost = refill * 27 + 400 + f.mode * 300 + f.level * 120
      const result = f.sales - f.cost - f.payroll
      f.tax = percent(Math.max(0, result), this.policy.business)
      f.profit = result - f.tax + grant
      f.cash += f.profit - f.receipts
      b.business += f.tax
      f.losses = f.profit < 0 ? f.losses + 1 : 0
      if (f.losses >= 2) f.level = Math.max(1, f.level - 1)
      if (f.profit > 3500 * f.level && f.cash >= 30000) f.level = Math.min(5, f.level + 1)
      f.orders = f.receipts = 0
    }
    this.balance = b.closing = b.opening + revenue(b) - expense(b)
    this.history.push(b)
    if (this.history.length > 20) this.history.shift()
  }
}
