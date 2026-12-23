import {canRelease} from '../ownerPricing.js'
import {expenseSummary,referenceUsed,validMoney,paise,sumMoney} from '../financeRules.js'
import {allocation} from '../projectRules.js'
import { CRM, paid, reconcile, successful, fullyPaid } from '../business.js'
export { paid } from '../business.js'
import { partnerPreview } from '../partner/preview.js'
import { key, day, money } from '../distributor/data.js'
import { initial, storageKey, late, month } from '../developer/model.js'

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
    rules: [CRM],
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
  a.rules = [CRM]
  for (const project of d.projects) {
    if (!['Completed', 'Cancelled'].includes(project.status)) project.fee = CRM.developer
  }
  for (const deal of s.deals.filter(approved)) {
    const allocation = s.payments.find(p => p.sale === deal.id || (!p.sale && p.lead === deal.lead))
    if (allocation) {
      allocation.sale = deal.id
      if (!allocation.reversed && (!deal.product || deal.product === CRM.name)) {
        allocation.amount = Math.max(CRM.distributor, allocation.paid)
        allocation.partnerAmount = Math.max(CRM.partner, allocation.partnerPaid)
      }
    }
    if (!by(a.invoices, deal.id)) {
      a.invoices.push({ id: deal.id, amount: deal.price, date: deal.created, lead: deal.lead })
      if (!a.initialized && /^(d|fieldDeal)\d+$/.test(deal.id)) {
        const i = a.invoices.length
        const settled = allocation && (allocation.paid || allocation.partnerPaid)
        if (settled) by(a.invoices, deal.id).paidAt = deal.created
        a.receipts.push({
          id: uid(),
          invoice: deal.id,
          amount: settled || i % 3 ? deal.price : Math.round(deal.price / 2),
          reference: 'DEMO-' + i,
          date: deal.created,
          status: !settled && i === 1 ? 'Pending' : 'Verified',
        })
      }
    }
  }
  reconcile({ s, d, a })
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
  reconcile({ s, d, a })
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
export function ledger({ s, d, a }) {
  const rows = []
  for (const p of s.payments) {
    const title = by(s.leads, p.lead)?.name
    for (const role of ['Partner', 'Distributor']) {
      const partner = role === 'Partner'
      const amount = partner ? p.partnerAmount : p.amount
      if(!amount)continue
      const received = partner ? p.partnerFunded : p.paid
      const sale=by(s.deals,p.sale)
      const user=sale?.referrer?(partner?'owner:'+sale.referrer:sale.upstream):partner?p.partner:by(s.teams,p.team)?.distributor
      const recipient=sale?.referrer?(partner?'Owner':sale.upstreamRole):role
      rows.push({
        direct:p.direct,
        id: p.id + role,
        source: p.id,
        role:recipient,slot:role,
        user,
        name: title + ' · ' + (partner&&!p.direct ? 'Partner share via distributor' : recipient),
        lockReason: p.lockReason,
        confirmed: partner ? p.partnerPaid : undefined,
        amount,
        received,
        eligible: partner ? p.partnerEligible : p.eligible,
        date: p.earnedAt || p.created,
      })
    }
  }
  for (const p of d.projects.filter((p) => p.fee>0 && p.status === 'Completed' && p.payment !== 'Reversed')) {
    rows.push({
      id: p.id,
      source: p.id,
      role: 'Developer',
      user: p.developer,
      name: p.name + ' · Developer',
      amount: p.fee,
      received: p.payment === 'Received' ? p.fee : p.partial || 0,
      lockReason: p.feeLock || (!canRelease(by(s.deals,p.sale)) ? 'Awaiting payment and verified handover' : ''),
      eligible: !canRelease(by(s.deals,p.sale)) || p.payment === 'Approved' ? 0 : p.fee,
      date: p.transactions.find((t) => t.status === 'Approved')?.date || day(),
    })
  }
  return rows.map((r) => ({
    ...r,
    available: Math.max(
      0, paise(
      r.eligible -
        r.received -
        sum(
          a.requests.filter((q) => q.item === r.id && pending(q)),
          (q) => q.amount,
        ))/100,
    ),
  }))
}
export function financial(db, prefix = '') {
  const { a, s } = db
  const match = (date) => date?.startsWith(prefix)
  const sales = s.deals.filter((r) => approved(r) && match(r.created))
  const totals = new Map(a.invoices.map(i => [i.id, i.amount]))
  const saleTotal = sale => totals.get(sale.id) ?? sale.approvedTotal ?? sale.price
  const booked = sumMoney(sales, saleTotal)
  const settled = sumMoney(s.deals.filter(r => successful(r) && match(r.paidAt)), saleTotal)
  const receipts = sumMoney(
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
    (r) => r.eligible,
  )
  const developers = sum(
    fees.filter((r) => r.role === 'Developer'),
    (r) => r.eligible,
  )
  const costs = expenseSummary(a.expenses,prefix)
  const expenses = costs.approved
  const gross = settled - commissions - developers
  const payouts = sumMoney(
    a.payouts.filter((r) => match(r.date)),
    (r) => r.amount,
  )
  const historical = sumMoney(
    fees,
    (r) =>
      r.received -
      sum(
        a.payouts.filter((x) => x.item === r.id),
        (x) => x.amount,
      ),
  )
  return {
    payouts:paise(payouts+historical)/100,
    reimbursements:costs.reimbursed,
    dueExpenses:costs.due,
    overhead:costs.overhead,
    projectCosts:costs.projects,
    paidExpenses:costs.paid,
    booked,
    settled,
    receipts,
    outstanding,
    commissions,
    developers,
    expenses,
    gross,
    profit: paise(gross - expenses)/100,
    pending: sumMoney(fees, (r) => Math.max(0, r.eligible - r.received)),
    recovery: sumMoney(fees, (r) => Math.max(0, r.received - r.eligible)),
    cash: paise(receipts - payouts - historical - costs.paid - costs.reimbursed)/100,
  }
}
export function projectAccounts(db,prefix=''){
  const {s,a,d}=db
  const fees=ledger(db)
  return a.invoices.filter(i=>i.date.startsWith(prefix)).map(i=>{
    const project=d.projects.find(p=>p.sale===i.id)
    const lead=by(s.leads,i.lead)
    const allocation=s.payments.find(row=>row.sale===i.id)
    const lines=fees.filter(l=>l.source===allocation?.id||l.source===project?.id)
    const paidIn=paid(a,i.id)
    const cost=sumMoney(a.expenses.filter(e=>approved(e)&&e.project&&(e.project===project?.id||e.project===lead?.id)))
    const due=sumMoney(lines,l=>Math.max(0,l.eligible-l.received))
    const earned=sumMoney(lines,l=>l.eligible)
    return {id:i.id,name:lead?.name||i.id,received:paidIn,balance:paise(i.amount-paidIn)/100,
      marketing:sumMoney(lines.filter(l=>l.role!=='Developer'),l=>l.eligible),
      development:sumMoney(lines.filter(l=>l.role==='Developer'),l=>l.eligible),
      cost,due,profit:paise((i.paidAt?i.amount:0)-earned-cost)/100}
  })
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
    ['Verify payments', 'invoices', a.receipts.filter(pending)],
    ['Mark projects paid', 'invoices', a.invoices.filter(i =>
      !i.paidAt && by(s.deals, i.id)?.status === 'Approved' && fullyPaid(a, i))],
    ['Project blockers', 'projects', d.projects.filter(p =>
      active(p) && p.blockers.some(b => !b.closed && !b.feedback))],
    ['Expense approvals', 'expenses', a.expenses.filter(pending)],
    ['Expense reimbursements','expenses',a.expenses.filter(e=>e.claimant&&approved(e)&&!e.reimbursement)],
    ['Overdue projects', 'projects', d.projects.filter(late)],
  ]
}
export function logProject(p, text) {
  p.events.unshift({ date: day(), time: Date.now(), text })
}
export function approveSale(db, deal) {
  const { s, a } = db
  if (!pending(deal) || !Number.isFinite(deal.price) || deal.price <= 0 ||
      s.deals.some(other => approved(other) && other.lead === deal.lead) || by(a.invoices, deal.id))
    throw new Error('Review this quotation. Each salon can have one approved sale.')
  deal.status = 'Approved'
  deal.created = day()
  deal.product = CRM.name
  s.payments.unshift({
    id: uid(),
    lead: deal.lead,
    partner: deal.partner,
    team: deal.team,
    created: day(),
    sale: deal.id,
    ...allocation(deal),
    direct:true,
    paid: 0,
    partnerPaid: 0,
    partnerFunded: 0,
    partnerEligible: 0,
    eligible: 0,
    reference: '',
    paidAt: '',
  })
  a.invoices.unshift({ id: deal.id, date: day(), lead: deal.lead, amount: deal.price })
  reconcile(db)
  s.alerts.unshift({ recipient:deal.partner,text: 'Conversion approved · ' + by(s.leads, deal.lead).name, page: 'Conversions' })
}

export function recordTransfer(db,l,n,reference,details={}){
    const {a,s,d}=db
    reference=reference.trim()
    const date=details.date||day()
    if(!reference||!validMoney(n))throw Error('Enter a valid reference and an amount to two decimal places.')
    if(referenceUsed(a,reference))throw Error('Payment reference already used.')
    const received=(paise(l.received)+paise(n))/100
    if(received<0||n>0&&received>l.eligible)throw Error('The balance changed. Review the amount.')
    if (l.role === 'Developer') {
      const p = by(d.projects, l.id)
      p.partial = received
      p.payment = received === l.amount ? 'Received' : 'Eligible'
      p.transactions.unshift({
        date,
        status: n < 0 ? 'Recovery' : received === l.amount ? 'Received' : 'Partial payment',
        amount: n,
        reference,
      })
      logProject(p, reference + ' · ' + money(n))
    } else {
      const p = by(s.payments, l.source)
      if ((l.slot||l.role) === 'Partner') {
        if(!p.direct&&received<p.partnerPaid+(p.transfer?.amount||0))throw Error( 'Reconcile transferred funds before recovery.')
        if(p.direct){p.partnerPaid=received;p.partnerPaidAt=date;p.partnerReference=reference}
        p.partnerFunded = received
        p.fundingReference = reference
        p.fundedAt = date
      } else {
        p.paid = received
        if(!p.direct){p.partnerReference ??= p.reference;p.partnerPaidAt ??= p.paidAt}
        p.reference = reference
        p.paidAt = date
      }
    }
    a.payouts.unshift({ ...details,item: l.id, id: uid(), name: l.name, date, amount: n, reference })
  }
