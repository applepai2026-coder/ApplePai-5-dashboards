import { CRM } from '../business.js'
import { day, initialData } from '../distributor/data.js'

export function partnerPreview() {
  const db = initialData()
  if (db.visits) return db
  db.visits = []
  const partner = 'p0',
    team = db.partners.find((p) => p.id === partner).team
  ;[
    'Elite Hair Studio',
    'The Beauty House',
    'Urban Style Salon',
    'Lush Studio',
    'Hair Culture',
    'Glow Collective',
    'Iris Beauty',
    'Halo Hair',
    'The Colour Room',
    'Amber Salon',
  ].forEach((name, i) => {
    const lead = 'field' + i,
      created = day(-i),
      common = { partner, team, lead, created }
    const status = ['Assigned', 'Completed', 'Completed', 'Accepted', 'Assigned'][i] || 'Completed'
    const area = ['Bandra', 'Khar', 'Bandra', 'Juhu', 'Khar'][i % 5]
    db.leads.push({
      id: lead,
      name,
      team,
      area,
      address: 12 + i + ' Hill Road, ' + area + ', Mumbai',
      phone: '+1202555010' + i,
      branches: 1 + (i % 4),
      created,
      owner: db.partners[i + 1].name,
      status: ['New', 'Interested', 'Contacted', 'Qualified', 'New'][i] || 'Negotiation',
      source: 'Field visit',
      notes: '',
    })
    const task = {
      ...common,
      id: 'fieldTask' + i,
      status,
      date: day([0, -1, 0, -1, 1][i] ?? -i),
      priority: i % 3 ? 'Medium' : 'High',
      notes: 'Meet the owner, verify branch count and introduce Salon CRM.',
    }
    db.tasks.push(task)
    db.history.push({ ...common, id: task.id, date: created, text: 'Assignment · ' + status })
    if (i === 1)
      db.meetings.push({
        ...common,
        id: 'fieldDemo',
        date: day(),
        time: '14:00',
        type: 'Demo',
        mode: 'Offline',
        location: 'Khar, Mumbai',
        status: 'Confirmed',
        notes: 'Show the appointment calendar.',
      })
    if (i < 5) return
    db.deals.push({
      ...common,
      id: 'fieldDeal' + i,
      scope: 'Salon CRM setup and training',
      price: CRM.price,
      status: i === 5 ? 'Pending' : i === 6 ? 'Rejected' : 'Approved',
      reason: i === 6 ? 'Updated quotation required' : '',
    })
    if (i >= 7)
      db.payments.push({
        ...common,
        id: 'fieldPay' + i,
        amount: CRM.distributor,
        eligible: CRM.distributor,
        paid: CRM.distributor,
        partnerAmount: i === 9 ? 0 : CRM.partner,
        partnerPaid: i === 8 ? CRM.partner : 0,
        reversed: i === 9 ? CRM.partner : 0,
        paidAt: day(1 - i),
        reference: 'UPI-DEMO-F' + i,
      })
  })
  return db
}
