import {ProjectBoard,VaultPanel,VaultRequests} from '../ProjectUI'
import {ProjectPay} from './Finance'
import {plusWorkdays} from '../projectRules'
import {ResetAccess} from '../ManageAccess'
import { CRM, approveDelivery, fullyPaid, markPaid, successful } from '../business'
import { assignmentStatus } from '../distributor/sales'
import { useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { day, money, dateText, states, stages } from '../distributor/data'
import { late, progress } from '../developer/model'
import { roles, by, uid, approved, pending, approveSale, active, logProject } from './model'
import { useAdmin, List, Info, Tabs, opts, check, note, RecordLink } from './ui'
const optional = { required: false }
const date = ['date', 'Date', 'date', day()]
const priority = ['priority', 'Priority', ['High', 'Medium', 'Low']]
export function Users() {
  const {
    db: { s, a, d },
    people, remote,
    page,
    form,
    commit,
    match,
    view,
  } = useAdmin()
  const role = { distributors: 'Distributor', partners: 'Partner', developers: 'Developer' }[page]
  const [statusFilter, filterStatus] = useState('')
  const [roleFilter, filterRole] = useState(role || '')
  const rows = people.filter(
    (u) =>
      (!roleFilter || u.role === roleFilter) &&
      (!statusFilter || u.status === statusFilter) &&
      match(u),
  )
  function edit(user, invite = false) {
    const choices = user && ['dist', 'admin', 'dev'].includes(user.id) ? [user.role] : roles
    form(
      user ? 'Edit user' : invite ? 'Create pending account' : 'Create user',
      [
        ['name', 'Full name', 'text', user?.name],
        ['email', 'Email', 'email', user?.email],
        ['phone','Mobile username','tel',user?.phone,{pattern:'[6-9][0-9]{9}',readOnly:!!user?.phone}],
        ['role', 'Role', choices, user?.role || roleFilter || 'Distributor'],
        ['team', 'Team for marketing partners', opts(s.teams), user?.team, { forRole: 'Partner' }],
        ['area', 'Territory (optional)', 'text', user?.area, optional],
      ],
      (v) => {
        check(
          !people.some((u) => u.email.toLowerCase() === v.email.toLowerCase() && u.id !== user?.id),
          'This email already belongs to an account.',
        )
        if (user && user.role !== v.role)
          check(
            ![...s.tasks, ...s.meetings, ...s.deals, ...s.payments, ...s.teams, ...d.projects].some(
              (r) => [r.partner, r.developer, r.distributor].includes(user.id),
            ),
            'Reassign linked records before changing roles.',
          )
        if (user?.role === 'Partner' && user.team !== v.team)
          check(
            !s.tasks.some((t) => t.partner === user.id && states.slice(0, 3).includes(t.status)),
            'Reassign open tasks before changing teams.',
          )
        const u = { id: uid(), status: invite ? 'Pending' : 'Active', phone: '', ...user, ...v }
        if (u.role !== 'Partner') delete u.team
        return commit((user ? 'Updated' : invite ? 'Pending approval' : 'Created') + ' user · ' + u.name, () => {
          a.users = a.users.filter((x) => x.id !== u.id)
          s.partners = s.partners.filter((x) => x.id !== u.id)
          if (u.role === 'Partner') s.partners.unshift(u)
          else a.users.unshift(u)
          if (u.role === 'Developer' && d.profiles?.[u.id])
            Object.assign(d.profiles[u.id], { name: u.name, email: u.email })
          if (u.id === 'dev' || u.id === 'dist')
            Object.assign(u.id === 'dev' ? d.profile : s.profile, { name: u.name, email: u.email })
        })
      },
    )
  }
  function status(u, status) {
    const save = () =>
      commit(u.name + ' · ' + status, () => {
        by(u.role === 'Partner' ? s.partners : a.users, u.id).status = status
      })
    if (status === 'Revoked')
      form('Revoke access', [note], (v) =>
        commit('Revoked ' + u.name + ' · ' + v.reason, () => {
          by(u.role === 'Partner' ? s.partners : a.users, u.id).status = status
        }),
      )
    else if (status === 'Suspended') form('Suspend ' + u.name + '?', [], save, 'Suspend access')
    else save()
  }
  return (
    <>
      <div className="acActions">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => filterRole(e.target.value)}
          >
            <option value="">All roles</option>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => filterStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {['Active', 'Pending', 'Inactive', 'Suspended', 'Revoked'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="acPrimary" onClick={() => edit()}>
          Create user
        </button>
        <button className="acBtn" onClick={() => edit(null, true)}>
          Add pending user
        </button>
      </div>
      {remote&&!remote.readOnly&&<p>Approve pending users first. Open Manage access to issue a temporary password and share it privately. No email is sent.</p>}
      <List
        rows={rows}
        render={(u) => (
          <Info
            avatar
            title={u.name}
            sub={[u.role, u.phone, /@contact\.invalid$/i.test(u.email)?'No contact email':u.email, by(s.teams, u.team)?.name, u.area].filter(Boolean).join(' · ')}
            status={u.status}
          >
            <button onClick={() => edit(u)}>Edit</button>
            {!remote?.readOnly&&<ResetAccess remote={remote} user={u}/>}
            {u.id !== 'admin' && (
              <>
                {u.status === 'Active' ? (
                  <>
                    <button onClick={() => status(u, 'Suspended')}>Suspend</button>
                    {u.role !== 'Admin' && <button onClick={() => view(u.id)}>View as</button>}
                  </>
                ) : (
                  <button onClick={() => status(u, 'Active')}>
                    {pending(u) ? 'Approve account' : 'Reactivate'}
                  </button>
                )}
                {u.status !== 'Revoked' && <button onClick={() => status(u, 'Revoked')}>Revoke</button>}
              </>
            )}
          </Info>
        )}
      />
    </>
  )
}
export function Teams() {
  const {
    db: { s },
    people,
    commit,
    form,
    match,
  } = useAdmin()
  function edit(t) {
    form(
      t ? 'Edit team' : 'Create team',
      [
        ['name', 'Team name', 'text', t?.name],
        ['area', 'Territory', 'text', t?.area],
        [
          'distributor',
          'Distributor',
          opts(people.filter((u) => u.role === 'Distributor' && u.status === 'Active')),
          t?.distributor,
        ],
      ],
      (v) => {
        check(
          !s.teams.some((x) => x.id !== t?.id && x.name.toLowerCase() === v.name.toLowerCase()),
          'Team name is in use.',
        )
        commit('Team updated · ' + v.name, () =>
          t ? Object.assign(t, v) : s.teams.push({ id: uid(), ...v }),
        )
      },
    )
  }
  return (
    <>
      <button className="acPrimary" onClick={() => edit()}>
        Create team
      </button>
      <List
        rows={s.teams.filter(match)}
        render={(t) => (
          <Info
            title={t.name}
            sub={
              t.area +
              ' · ' +
              by(people, t.distributor)?.name +
              ' · ' +
              s.partners.filter((p) => p.team === t.id).length +
              ' partners'
            }
          >
            <button onClick={() => edit(t)}>Edit territory</button>
            <RecordLink page="partners">Manage partners</RecordLink>
          </Info>
        )}
      />
    </>
  )
}
export function Leads() {
  const {
    db: { a, s, d },
    match,
    commit,
    form,
    focus,
  } = useAdmin()
  const [tab, set] = useState(by(s.leads, focus) ? 'Salon directory' : 'Enquiries')
  const duplicates = (l) =>
    s.leads.filter(
      (v) =>
        v.id !== l.id &&
        ((l.phone && l.phone.slice(-10) === v.phone?.slice(-10)) ||
          l.name.toLowerCase() === v.name.toLowerCase()),
    )
  function merge(l) {
    form(
      'Resolve duplicate',
      [
        [
          'keep',
          'Keep this salon and merge ' + l.name + ' into it',
          duplicates(l).map((x) => [x.id, x.name + ' · ' + x.area + ' · ' + x.owner]),
        ],
      ],
      (v) => {
        const pair = [l.id, v.keep]
        check(
          s.deals.filter((r) => pair.includes(r.lead) && !['Rejected'].includes(r.status)).length <= 1,
          'Resolve competing sales first.',
        )
        check(
          s.tasks.filter((r) => pair.includes(r.lead) && states.slice(0, 3).includes(r.status)).length <=
            1,
          'Resolve overlapping assignments first.',
        )
        commit('Merged duplicate · ' + l.name, () => {
          for (const r of [
            ...s.tasks,
            ...s.meetings,
            ...s.deals,
            ...s.payments,
            ...s.history,
            ...s.visits,
            ...a.invoices,
            ...a.enquiries,
            ...d.projects,
          ])
            if (r.lead === l.id) r.lead = v.keep
          s.leads = s.leads.filter((x) => x.id !== l.id)
        })
      },
    )
  }
  return (
    <>
      <Tabs options={['Enquiries', 'Salon directory', 'Duplicates']} value={tab} set={set} />
      {tab === 'Enquiries' ? (
        <List
          rows={a.enquiries.filter(match)}
          render={(r) => (
            <Info
              title={r.salon}
              sub={[r.topic, r.name, r.locality, r.phone, r.email, r.time, r.message]
                .filter(Boolean)
                .join(' · ')}
              status={r.status}
            >
              {r.status === 'New' && (
                <>
                  <button
                    onClick={() =>
                      form('Convert to lead', [['team', 'Team', opts(s.teams)]], (v) =>
                        commit('Enquiry accepted · ' + r.salon, () => {
                          r.lead = uid()
                          r.status = 'Converted'
                          s.leads.unshift({
                            id: r.lead,
                            team: v.team,
                            created: day(),
                            name: r.salon,
                            area: r.locality,
                            owner: r.name,
                            phone: r.phone || '',
                            branches: r.branches,
                            status: 'New',
                            source: 'Website',
                            notes: r.message || '',
                          })
                        }),
                      )
                    }
                  >
                    Convert to lead
                  </button>
                  <button
                    onClick={() => commit('Enquiry closed · ' + r.salon, () => (r.status = 'Closed'))}
                  >
                    Close
                  </button>
                </>
              )}
            </Info>
          )}
        />
      ) : (
        <List
          rows={s.leads.filter((l) => match(l) && (tab !== 'Duplicates' || duplicates(l).length))}
          render={(l) => (
            <Info
              title={l.name}
              sub={[l.owner, l.phone, l.area, l.branches + ' branches', l.source]
                .filter(Boolean)
                .join(' · ')}
              status={l.status}
            >
              {duplicates(l).length > 0 && <button onClick={() => merge(l)}>Resolve duplicate</button>}
              <button
                onClick={() =>
                  form('Update lead', [['status', 'Qualification', stages, l.status]], (v) =>
                    commit(l.name + ' · ' + v.status, () => Object.assign(l, v)),
                  )
                }
              >
                Change stage
              </button>
              <RecordLink page="sales" id={l.id}>
                Sales
              </RecordLink>
            </Info>
          )}
        />
      )}
    </>
  )
}
export function Sales() {
  const {remote}=useAdmin()
  const {
    db,
    db: { a, s },
    match,
    commit,
    form,
    focus,
    go,
  } = useAdmin()
  const [params, changeView] = useSearchParams()
  const view = params.get('view')
  const options = ['Quotations', 'Sales records', 'Paid', 'Opportunities', 'Assignments', 'Meetings']
  const tab = options.includes(view) ? view :
    by(s.leads, focus)
      ? 'Opportunities'
      : by(s.tasks, focus)
        ? 'Assignments'
        : by(s.meetings, focus)
          ? 'Meetings'
          : by(s.deals, focus)?.status === 'Approved' ? 'Sales records' : 'Quotations'
  function set(value) {
    if (focus) go('sales?view=' + encodeURIComponent(value))
    else changeView({ view: value })
  }
  const salon = (r) => by(s.leads, r.lead)
  const choosePartner = (l) => opts(s.partners.filter((u) => u.team === l.team && u.status === 'Active'))
  function create(l, kind) {
    const choices = choosePartner(l)
    const quote = kind === 'deals',
      task = kind === 'tasks'
    form(
      quote ? 'Create quotation' : task ? 'Assign task' : 'Schedule meeting',
      [
        ['partner', 'Partner', choices, s.tasks.find((t) => t.lead === l.id)?.partner],
        ...(quote
          ? [
              ['price', 'Agreed price (₹)', 'number', CRM.price, { readOnly: true }],
              ['scope', 'Project scope', 'textarea'],
            ]
          : [
              date,
              ...(task
                ? [priority]
                : [
                    ['time', 'Time', 'time'],
                    ['type', 'Meeting type', ['Demo', 'Visit', 'Follow-up']],
                  ]),
              ['notes', 'Instructions', 'textarea'],
            ]),
      ],
      (v) => {
        if (quote)
          check(
            !s.deals.some((r) => r.lead === l.id && r.status !== 'Rejected'),
            'There is already a quotation or sale for this salon.',
          )
        if (task)
          check(
            !s.tasks.some((r) => r.lead === l.id && states.slice(0, 3).includes(r.status)),
            'This lead has an open assignment.',
          )
        commit('Created ' + kind + ' · ' + l.name, () =>
          s[kind].unshift({
            ...v,
            id: uid(),
            team: l.team,
            lead: l.id,
            created: day(),
            status: quote ? 'Pending' : task ? 'Assigned' : 'Confirmed',
          }),
        )
        set(quote ? 'Quotations' : task ? 'Assignments' : 'Meetings')
      },
    )
  }
  function review(r, yes) {
    form(
      yes ? 'Approve conversion' : 'Reject conversion',
      yes ? [['price', 'Confirm CRM price (₹)', 'number', CRM.price, { readOnly: true }]] : [note],
      (v) => {
        commit((yes ? 'Approved' : 'Rejected') + ' conversion · ' + salon(r).name, () => {
          if (yes) {
            r.price = v.price
            approveSale(db, r)
          } else Object.assign(r, { status: 'Rejected', reason: v.reason })
        })
        if (yes && !focus) go('sales', r.id)
      },
    )
  }
  const rows = (
    tab === 'Opportunities'
      ? s.leads
      : tab === 'Assignments'
        ? s.tasks
        : tab === 'Meetings'
          ? s.meetings
          : s.deals.filter(r => tab === 'Paid' ? successful(r) : tab === 'Sales records' ? approved(r) : !approved(r))
              .sort((a, b) => Number(pending(b)) - Number(pending(a)))
  ).filter((r) => match(r, salon(r)?.name) || (focus && r.lead === focus))
  return (
    <>
      <div className="acActions">
        <select aria-label="Sales view" value={tab} onChange={e => {
          set(e.target.value)
        }}>
          <option value="Quotations">Conversion requests</option>
          <option value="Sales records">Approved sales</option>
          <option value="Paid">Paid sales</option>
          <option>Opportunities</option>
          <option>Assignments</option>
          <option>Meetings</option>
        </select>
      </div>
      <List
        key={tab}
        rows={rows}
        render={(r) => {
          const l = salon(r) || r
          return (
            <Info
              title={l.name}
              status={r.price && approved(r) ? r.paidAt ? 'Paid' : 'Awaiting payment confirmation' : r.status}
              sub={[
                by(s.partners, r.partner)?.name,
                r.price && money(r.price),
                r.scope,
                r.attachment,
                r.reason,
                r.priority,
                r.date,
                r.time,
                r.type,
                r.notes,
                r.outcome,
                l.area,
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              {remote&&r.mediaId&&<button onClick={()=>remote.download(r.mediaId)}>Download quotation</button>}
              {remote&&s.visits.filter(v=>v.task===r.id&&v.mediaId).map(v=><button key={v.id} onClick={()=>remote.download(v.mediaId)}>Download evidence</button>)}
              {tab === 'Opportunities' ? (
                choosePartner(l).length ? (
                  <>
                    <button onClick={() => create(l, 'tasks')}>Assign</button>
                    <button onClick={() => create(l, 'meetings')}>Meet</button>
                    <button onClick={() => create(l, 'deals')}>Quote</button>
                  </>
                ) : (
                  <RecordLink page="partners">Add team partner</RecordLink>
                )
              ) : tab === 'Assignments' ? (
                states.slice(0, 3).includes(r.status) && (
                  <button
                    onClick={() =>
                      form(
                        'Edit assignment',
                        [
                          ['partner', 'Partner', choosePartner(l), r.partner],
                          ['date', 'Deadline', 'date', r.date],
                          ['action', 'Assignment', ['Keep open', 'Cancel assignment']],
                        ],
                        ({ partner, date, action }) => commit('Assignment updated · ' + l.name, () => {
                          const cancel = action === 'Cancel assignment'
                          r.status = assignmentStatus(r, partner, cancel)
                          if (!cancel) Object.assign(r, { partner, date })
                        }),
                      )
                    }
                  >
                    Manage
                  </button>
                )
              ) : tab === 'Meetings' ? (
                <button
                  onClick={() =>
                    form(
                      'Edit meeting',
                      [
                        ['date', 'Meeting date', 'date', r.date],
                        ['time', 'Time', 'time', r.time],
                        [
                          'status',
                          'Meeting status',
                          ['Proposed', 'Confirmed', 'Held', 'Cancelled', 'No show'],
                          r.status,
                        ],
                        [
                          'outcome',
                          'Outcome',
                          ['Follow-up', 'Interested', 'Not interested', 'Negotiation'],
                          r.outcome,
                        ],
                      ],
                      (v) =>
                        commit('Meeting updated · ' + l.name, () => {
                          Object.assign(r, v)
                          if (v.status === 'Held' && v.outcome !== 'Follow-up') l.status = v.outcome
                        }),
                    )
                  }
                >
                  Edit meeting
                </button>
              ) : pending(r) ? (
                <>
                  <button onClick={() => review(r, true)}>Approve</button>
                  <button onClick={() => review(r, false)}>Reject</button>
                </>
              ) : (
                approved(r) && (
                  <>
                    <RecordLink page="invoices" id={r.id}>
                      Invoice
                    </RecordLink>
                    <RecordLink page="projects" id={r.id}>
                      Project
                    </RecordLink>
                  </>
                )
              )}
            </Info>
          )
        }}
      />
    </>
  )
}

function HandoverCodes({record}){
 const [error,fail]=useState('')
 async function download({link,role}){
   try{
     const qr=(await import('qrcode')).default
     const a=document.createElement('a')
     a.download='ApplePai-'+role+'.png'
     a.href=await qr.toDataURL(link,{width:1024,margin:4})
     a.click()
   }catch{fail('Unable to generate the code. Please retry.')}
 }
 return <div className="pjActions"><span>Handed over · {record.owner} · {record.date}</span>
 {record.links.map(r=><button key={r.role} type="button" onClick={()=>download(r)}>Download {r.role} QR</button>)}{error&&<small role="alert">{error}</small>}</div>
}
export function Projects() {
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (params.has('create')) setParams(prev => { prev.delete('create'); return prev }, { replace:true })
  }, [params, setParams])
  const {remote}=useAdmin()
  const {
    db,
    db: { s, d, a },
    people,
    form,
    commit,
    focus,
    match,
    go,
  } = useAdmin()
  const self=remote?.me.id||'admin'
  const developers = [[self,'Myself · no developer fee'],...opts(people.filter((p) => p.role === 'Developer' && p.status === 'Active'))]
  const sales = s.deals.filter((r) => approved(r) && !d.projects.some((p) => p.sale === r.id))
  const [stage, setStage] = useState('')
  const [owner, setOwner] = useState('')
  const selected = focus && d.projects.find((p) => p.sale === focus)
  function edit(p, saleId) {
    const options = sales.map((r) => [r.id, by(s.leads, r.lead).name + ' · ' + money(r.price)])
    const fields = [
      ['developer', 'Assigned developer', developers, p?.developer],
      ['due', 'Delivery deadline', 'date', p?.due || plusWorkdays(day())],

      [
        'steps',
        'Milestones, one per line',
        'textarea',
        p
          ? p.steps.map((x) => x.title).join('\n')
          : 'Design review\nCRM configuration\nTesting\nDeployment',
      ],
    ]
    form(
      p ? 'Edit project' : 'Create project',
      p ? fields : [['sale', 'Approved sale', options, saleId || focus || options[0]?.[0]], ...fields],
      (v) => {
        const titles = v.steps
          .split('\n')
          .map((t) => t.trim())
          .filter(Boolean)
        check(titles.length && new Set(titles).size === titles.length, 'Use unique milestones.')
        check(!p?.steps.some((x) => x.done && !titles.includes(x.title)), 'Keep completed milestones.')
        const steps = titles.map((title, i) => ({
          ...p?.steps.find((x) => x.title === title),
          title,
          owner: p?.steps.find((x) => x.title === title)?.owner || 'You',
          due: new Date(Date.parse(v.due) - (titles.length - 1 - i) * 86400000)
            .toISOString()
            .slice(0, 10),
        }))
        const sale = by(s.deals, v.sale),
          lead = by(s.leads, sale?.lead)
        const project = p || {
          id: 'AP-' + uid().slice(0, 7).toUpperCase(),
          lead: lead.id,
          name: lead.name + ' CRM',
          scope: sale.scope,
          branches: lead.branches,
          city: lead.area,
          priority: 'High',
          assets: [],
          credentials: [],
          events: [],
          transactions: [],
          deliveries: [],
          payment: 'Estimated',
          blockers: [],
          status: 'New assignment',
        }
        commit('Project assigned · ' + project.name, () => {
          if (p && p.developer !== v.developer) p.status = 'New assignment'
          Object.assign(project, { ...v, steps, assignedAt:p?.assignedAt&&p.developer===v.developer?p.assignedAt:day(),selfDevelopment:v.developer===self,fee:v.developer===self?0:CRM.developer })
          logProject(project, 'Assigned to ' + by(people, v.developer).name)
          if (!p) d.projects.unshift(project)
        })
        go('projects', project.id)
      },
    )
  }
  function change(p, status) {
    const submit = ({ reason } = {}) =>
      commit(p.name + ' · ' + status, () => {
        if (status === 'Completed') approveDelivery(p, day())
        else p.status = status
        logProject(p, [status, reason].filter(Boolean).join(' · '))
        if (status === 'Revision requested') p.feedback = reason

      })
    if (status === 'Completed') submit()
    else form(status === 'Cancelled' ? 'Cancel project' : 'Request revision', [note], submit)
  }
  return (
    <>
      {!focus&&<ProjectBoard db={db} remote={remote} role="Admin" trigger={params.has('create')} initialLead={params.get('lead')} extra={({sale},project)=>sale&&<>
        {sale.status==='Pending'&&<div className="pjActions">
          <button className="pjPrimary" onClick={()=>form('Approve conversion · '+by(s.leads,sale.lead).name,
            [['price','Agreed CRM price (₹)','number',CRM.price,{readOnly:true}]],
            ()=>commit('Approved conversion · '+sale.id,()=>approveSale(db,sale)))}>Approve for payment</button>
          <button onClick={()=>go('sales',sale.id)}>Review conversion</button>
        </div>}
        {sale.status==='Approved'&&<>
          <ProjectPay sale={sale} project={project}/>
          {!project?<button className="pjBtn" onClick={()=>edit(null,sale.id)}>Assign development</button>:
          <button className="pjBtn" onClick={()=>go('projects',project.id)}>{project.handover?'Handed over':project.status} · Open delivery</button>}
        </>}
      </>}/>}
      <h2>Development & handover</h2>
      <VaultRequests remote={remote}/>
      <div className="acActions">
        {!focus && (
          <>
            <select aria-label="Project status" value={stage} onChange={(e) => setStage(e.target.value)}>
              <option value="">All statuses</option>
              {[...new Set(d.projects.map((p) => p.status)), 'Overdue', 'Blocked'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              aria-label="Filter developer"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              <option value="">All developers</option>
              {people
                .filter((u) => u.role === 'Developer')
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </>
        )}
        {sales.length > 0 && (!focus || sales.some(s => s.id === focus)) && (
          <button className="acPrimary" onClick={() => edit()}>
            Create project from sale
          </button>
        )}
      </div>
      <List
        empty={sales.some(s => s.id === focus) ? 'Ready to assign this sale to a developer.' : 'No matching projects.'}
        rows={
          selected
            ? [selected]
            : d.projects.filter(
                (r) =>
                  (!owner || r.developer === owner) &&
                  (!stage ||
                    stage === r.status ||
                    (stage === 'Overdue' && late(r)) ||
                    (stage === 'Blocked' && r.blockers.some((b) => !b.closed))) &&
                  match(r, by(people, r.developer)?.name),
              )
        }
        render={(p) => (
          <>
            <Info
              avatar
              title={p.name}
              sub={
                p.id +
                ' · ' +
                by(people, p.developer)?.name +
                ' · ' +
                money(p.fee) +
                ' · Due ' +
                dateText(p.due) +
                (p.sale ? (p.customerPaidAt ? ' · Project paid' : ' · Payment unconfirmed') : '')
              }
              status={(late(p) ? 'Overdue · ' : '') + p.status}
            >
              {remote?.bug&&!p.selfDevelopment&&['Submitted','Completed'].includes(p.status)&&
                <button onClick={()=>form('Report bug · '+p.name,[
                  ['title','Bug title','text','',{maxLength:120}],
                  ['description','What happened and how to reproduce it','textarea','',{maxLength:2000,placeholder:'Include the screen, steps and expected result. Leave out passwords and customer contact details.'}]
                ],values=>remote.bug({...values,action:'report',id:p.id,developer:p.developer}),
                  'Send to '+(by(people,p.developer)?.name||'developer'))}>Report bug</button>}
              <VaultPanel remote={remote} id={p.id}/>
              {p.selfDevelopment&&['New assignment','In progress','Revision requested'].includes(p.status)&&
              <button onClick={()=>form('Submit my development', [['live','Live URL','url'],['notes','Completion notes','textarea']],v=>commit('Self development submitted',()=>{
                check(v.live.startsWith('https://'),'Use a secure project URL.')
                p.steps.forEach(t=>t.done=true)
                p.deliveries.unshift({...v,date:day()})
                p.status='Submitted'
              }))}>Submit my delivery</button>}
              {p.handover?<HandoverCodes record={p.handover}/>:
              p.status==='Completed'&&p.customerPaidAt&&remote?.project&&<button onClick={()=>form('Confirm customer handover',[
                ['owner','Received by'],...['admin','manager','staff','client'].map(k=>[k,k+' app URL','url'])
              ],v=>remote.project({...v,id:p.id,action:'handover'}),'Confirm on-site setup & delivery')}>Confirm handover</button>}
              {p.sale && !p.customerPaidAt && (
                fullyPaid(a, by(a.invoices, p.sale)) ?
                  <button onClick={() => commit('Project marked paid · ' + p.name, () =>
                    markPaid(db, by(a.invoices, p.sale), day())
                  )}>Mark project paid</button> :
                  <RecordLink page="invoices" id={p.sale}>Review payments</RecordLink>
              )}
              {active(p) && (
                <>
                  {p.status === 'Submitted' ? (
                    <>
                      <button onClick={() => change(p, 'Completed')}>Approve delivery</button>
                      <button onClick={() => change(p, 'Revision requested')}>Request revision</button>
                    </>
                  ) : (
                    <button onClick={() => edit(p)}>Edit project</button>
                  )}
                  <button onClick={() => change(p, 'Cancelled')}>Cancel</button>
                </>
              )}
            </Info>
            {!!p.bugs?.length&&<details>
              <summary>Bugs · {p.bugs.filter(b=>!b.fixedAt).length} new · {p.bugs.filter(b=>b.fixedAt).length} fixed</summary>
              {p.bugs.map(b=><div key={b.id}>
                <Info title={b.title} sub={dateText(b.date)+' · '+b.stage+' project'} status={b.fixedAt?'Fixed':'New'}/>
                <p style={{whiteSpace:'pre-wrap'}}>{b.description}</p>
                {b.fixedAt&&<p style={{whiteSpace:'pre-wrap'}}>Fixed {dateText(b.fixedDate)} · {b.resolution}</p>}
              </div>)}
            </details>}
            <progress max="100" value={progress(p)} aria-label={p.name + ' progress'} />
            <details open={!!focus && (p.status === 'Submitted' || p.blockers.some(b => !b.closed))}>
              <summary>
                {progress(p)}% · Milestones, blockers & delivery ({p.deliveries.length})
              </summary>
              <p>{p.scope}</p>
              {p.steps.map((t) => (
                <p key={t.title}>
                  {t.done ? '✓' : '○'} {t.title} · {t.due} · {t.evidence}
                </p>
              ))}
              {p.blockers.map((b, i) => (
                <Info key={i} title={b.text} sub={b.feedback} status={b.closed ? 'Resolved' : 'Open'}>
                  {!b.closed && (
                    <button
                      onClick={() =>
                        form('Send feedback', [['feedback', 'Admin feedback', 'textarea']], (v) =>
                          commit('Blocker reviewed · ' + p.name, () => {
                            b.feedback = v.feedback
                            logProject(p, v.feedback)
                          }),
                        )
                      }
                    >
                      Respond
                    </button>
                  )}
                </Info>
              ))}
              {p.assets.map((x) => (
                <p key={x.id}>{x.name} {remote&&x.mediaId&&<button onClick={()=>remote.download(x.mediaId)}>Download</button>}</p>
              ))}
              {p.deliveries.map((v, i) => (
                <div key={i}>
                  <p>
                    {v.date} · {v.notes} · {v.proof}
                  </p>
                  <a target="_blank" rel="noreferrer" href={v.live}>
                    Live project
                  </a>{' '}
                  {v.demo&&<a target="_blank" rel="noreferrer" href={v.demo}>
                    Demo
                  </a>}
                </div>
              ))}
            </details>
          </>
        )}
      />
    </>
  )
}
