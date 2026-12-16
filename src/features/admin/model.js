import { partnerPreview } from '../partner/preview'
import { key, day } from '../distributor/data'
import { initial, storageKey, late, month } from '../developer/model'

export const uid = () => crypto.randomUUID()
export const by = (rows, id) => rows.find((r) => r.id === id)
export const sum = (rows, fn) => rows.reduce((v, r) => v + Number(fn(r) || 0), 0)
export const approved = (r) => r.status === 'Approved'
export const pending = (r) => r.status === 'Pending'
export const active = (p) => !['Cancelled', 'Completed'].includes(p.status)
export const roles = ['Distributor', 'Partner', 'Developer', 'Admin']
export const adminKey = 'applepai-admin-v1'
export function load() {
  const s = partnerPreview(),
    d = initial()
  const a = JSON.parse(sessionStorage.getItem(adminKey)) || {
    users: [
      {
        id: 'admin',
        name: 'Hrushikesh More',
        email: 'hrushi@example.com',
        role: 'Admin',
        status: 'Active',
      },
      { id: 'dist', role: 'Distributor', status: 'Active', area: s.profile.area },
      { id: 'dev', role: 'Developer', status: 'Active' },
      {
        name: 'Aarav Kulkarni',
        email: 'aarav@example.com',
        role: 'Developer',
        status: 'Active',
        id: 'dev2',
      },
    ],
    rules: [
      { id: 'crm', name: 'Salon CRM', price: 60000, partner: 10, distributor: 5 },
      { id: 'web', name: 'Salon website', price: 30000, partner: 8, distributor: 4 },
    ],
    invoices: [],
    receipts: [],
    requests: [],
    payouts: [],
    adjustments: [],
    expenses: ['Hosting', 'Office', 'Travel', 'Design', 'Software', 'Marketing'].map((category, i) => ({
      id: uid(),
      category,
      vendor: ['Cloud preview', 'Workspace', 'Field team', 'Studio', 'Tools', 'Media'][i],
      date: i ? month(-i) + '-08' : day(),
      amount: 8500 + i * 2200,
      status: i === 0 ? 'Pending' : 'Approved',
    })),
    content: [],
    messages: [],
    logs: [],
    sessions: [
      { id: 'current', name: 'Current preview session', status: 'Active' },
      { id: 'sample', name: 'Mobile preview', status: 'Active' },
    ],
    settings: {
      company: 'ApplePai',
      mfa: 'Required',
      approval: 'Manual review',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      site: 'ApplePai',
      support: 'support@example.com',
    },
    enquiries: [
      {
        id: 'AP-018',
        name: 'Nisha Patil',
        salon: 'Lotus Salon',
        topic: 'Product demo',
        locality: 'Pune',
        branches: 3,
        status: 'New',
        email: 'lotus@example.com',
      },
    ],
  }
  for (const r of JSON.parse(sessionStorage.getItem('applepai-public-inbox') || '[]').reverse())
    if (!by(a.enquiries, r.id)) a.enquiries.unshift(r)
  Object.assign(by(a.users, 'dist'), { name: s.profile.name, email: s.profile.email })
  Object.assign(by(a.users, 'dev'), { name: d.profile.name, email: d.profile.email })
  for (const u of a.users)
    if (u.role === 'Developer' && d.profiles?.[u.id])
      Object.assign(u, { name: d.profiles[u.id].name, email: d.profiles[u.id].email })
  for (const p of d.projects) p.developer ??= 'dev'
  for (const team of s.teams) team.distributor ??= 'dist'
  for (const deal of s.deals.filter(approved)) {
    const allocation = s.payments.find((p) => p.lead === deal.lead)
    if (allocation) allocation.sale = deal.id
    if (!by(a.invoices, deal.id)) {
      a.invoices.push({ id: deal.id, amount: deal.price, date: deal.created, lead: deal.lead })
      if (!a.initialized && /^(d|fieldDeal)\d+$/.test(deal.id)) {
        const i = a.invoices.length
        a.receipts.push({
          id: uid(),
          invoice: deal.id,
          amount: i % 3 ? deal.price : Math.round(deal.price / 2),
          reference: 'DEMO-' + i,
          date: deal.created,
          status: i === 1 ? 'Pending' : 'Verified',
        })
      }
    }
  }
  if (!a.initialized) {
    a.initialized = true
    const item = ledger({ s, d, a }).find((l) => l.available > 0)
    if (item)
      a.requests.push({
        id: uid(),
        item: item.id,
        name: item.name,
        amount: item.available,
        date: day(),
        status: 'Pending',
      })
  }
  return { s, d, a }
}
export function persist({ s, d, a }) {
  const entries = [
    [key, s],
    [storageKey, d],
    [adminKey, a],
  ].map(([k, v]) => [k, JSON.stringify(v), sessionStorage.getItem(k)])
  try {
    for (const [k, v] of entries) sessionStorage.setItem(k, v)
  } catch (e) {
    for (const [k, , old] of entries)
      old === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, old)
    throw e
  }
}
export function people({ s, a }) {
  return [...a.users, ...s.partners.map((p) => ({ ...p, role: 'Partner' }))]
}
export function paid(a, id) {
  return sum(
    a.receipts.filter((r) => r.invoice === id && r.status === 'Verified'),
    (r) => r.amount,
  )
}
export function ledger({ s, d, a }) {
  const rows = []
  for (const p of s.payments) {
    const title = by(s.leads, p.lead)?.name
    for (const role of ['Partner', 'Distributor']) {
      const partner = role === 'Partner'
      const amount = partner ? p.partnerAmount : p.amount
      const received = partner ? p.partnerPaid : p.paid
      const user = partner ? p.partner : by(s.teams, p.team)?.distributor
      rows.push({
        id: p.id + role,
        source: p.id,
        role,
        user,
        name: title + ' · ' + role,
        amount,
        received,
        eligible: Math.max(
          received,
          partner ? (p.partnerEligible ?? (p.eligible >= p.amount ? amount : 0)) : p.eligible,
        ),
        date: p.created,
      })
    }
  }
  for (const p of d.projects.filter((p) => p.status === 'Completed' && p.payment !== 'Reversed')) {
    rows.push({
      id: p.id,
      source: p.id,
      role: 'Developer',
      user: p.developer,
      name: p.name + ' · Developer',
      amount: p.fee,
      received: p.payment === 'Received' ? p.fee : p.partial || 0,
      eligible: p.payment === 'Approved' ? 0 : p.fee,
      date: p.transactions.find((t) => t.status === 'Approved')?.date || day(),
    })
  }
  return rows.map((r) => ({
    ...r,
    available: Math.max(
      0,
      r.eligible -
        r.received -
        sum(
          a.requests.filter((q) => q.item === r.id && pending(q)),
          (q) => q.amount,
        ),
    ),
  }))
}
export function financial(db, prefix = '') {
  const { a, s } = db
  const match = (date) => date?.startsWith(prefix)
  const sales = s.deals.filter((r) => approved(r) && match(r.created))
  const booked = sum(sales, (r) => r.price)
  const receipts = sum(
    a.receipts.filter((r) => match(r.date) && r.status === 'Verified'),
    (r) => r.amount,
  )
  const outstanding = sum(
    a.invoices.filter((i) => match(i.date)),
    (r) => r.amount - paid(a, r.id),
  )
  const fees = ledger(db).filter((r) => match(r.date))
  const commissions = sum(
    fees.filter((r) => r.role !== 'Developer'),
    (r) => r.amount,
  )
  const developers = sum(
    fees.filter((r) => r.role === 'Developer'),
    (r) => r.amount,
  )
  const expenses = sum(
    a.expenses.filter((r) => approved(r) && match(r.date)),
    (r) => r.amount,
  )
  const gross = booked - commissions - developers
  const payouts = sum(
    a.payouts.filter((r) => match(r.date)),
    (r) => r.amount,
  )
  const historical = sum(
    fees,
    (r) =>
      r.received -
      sum(
        a.payouts.filter((x) => x.item === r.id),
        (x) => x.amount,
      ),
  )
  return {
    booked,
    receipts,
    outstanding,
    commissions,
    developers,
    expenses,
    gross,
    profit: gross - expenses,
    pending: sum(fees, (r) => r.eligible - r.received),
    payable: sum(fees, (r) => r.amount - r.received),
    cash: receipts - payouts - historical - expenses,
  }
}
export function queues(db) {
  const { s, d, a } = db
  return [
    ['New enquiries', 'leads', a.enquiries.filter((r) => r.status === 'New')],
    ['Partner invitations', 'partners', s.partners.filter(pending)],
    ['Account requests', 'users', a.users.filter(pending)],
    ['Conversion requests', 'sales', s.deals.filter(pending)],
    ['Project submissions', 'projects', d.projects.filter((p) => p.status === 'Submitted')],
    ['Payout requests', 'commissions', a.requests.filter(pending)],
    ['Payment reconciliation', 'invoices', a.receipts.filter(pending)],
    ['Expense approvals', 'expenses', a.expenses.filter(pending)],
    ['Overdue projects', 'projects', d.projects.filter(late)],
  ]
}
export function logProject(p, text) {
  p.events.unshift({ date: day(), time: Date.now(), text })
}
export function approveSale(db, deal, rule) {
  const { s, a } = db
  deal.status = 'Approved'
  deal.created = day()
  deal.product = rule.name
  s.payments.unshift({
    id: uid(),
    lead: deal.lead,
    partner: deal.partner,
    team: deal.team,
    created: day(),
    sale: deal.id,
    amount: Math.round((deal.price * rule.distributor) / 100),
    partnerAmount: Math.round((deal.price * rule.partner) / 100),
    paid: 0,
    partnerPaid: 0,
    partnerEligible: 0,
    eligible: 0,
    reference: '',
    paidAt: '',
  })
  a.invoices.unshift({ id: deal.id, date: day(), lead: deal.lead, amount: deal.price })
  s.alerts.unshift({ text: 'Conversion approved · ' + by(s.leads, deal.lead).name, page: 'Conversions' })
}
