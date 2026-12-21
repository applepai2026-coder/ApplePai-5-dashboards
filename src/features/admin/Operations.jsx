import {mobile} from '../mobile'
import ProjectWorkspace from './ProjectWorkspace'
import {plusWorkdays} from '../projectRules'
import {ResetAccess} from '../ManageAccess'
import { CRM, approveDelivery, fullyPaid, markPaid, successful } from '../business'
import { assignmentStatus } from '../distributor/sales'
import { useSearchParams } from 'react-router-dom'
import { useState } from 'react'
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
                  <RecordLink page={'projects?enquiry='+encodeURIComponent(r.id)}>Accept and assign</RecordLink>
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
              <RecordLink page={'projects?lead='+encodeURIComponent(l.id)}>
                Open project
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

export function Projects() {
  const {remote}=useAdmin()
  const {
    db,
    db: { s, d, a },
    people,
    form,
    commit,
    focus,
    go,
  } = useAdmin()
  const self=remote?.me.id||'admin'
  const developers = [[self,'Myself · no developer fee'],...opts(people.filter((p) => p.role === 'Developer' && p.status === 'Active'))]
  const sales = s.deals.filter((r) => approved(r) && !d.projects.some((p) => p.sale === r.id))
  function edit(p, saleId) {
    const options = sales.filter(r=>!saleId||r.id===saleId).map((r) => [r.id, by(s.leads, r.lead)?.name + ' · ' + money(r.price)])
    const fields = [
      ['developer', 'Assigned developer', developers, p?.developer],
      ['due', 'Delivery deadline', 'date', p?.due || plusWorkdays(day())],
      ['priority','Priority',['Low','Medium','High','Urgent'],p?.priority||'High'],
      ['scope','Project requirements','textarea',p?.scope||by(s.deals,saleId)?.scope,{maxLength:3000}],
      ['instructions','Customisations & instructions','textarea',p?.instructions,{required:false,maxLength:2000,placeholder:'Leave out credentials and customer contact details.'}],
      ['domain','Preferred domain','text',p?.domain,{required:false,maxLength:200}],
      ...(remote?.upload?[['attachment','Project brief or screenshot','file','',{required:false,accept:'image/jpeg,image/png,image/webp,application/pdf'}]]:[]),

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
      async ({attachment,...v},data) => {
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
        const file=data.get('attachment')
        const asset=attachment?{id:uid(),type:file.type,name:file.name,mediaId:await remote.upload(file,'projects')}:null
        commit('Project assigned · ' + project.name, () => {
          if(asset)project.assets.unshift(asset)
          if (p && p.developer !== v.developer) p.status = 'New assignment'
          Object.assign(project, { ...v, steps, assignedAt:p?.assignedAt&&p.developer===v.developer?p.assignedAt:day(),selfDevelopment:v.developer===self,fee:v.developer===self?0:CRM.developer })
          logProject(project, 'Assigned to ' + (by(people, v.developer)?.name || 'Admin'))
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
    if (status === 'Completed') form('Approve delivery · '+p.name,[],submit,'Approve delivery')
    else form(status === 'Cancelled' ? 'Cancel project' : 'Request revision', [note], submit)
  }
  function delivery(p) {
    const developer=by(people,p.developer)
    const phone=mobile(developer?.phone||'')
    const submission=p.deliveries[0]
    function release(v){
      return <div className="adBlock">
        <strong>Submitted · {dateText(v.date)}</strong>
        <p>{v.notes} {v.proof}</p>
        <div className="axButtons">{['live','demo'].map(k=>/^https:\/\//i.test(v[k])&&
          <a key={k} href={v[k]} target="_blank" rel="noreferrer">{k==='live'?'Open live project':'View demo'}</a>)}</div>
      </div>
    }
    return (
      <section className="adDelivery">
        <div className="adProgress">
          <div className="acLine"><b>{p.status}</b><strong>{progress(p)}%</strong></div>
          <progress max="100" value={progress(p)} aria-label={p.name+' progress'}/>
          <div className="acLine"><span>{p.selfDevelopment?'Admin':developer?.name} · {money(p.fee)}</span>
            <b>{late(p)?'Overdue':'Due'} · {dateText(p.due)}</b></div>
        </div>
        <div className="axButtons">
          {!p.selfDevelopment&&phone&&<a href={'tel:+91'+phone}>Call developer</a>}
          {active(p)&&p.status!=='Submitted'&&<button onClick={()=>edit(p)}>Edit project</button>}
        </div>
        <div className="adBlock"><strong>Project brief · {p.priority}</strong><p>{p.scope}</p>
          {p.instructions&&<p>{p.instructions}</p>}{p.domain&&<small>Domain · {p.domain}</small>}
          {p.feedback&&<p>Revision · {p.feedback}</p>}
          {p.assets.map(x=><div key={x.id}>{x.name} {remote&&x.mediaId&&<button onClick={()=>remote.download(x.mediaId)}>Download</button>}</div>)}
        </div>
        {submission&&release(submission)}
        {p.deliveries.length>1&&<details><summary>Earlier submissions · {p.deliveries.length-1}</summary>
          {p.deliveries.slice(1).map((v,i)=><div key={i}>{release(v)}</div>)}</details>}
        <div className="axButtons">
          {p.selfDevelopment&&p.status==='New assignment'&&<button className="acPrimary" onClick={()=>commit('Development started',()=>{
            p.status='In progress'
            logProject(p,'Development started')
          })}>Start development</button>}
          {p.selfDevelopment&&['In progress','Revision requested'].includes(p.status)&&
              <button onClick={()=>form('Submit my development', [['live','Live URL','url'],['notes','Completion notes','textarea']],v=>commit('Self development submitted',()=>{
                check(v.live.startsWith('https://'),'Use a secure project URL.')
                p.steps.forEach(t=>t.done=true)
                p.deliveries.unshift({...v,date:day()})
                p.status='Submitted'
                logProject(p,'Self development submitted')
              }))}>Submit my delivery</button>}
              {p.sale && !p.customerPaidAt && (
                fullyPaid(a, by(a.invoices, p.sale)) ?
                  <button onClick={() => commit('Project marked paid · ' + p.name, () =>
                    markPaid(db, by(a.invoices, p.sale), day())
                  )}>Mark project paid</button> :
                  <RecordLink page="invoices" id={p.sale}>Review payments</RecordLink>
              )}
          {p.status==='Submitted'&&<>
            <button className="acPrimary" onClick={()=>change(p,'Completed')}>Approve delivery</button>
            <button onClick={()=>change(p,'Revision requested')}>Request revision</button>
          </>}
        </div>
        <details open={active(p)}>
          <summary>Milestones · {p.steps.filter(t=>t.done).length} of {p.steps.length}</summary>
          {p.steps.map(t=><div className="adStep" key={t.title}>
            <b>{t.done?'✓':'○'} {t.title}</b><small>{dateText(t.due)}</small>
            {t.evidence&&<p>{t.evidence}</p>}
            {p.selfDevelopment&&active(p)&&p.status!=='Submitted'&&!t.done&&
              <button onClick={()=>form('Complete milestone',[['evidence','Completion notes','textarea']],v=>commit('Milestone completed',()=>{
                t.done=true;t.evidence=v.evidence;p.status='In progress';logProject(p,t.title+' completed')
              }))}>Complete milestone</button>}
          </div>)}
        </details>
        {!!p.blockers.length&&<h3>Blockers · {p.blockers.filter(b=>!b.closed).length} open</h3>}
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
        {active(p)&&<details><summary>Project settings</summary>
          <button onClick={()=>change(p,'Cancelled')}>Cancel project</button></details>}
      </section>
    )
  }
  return <ProjectWorkspace assign={sale=>edit(null,sale.id)} delivery={delivery}/>
}
