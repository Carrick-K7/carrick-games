// Money is recorded in whole bay dollars. A settlement is one life season.
export const policyBounds = {
  income: [0, 28, 10],
  business: [0, 35, 15],
  sales: [0, 20, 5],
  housing: [0, 150, 100],
  commerce: [0, 150, 100],
  transit: [0, 150, 100],
  services: [0, 150, 100],
} as const
export type PolicyKey = keyof typeof policyBounds
export type Policy = Record<PolicyKey, number>
export const standardPolicy = (): Policy =>
  Object.fromEntries(Object.entries(policyBounds).map(([k, b]) => [k, b[2]])) as Policy
export type Wallet = {
  cash: number
  gross: number
  tax: number
  rent: number
  spent: number
  aid: number
  arrears: number
  purchases: number
}
export type Firm = {
  id: number
  mode: number
  cash: number
  staff: number
  stock: number
  units: number
  orders: number
  receipts: number
  sales: number
  cost: number
  payroll: number
  tax: number
  profit: number
  level: number
  losses: number
  grants: number
}
export type Period = {
  quarter: number
  population: number
  payroll: number
  spending: number
  income: number
  business: number
  sales: number
  housing: number
  commerce: number
  transit: number
  services: number
  opening: number
  closing: number
  rent: number
  arrears: number
  capital?: number
  medianPrice: number
}
export type Ledger = {
  quarter: number
  balance: number
  policy: Policy
  wallets: Wallet[]
  firms: Firm[]
  history: Period[]
  pending: number
  committed?: number
}
export const wallet = (): Wallet => ({
  cash: 0,
  gross: 0,
  tax: 0,
  rent: 0,
  spent: 0,
  aid: 0,
  arrears: 0,
  purchases: 0,
})
export const enterprise = (id: number): Firm => ({
  id,
  mode: 1,
  cash: 28000,
  staff: 0,
  stock: 30,
  units: 0,
  orders: 0,
  receipts: 0,
  sales: 0,
  cost: 0,
  payroll: 0,
  tax: 0,
  profit: 0,
  level: 1,
  losses: 0,
  grants: 0,
})
export const period = (): Period => ({
  quarter: 0,
  population: 0,
  payroll: 0,
  spending: 0,
  income: 0,
  business: 0,
  sales: 0,
  housing: 0,
  commerce: 0,
  transit: 0,
  services: 0,
  opening: 0,
  closing: 0,
  rent: 0,
  arrears: 0,
  medianPrice: 0,
})
export const revenue = (b: Period) => b.income + b.sales + b.business
export const expense = (b: Period) => b.commerce + b.housing + b.services + b.transit + (b.capital ?? 0)
function verify(condition: unknown): asserts condition {
  if (!condition) throw Error('城市账本损坏，未导入')
}
function integer(n: number, min = 0, max = 9e12) {
  verify(Number.isSafeInteger(n) && n >= min && n <= max)
  return n
}
function fields<T extends Record<string, number>>(o: T, sample: T, signed: string[] = []) {
  verify(o && typeof o === 'object' && !Array.isArray(o))
  for (const key of Object.keys(sample)) integer(o[key], signed.includes(key) ? -9e12 : 0)
  verify(Object.keys(o).length === Object.keys(sample).length)
  return { ...o }
}
export function parseLedger(raw: unknown, quarter: number, count: number): Ledger | undefined {
  if (raw === undefined) return
  const data = raw as Ledger
  verify(data && data.quarter === quarter)
  const policy = fields(data.policy, standardPolicy())
  for (const k of Object.keys(policy) as PolicyKey[]) {
    const [lo, hi] = policyBounds[k]
    integer(policy[k], lo, hi)
  }
  verify(Array.isArray(data.wallets) && data.wallets.length === count)
  const wallets = data.wallets.map((a) => fields(a, wallet()))
  verify(Array.isArray(data.firms) && data.firms.length <= 4096)
  const seen = new Set<number>()
  const firms = data.firms.map((f) => {
    const row = fields(f, enterprise(0), ['cash', 'profit'])
    integer(row.id, 0, 2147483647)
    verify(!seen.has(row.id))
    seen.add(row.id)
    integer(row.mode, 0, 2)
    integer(row.level, 1, 5)
    integer(row.stock, 0, 500000)
    integer(row.staff, 0, count)
    return row
  })
  verify(Array.isArray(data.history) && data.history.length <= 20)
  const history = data.history.map((b, i) => {
    const entry = fields(b, b?.capital === undefined ? period() : { ...period(), capital: 0 }) as Period
    verify(entry.quarter === quarter - data.history.length + i + 1)
    verify(entry.opening + revenue(entry) - expense(entry) === entry.closing)
    if (i > 0) verify(entry.opening === data.history[i - 1].closing)
    return entry
  })
  const balance = integer(data.balance)
  const committed = data.committed === undefined ? 0 : integer(data.committed, 0, 1000000)
  if (history.length) verify(balance + committed === history.at(-1)!.closing)
  return { quarter, ...(committed ? { committed } : {}), balance, policy, wallets, firms, history, pending: integer(data.pending) }
}
