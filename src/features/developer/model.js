import { CRM } from '../business.js'
import { day } from '../distributor/data.js'
export const storageKey = 'applepai-developer-demo-1'
export const path = (p, t = 'Overview') => '/developer/projects/' + p.id + '/' + t.toLowerCase()
export const tabs = ['Overview', 'Milestones', 'Assets', 'Credentials', 'Submission']

// Keep bookmarks from the original dashboard usable.
export function developerSection(section) {
  if (['inbox', 'milestones', 'assets', 'submission'].includes(section)) return 'projects'
  if (section === 'transactions') return 'earnings'
  if (section === 'support') return 'settings'
  return section
}

export function projectTab(tab) {
  return tabs.find(t => t.toLowerCase() === tab) || 'Overview'
}

export function feeSummary(projects) {
  const approved = projects.filter(p => !p.feeLock && p.status === 'Completed' && ['Eligible', 'Received'].includes(p.payment))
  const earned = approved.reduce((sum, p) => sum + p.fee, 0)
  const received = approved.reduce((sum, p) =>
    sum + (p.payment === 'Received' ? p.fee : Math.min(p.fee, p.partial || 0)), 0)
  return { approved, earned, received, pending: earned - received }
}

export const approvalDate = p => p.transactions.find(t=>t.status==='Approved')?.date || ''

export function earningsReport(projects, period) {
  const summary = feeSummary(projects.filter(p=>approvalDate(p).startsWith(period)))
  const rows = summary.approved.slice().sort((a,b)=>approvalDate(b).localeCompare(approvalDate(a)))
  let buckets
  if (period.length===4) {
    buckets = Array.from({length:12},(_,index)=>{
      const month = String(index+1).padStart(2,'0')
      const label = new Date(2000,index,1).toLocaleString('en-IN',{month:'short'})
      return [label,rows.filter(p=>approvalDate(p).slice(5,7)===month)]
    })
  } else if (period.length===7) {
    const [year,month]=period.split('-').map(Number)
    const last=new Date(year,month,0).getDate()
    buckets = [1,8,15,22,29].filter(start=>start<=last).map(start=>{
      const end=Math.min(start+6,last)
      return [start===end?String(start):start+'–'+end,rows.filter(p=>{
        const date=Number(approvalDate(p).slice(8,10))
        return date>=start&&date<=end
      })]
    })
  } else {
    buckets = rows.map(p=>[p.name,[p]])
  }
  return {...summary,rows,bars:buckets.map(([label,items])=>({label,...feeSummary(items)}))}
}

export function projectOrder(a, b) {
  const rank = p => {
    if (p.status === 'Revision requested') return 0
    if (late(p)) return 1
    if (p.status === 'New assignment') return 2
    return statuses.indexOf(p.status) + 2
  }
  return rank(a) - rank(b) || a.due.localeCompare(b.due)
}
export const statuses = [
  'New assignment',
  'In progress',
  'Submitted',
  'Completed',
  'Cancelled',
  'Revision requested',
]
export const working = (p) => ['In progress', 'Revision requested'].includes(p.status)
export const late = (p) => (working(p) || p.status === statuses[0]) && p.due < day()
export const progress = (p) => Math.round((100 * p.steps.filter((s) => s.done).length) / p.steps.length)
export function month(offset = 0) {
  const d = new Date(day())
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + offset)
  return d.toISOString().slice(0, 7)
}
export function initial() {
  const saved = sessionStorage.getItem(storageKey)
  if (saved) {
    const db = JSON.parse(saved)
    // Older demo assignments had an unfinished sample step that required
    // the retired teammate simulator. Leave completed evidence untouched.
    for (const project of db.projects) {
      if (!['AP-CRM-025', 'AP-CRM-028', 'AP-CRM-029'].includes(project.id)) continue
      const step = project.steps[1]
      if (!step?.done && step?.title === 'Database and authentication' && step.owner === 'Aarav · Backend')
        step.owner = 'You'
    }
    return db
  }
  const names = [
    'G-Spirit Salon',
    'Elite Hair Studio',
    'Bela Beauty',
    'Muse Studio',
    'Orchid Spa',
    'Velvet Salon',
    'Aura Salon',
    'Style Lab',
    'The Curl Room',
    'Bloom Studio',
    'Salon 21',
    'Olive Salon',
    'Iris Beauty',
    'Luxe Hair',
    'Mira Salon',
    'Urban Glow',
    'Rose Studio',
    'Bella Spa',
  ]
  const projects = names.map((name, i) => {
    const status = statuses[[1, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4][i]]
    const id = 'AP-CRM-' + String([24, 28, 29, 27, 26, 25, 23, 22, 21][i] || 29 - i).padStart(3, '0')
    const offset = [7, 15, 22, -2, 12, 18][i] ?? (i < 9 ? 3 : -i)
    const fee = CRM.developer
    const scope = [
      'Multi-branch salon management',
      'Appointments & staff management',
      'Client loyalty and membership',
      'Service catalogue and billing',
    ][i % 4]
    const completed = status === 'Completed'
    const date = completed ? (i < 11 ? day() : month(-Math.ceil((i - 10) / 1.5)) + '-12') : day(-i)
    const payment = completed
      ? i === 10
        ? 'Eligible'
        : i === 16
          ? 'Reversed'
          : 'Received'
      : 'Estimated'
    const steps = [
      'UI/UX and dashboard design',
      'Database and authentication',
      'Staff permissions',
      'Appointment scheduling',
      'Client records',
      scope,
      'Integration testing',
      'Deployment and handover',
    ].map((title, j) => {
      const done = j < ([6, 0, 0, 4, 3, 1][i] ?? 8)
      return {
        title,
        done,
        due: day(offset - 7 + j),
        owner: done && j === 1 ? 'Aarav · Backend' : 'You',
        evidence: done ? 'Verified in staging · ' + title : '',
      }
    })
    const submitted = completed || status === 'Submitted'
    return {
      id,
      name: name + ' CRM',
      scope,
      status,
      fee,
      due: day(offset),
      priority: ['High', 'Medium', 'Low'][i % 3],
      city: ['Mumbai', 'Pune', 'Thane'][i % 3],
      branches: 1 + ((i + 2) % 4),
      steps,
      assets: [],
      credentials: [],
      blockers: [],
      payment,
      transactions: completed
        ? [
            { date, status: 'Approved' },
            ...(payment === 'Reversed' ? [{ date, status: 'Received' }] : []),
            { date, status: payment },
          ]
        : [],
      deliveries: submitted
        ? [
            {
              live: 'https://example.com/' + id,
              demo: 'https://example.com/demo/' + id,
              notes: 'CRM rollout and walkthrough complete.',
              proof: 'Staging QA signed off',
              date,
            },
          ]
        : [],
      events: [
        {
          date,
          text: completed
            ? 'Delivery approved · ' + payment
            : status === 'New assignment'
              ? 'Project assigned'
              : status === 'Submitted'
                ? 'Delivery submitted'
                : 'Milestones updated · ' + steps.filter((s) => s.done).length + ' of 8',
        },
      ],
    }
  })
  return {
    projects,
    profile: {
      name: 'Tejas Sharma',
      email: 'tejas@example.com',
      role: 'Full-stack developer',
      available: true,
      notify: true,
    },
    read: [],
    tickets: [],
  }
}
