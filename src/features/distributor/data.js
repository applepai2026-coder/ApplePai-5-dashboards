import { CRM } from '../business.js'
export const day = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000).toISOString().slice(0, 10)
const whole = new Intl.NumberFormat('en-IN',{maximumFractionDigits:0})
const fractional = new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
export const money = n => {
  const value=Math.round(Number(n)*100)/100
  return '₹'+(Number.isInteger(value)?whole:fractional).format(value||0)
}
export const dateText = (date) =>
  new Date(date + 'T12:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export const states = ['Assigned', 'Accepted', 'In progress', 'Completed']
export const sources = ['Referral', 'Field visit', 'Website', 'Social media', 'Event']
export const stages = ['New', 'Qualified', 'Contacted', 'Interested', 'Negotiation', 'Not interested']
export const overdue = (task) => states.slice(0, 3).includes(task.status) && task.date < day()
export const key = 'applepai-distributor-preview-v1'

export function initialData() {
  const saved = sessionStorage.getItem(key)
  if (saved) return JSON.parse(saved)
  const teams = ['Mumbai West', 'Thane Central', 'Navi Mumbai', 'Mumbai South'].map((name, i) => ({
    name,
    id: 't' + i,
    area: ['Bandra', 'Thane', 'Vashi', 'Colaba'][i],
  }))
  const partners = [
    'Priya Shah',
    'Arjun Mehta',
    'Riya Patel',
    'Kabir Joshi',
    'Neha Rao',
    'Aarav Singh',
    'Ananya Jain',
    'Dev Kumar',
    'Isha Nair',
    'Rohan Desai',
    'Sana Khan',
    'Raj Verma',
    'Asha Sen',
    'Tejas Kapoor',
  ].map((name, i) => ({
    name,
    id: 'p' + i,
    team: teams[i % 4].id,
    email: 'partner' + i + '@example.com',
    phone: '',
    status: i === 13 ? 'Pending' : i === 12 ? 'Inactive' : 'Active',
  }))
  const leads = [],
    tasks = [],
    meetings = [],
    deals = [],
    payments = []
  const brands = [
    'Studio Bloom',
    'Blush & Co',
    'Velvet Salon',
    'The Hair Lab',
    'Aura Studio',
    'Luxe Locks',
    'Mane Street',
    'Urban Glow',
    'Style Loft',
    'Rose & Sage',
    'Noir Hair',
    'Bella Beauty',
    'Olive Salon',
    'Palm Studio',
    'Muse Hair',
    'Salon 21',
    'Tress House',
    'Gloss Studio',
    'Orchid Spa',
    'Mira Salon',
    'Salon Luxe',
    'Opal Studio',
    'Silk & Shine',
    'The Curl Bar',
  ]
  for (let i = 0; i < 96; i++) {
    const partner = partners[(i * 7 + Math.floor(i / 6)) % 12]
    const team = partner.team
    const area = teams.find((t) => t.id === team).area
    const lead = 'l' + i
    const age = Math.floor(i * 0.87 + 2.3 * Math.sin(i / 4))
    const created = day(-age)
    const name =
      brands[i % 24] + (i >= 24 ? ' ' + ['', 'Collective', 'Lounge', 'Pro'][Math.floor(i / 24)] : '')
    leads.push({
      id: lead,
      team,
      name,
      area,
      created,
      owner: partners[(i + 4) % 12].name,
      phone: '',
      branches: 2 + (i % 5),
      source: sources[(i * i + (i % 3)) % 5],
      status: stages[i % 6],
      notes: '',
    })
    if (i % 6 === 0) continue
    const closed = i % 6 >= 3 || i > 24
    tasks.push({
      id: 'a' + i,
      team,
      lead,
      partner: partner.id,
      created,
      date: day(closed ? 2 - age : 6 - (i % 12)),
      status: closed ? 'Completed' : states[Math.floor(i / 6) % 3],
      priority: ['Medium', 'High', 'Low'][i % 3],
      notes: 'Confirm branch count and arrange a CRM walkthrough.',
    })
    if (i % 6 < 3) continue
    const held = i > 6
    meetings.push({
      id: 'm' + i,
      team,
      lead,
      partner: partner.id,
      created,
      date: held ? day(2 - age) : day(i % 4),
      time: ['11:00', '14:30', '16:00'][i % 3],
      type: i % 2 ? 'Demo' : 'Visit',
      status: held ? 'Held' : 'Confirmed',
      notes: held ? 'Reviewed client history and scheduling needs.' : '',
      outcome: held ? (i % 6 === 5 ? 'Not interested' : 'Interested') : '',
    })
    if (i % 6 !== 4 || !held) continue
    const status = i === 10 ? 'Pending' : i === 22 ? 'Rejected' : 'Approved'
    const date = day(4 - age)
    deals.push({
      id: 'd' + i,
      team,
      lead,
      partner: partner.id,
      created: date,
      price: CRM.price,
      scope: 'Multi-branch Salon CRM',
      status,
      reason: i === 22 ? 'Updated quotation required' : '',
    })
    if (status === 'Approved') {
      const eligible = i === 16 ? 0 : CRM.distributor
      const paid = i === 16 ? 0 : i === 28 ? 1500 : CRM.distributor
      payments.push({
        id: 'c' + i,
        lead,
        team,
        partner: partner.id,
        created: date,
        amount: CRM.distributor,
        eligible,
        paid,
        partnerAmount: CRM.partner,
        partnerPaid: i > 28 ? CRM.partner : 0,
        reference: paid ? 'UPI-DEMO-' + i : '',
        paidAt: paid ? day(6 - age) : '',
      })
    }
  }
  return {
    teams,
    partners,
    leads,
    tasks,
    meetings,
    deals,
    payments,
    profile: {
      name: 'Aditya Sharma',
      organization: 'Elevate Partners',
      email: 'aditya@example.com',
      phone: '',
      area: 'Mumbai',
      reminders: true,
    },
    history: tasks.map((t) => ({
      text: 'Assignment · ' + t.status,
      lead: t.lead,
      partner: t.partner,
      team: t.team,
      date: t.created,
      id: t.id,
    })),
    alerts: [
      { text: 'A conversion is awaiting admin review', page: 'Conversions' },
      { text: 'Review overdue assignments', page: 'Assignments' },
      { text: 'A partner invitation is pending', page: 'Partners' },
    ],
  }
}
