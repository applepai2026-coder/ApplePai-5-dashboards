import {TeamDetail,MemberEditor} from './Portfolio.jsx'
import {ResetAccess} from '../ManageAccess'
import { active, assignmentStatus, canAssign, saleStatus } from './sales'
export { active } from './sales'
import { motion, useDragControls } from 'motion/react'
import { createContext, useContext, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X, ChevronRight } from 'lucide-react'
import { day, dateText, sources, stages, money, overdue } from './data'

export const Workspace = createContext(null)
export const useDesk = () => useContext(Workspace)
export const labels = {
  teams: 'Team',
  partners: 'Partner',
  leads: 'Salon lead',
  tasks: 'Assignment',
  meetings: 'Meeting',
  deals: 'Conversion',
  payments: 'Payout',
}
export const actions = {
  teams: 'Create team',
  partners: 'Add new partner',
  leads: 'Add salon lead',
  tasks: 'Create assignment',
}
export const total = (rows, key) => rows.reduce((n, r) => n + r[key], 0)
export const statusOf = (p) => p.lockReason || (p.paid === p.amount ? 'Paid' : p.paid ? 'Partly paid' : 'Eligible')
export function Tag({ children }) {
  const color = ['Active', 'Approved', 'Paid', 'Completed', 'Held', 'Interested'].includes(children)
    ? 'green'
    : ['Rejected', 'High', 'Overdue', 'Cancelled', 'Inactive', 'Not interested'].includes(children)
      ? 'red'
      : ['Pending', 'Negotiation', 'Medium', 'Partly paid'].includes(children)
        ? 'gold'
        : ''
  return <span className={'dTag ' + color}>{children}</span>
}
export function List({ type, rows }) {
  const { show, name, stats } = useDesk()
  const [limit, more] = useState(12)
  if (!rows.length)
    return <div className="dEmpty">No matching records. Try a different search or filter.</div>
  return (
    <>
      {rows.slice(0, limit).map((row) => {
        const title = row.name || name(row.lead)
        const sub = {
          teams: row.area,
          partners: row.email,
          leads: row.area + ' · ' + row.branches + ' branches',
          tasks: row.priority + ' priority',
          meetings: row.type,
          deals: money(row.approvedTotal ?? row.price),
          payments: 'Earned ' + money(row.eligible),
        }
        const metrics = ['partners', 'teams'].includes(type) ? stats(row.id) : null
        return (
          <button className="dRow" key={row.id} onClick={() => show(type, row)}>
            <span>
              <i className="dAvatar" aria-hidden="true">
                {title
                  .split(' ')
                  .map((s) => s[0])
                  .join('')
                  .slice(0, 2)}
              </i>
              <b>{title}</b>
              <small>{sub[type]}</small>
            </span>
            <span>
              {row.partner ? name(row.partner) : name(row.team)}
              <small>{row.partner ? name(row.team) : row.source}</small>
            </span>
            <span>
              {metrics
                ? metrics.open + ' open · ' + metrics.wins + ' won'
                : dateText(row.date || row.earnedAt || row.paidAt || row.created)}
              <small>{row.time || row.outcome}</small>
              {metrics && metrics.done + metrics.open > 0 && (
                <progress
                  aria-label={metrics.done + ' tasks completed'}
                  value={metrics.done}
                  max={metrics.open + metrics.done}
                />
              )}
            </span>
            <span>
              {type === 'teams' ? (
                stats(row.id).members + ' members'
              ) : (
                <Tag>{type === 'payments' ? statusOf(row) : type === 'deals' ? saleStatus(row) : row.status}</Tag>
              )}
              {type === 'tasks' && overdue(row) && <Tag>Overdue</Tag>}
            </span>
            <ChevronRight size={16} />
          </button>
        )
      })}
      {limit < rows.length && (
        <button className="dBtn" onClick={() => more(limit + 12)}>
          Show more
        </button>
      )}
    </>
  )
}

function details(type, row, name) {
  const fields = {
    teams: ['area'],
    partners: ['team', 'status', 'email', 'phone'],
    leads: ['owner', 'phone', 'area', 'address', 'branches', 'team', 'status', 'source', 'notes'],
    tasks: ['partner', 'team', 'status', 'date', 'priority', 'notes', 'reason'],
    meetings: ['partner', 'type', 'status', 'date', 'time', 'mode', 'location', 'outcome', 'notes'],
    deals: ['partner', 'price', 'status', 'paidAt', 'scope', 'reason', 'attachment'],
    payments: ['partner', 'eligible', 'paid', 'paidAt', 'reference', 'partnerFunded', 'fundingReference', 'partnerPaid', 'partnerReference', 'lockReason'],
  }
  const labels = {
    eligible: 'Your commission', paid: 'Your share received', partnerFunded: 'Partner funds received',
    partnerPaid: 'Confirmed by partner', lockReason: 'On hold', date: type === 'tasks' ? 'Deadline' : 'Date',
    notes: type === 'tasks' ? 'Instructions' : 'Notes', paidAt: type === 'deals' ? 'Project paid' : 'Received on',
  }
  const rows = []
  for (const key of fields[type]) {
    let value = row[key]
    if (value == null || value === '' || typeof value === 'object') continue
    if (key === 'partner' || key === 'team') value = name(value)
    if (key === 'status' && type === 'deals') value = saleStatus(row)
    if (['price', 'eligible', 'paid', 'partnerFunded', 'partnerPaid'].includes(key)) value = money(value)
    if (['date', 'paidAt'].includes(key)) value = dateText(value)
    rows.push([labels[key] || key.replace(/([A-Z])/g, ' $1'), value])
  }
  if (row.transfer) rows.push(['Awaiting confirmation', money(row.transfer.amount) + ' · ' + row.transfer.reference])
  return rows
}

export function RecordDialog({ modal, close }) {
  const { type, edit } = modal
  const drag = useDragControls()
  const { origin, remote, db, show, name, stats, commit, team } = useDesk()
  const row = db[type]?.find(item=>item.id===modal.row?.id) || modal.row || {}
  const [lead, setLead] = useState(row.lead || '')
  const [warning, warn] = useState('')
  const [error, fail] = useState('')
  const [cancel, setCancel] = useState(false)
  const selected = db.leads.find((l) => l.id === lead)
  const options = (rows) => rows.map((r) => [r.id, r.name])
  const people = db.partners.filter((p) => p.status === 'Active' && p.team === selected?.team)
  const events = db.history.filter(
    (e) =>
      [e.lead, e.partner, e.team, e.record, e.previousPartner].includes(row.id) ||
      (e.lead === row.lead && row.lead),
  )
  const info = stats(row.id)
  function field(key, label, kind = 'text', config = {}) {
    const { optional, initial, ...props } = config
    const attrs = {
      name: key,
      required: !optional,
      defaultValue: key === 'reason' ? '' : (row[key] ?? initial ?? ''),
      ...props,
    }
    return (
      <label>
        {label}
        {Array.isArray(kind) ? (
          <select {...attrs}>
            <option value="">Select…</option>
            {kind.map((item) =>
              Array.isArray(item) ? (
                <option key={item[0]} value={item[0]}>
                  {item[1]}
                </option>
              ) : (
                <option key={item}>{item}</option>
              ),
            )}
          </select>
        ) : kind === 'textarea' ? (
          <textarea rows="3" {...attrs} />
        ) : (
          <input type={kind} {...attrs} />
        )}
      </label>
    )
  }
  async function submit(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    for (const key in fields) if (typeof fields[key] === 'string') fields[key] = fields[key].trim()
    if (
      !e.currentTarget.checkValidity() ||
      Array.from(e.currentTarget.elements).some(
        (el) => el.required && typeof fields[el.name] === 'string' && !fields[el.name],
      )
    )
      return fail('Please complete the required fields.')
    const other = db[type].filter((item) => item.id !== row.id)
    if (type === 'teams' && other.some((t) => t.name.toLowerCase() === fields.name.toLowerCase()))
      return fail('This team name is in use.')
    if(type==='partners'&&!row.id&&!db.teams.length)return fail('Create a team before adding a partner.')
    if(type==='partners'&&!fields.email)fields.email=row.email||crypto.randomUUID()+'@contact.invalid'
    if (type === 'partners' && other.some((p) => p.email.toLowerCase() === fields.email.toLowerCase()))
      return fail('This email already belongs to a partner.')
    if (
      type === 'partners' &&
      row.id &&
      (fields.team !== row.team || (fields.status && fields.status !== 'Active')) &&
      db.tasks.some((t) => t.partner === row.id && active(t))
    )
      return fail('Reassign open tasks before changing this membership.')
    if (type === 'leads') {
      const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
      const match = other.find(
        (l) =>
          norm(l.name) === norm(fields.name) ||
          (l.phone && l.phone.slice(-10) === fields.phone.slice(-10)),
      )
      if (match && warning !== JSON.stringify(fields)) {
        warn(JSON.stringify(fields))
        return fail(
          'Possible duplicate — ' +
            match.name +
            ' in ' +
            match.area +
            '. Check the owner and location. Submit again to keep both.',
        )
      }
    }
    if (type === 'tasks') {
      if (!selected || (!row.id && !canAssign(db, lead))) return fail('Choose an available salon.')
      if (cancel) fields.partner = row.partner
      else if (!people.some(p => p.id === fields.partner)) return fail('Choose an active team member.')
      fields.status = assignmentStatus(row, fields.partner, cancel)
      fields.team = selected.team
    }
    const item = { created: day(), id: crypto.randomUUID(), ...row, ...fields }
    if (type === 'partners' && !row.id) item.status = 'Active'
    if (!(await commit(type, item)))
      return fail('This record could not be saved. Check its assignment and status.')
    if(type==='partners'&&!row.id&&remote)return show('partners',item)
    close()
  }
  const related = db.tasks.filter((t) => t.lead === row.id || t.partner === row.id || t.team === row.id)
  const canEdit = actions[type] && (type !== 'tasks' || active(row))
  const openTask = related.find(active)
  const title = edit
    ? row.id
      ? 'Edit ' + labels[type].toLowerCase()
      : actions[type]
    : row.name || name(row.lead)
  const leadOptions = db.leads.filter(
    (l) =>
      (!team || team === l.team || l.id === lead) &&
      (row.id ? l.id === lead : canAssign(db, l.id)),
  )
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content
          asChild
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (origin.current?.isConnected) origin.current.focus({ preventScroll: true })
            else document.querySelector('.dTop input')?.focus({ preventScroll: true })
            origin.current = null
          }}
          className="desk dDialog"
          aria-describedby={undefined}
        >
          <motion.div
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.8 }}
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              if (!edit && (info.offset.y > 125 || info.velocity.y > 700)) close()
            }}
          >
            {!edit && (
              <div className="sheetGrip" aria-hidden="true" onPointerDown={(e) => drag.start(e)} />
            )}
            <Dialog.Close className="dIcon dClose" aria-label="Close">
              <X size={19} />
            </Dialog.Close>
            <Dialog.Title>{title}</Dialog.Title>
            {!edit&&['teams','partners'].includes(type)?<TeamDetail row={row} type={type}/>:edit ? (
              <form onSubmit={submit}>
                {type === 'teams' && (
                  <>
                    {field('name', 'Team name')}
                    {field('area', 'Territory')}
                    {row.id&&<><h3>Manage members</h3><MemberEditor team={row}/></>}
                  </>
                )}
                {type === 'partners' && (
                  <>
                    {field('name', 'Full name')}
                    {!row.id&&field('email', 'Work email (optional)', 'email',{optional:true})}
                    {field('phone', 'Mobile username', 'tel', { pattern:'[6-9][0-9]{9}',readOnly:!!row.phone })}
                    {row.id ? (
                      row.status === 'Pending' ? <p>Awaiting Admin approval</p> : field('status', 'Membership', ['Active', 'Inactive'])
                    ) : (
                      <p>The mobile number is the username. After saving, generate a one-time password and share it privately.</p>
                    )}
                  </>
                )}
                {type === 'leads' && (
                  <>
                    {field('name', 'Salon name')}
                    {field('owner', 'Owner name')}
                    {field('phone', 'Owner mobile', 'tel', {
                      pattern: '(?:[+]91)?[0-9]{10}',
                      optional: row.phone === '',
                      placeholder: '10 digits or +91 followed by 10 digits',
                    })}
                    {field('area', 'Main location')}
                    {field('branches', 'Branch count', 'number', { min: 1, initial: 1 })}
                    {field('locations', 'Other branch addresses (one per line)', 'textarea', {
                      optional: true,
                    })}
                    {field('source', 'Lead source', sources)}
                    {field('status', 'Qualification', stages, { initial: 'New' })}
                  </>
                )}
                {['partners', 'leads'].includes(type) &&
                  field('team', 'Team', options(db.teams), {
                    initial: team,
                    disabled: type === 'leads' && !!row.id,
                  })}
                {type === 'leads' && field('notes', 'Qualification notes', 'textarea', { optional: true })}
                {type === 'tasks' && (
                  <>
                    {row.id && (
                      <label className="inlineCheck">
                        <input type="checkbox" checked={cancel} onChange={e => setCancel(e.target.checked)} />
                        Cancel assignment
                      </label>
                    )}
                    <fieldset className="assignmentFields" disabled={cancel}>
                      {field('lead', 'Salon', options(leadOptions), {
                        onChange: e => setLead(e.target.value), disabled: !!row.id,
                      })}
                      <div key={lead}>
                        {field('partner', 'Partner', options(people))}
                      </div>
                      {selected && !people.length && <p>Assign an active partner to {name(selected.team)} first.</p>}
                      {field('date', 'Deadline', 'date', { initial: day(1) })}
                      {field('priority', 'Priority', ['Low', 'Medium', 'High'], { initial: 'Medium' })}
                      {field('notes', 'Instructions', 'textarea')}
                    </fieldset>
                    {row.id && field('reason', cancel ? 'Cancellation reason' : 'Change reason')}
                  </>
                )}
                {error && (
                  <p className="dError" role="alert">
                    {error}
                  </p>
                )}
                <button className="dBtn primaryD">{cancel ? 'Confirm cancellation' : row.id ? 'Save changes' : actions[type]}</button>
              </form>
            ) : (
              <>
                <div className="dActions">
                  {remote&&!remote.readOnly&&type==='partners'&&row.status==='Active'&&<>
                    <button className="dBtn" onClick={()=>remote.inspect(row.id)}>View dashboard</button>
                    <ResetAccess remote={remote} user={row}/>
                  </>}
                  {canEdit && (
                    <button className="dBtn" onClick={() => show(type, row, true)}>
                      Edit {labels[type].toLowerCase()}
                    </button>
                  )}
                  {type === 'teams' && (
                    <button className="dBtn" onClick={() => show('partners', { team: row.id }, true)}>
                      Add partner
                    </button>
                  )}
                  {type === 'leads' && canAssign(db, row.id) && (
                    <button className="dBtn primaryD" onClick={() => show('tasks', { lead: row.id }, true)}>
                      Assign partner
                    </button>
                  )}
                  {type === 'leads' && openTask && (
                    <button className="dBtn" onClick={() => show('tasks', openTask, true)}>Edit assignment</button>
                  )}
                  {row.lead && <button className="dBtn" onClick={() => show('leads', db.leads.find(l => l.id === row.lead))}>View salon</button>}
                </div>
                <dl>
                  {details(type, row, name).map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
                {remote&&[...db.visits,...db.deals].filter(r=>r.mediaId&&(r.lead===row.id||r.task===row.id||r.id===row.id)).map(r=><button key={r.id} className='dBtn' onClick={()=>remote.download(r.mediaId)}>Download {r.attachment}</button>)}
                {type === 'leads' && ['meetings', 'deals'].map(k => {
                  const rows = db[k].filter(r => r.lead === row.id)
                  return rows.length > 0 && <div key={k}><h3>{k === 'deals' ? 'Sales' : 'Meetings'}</h3><List type={k} rows={rows} /></div>
                })}
                {type === 'leads' &&
                  [row.area, ...(row.locations || '').split('\n')].filter(Boolean).map((place, i) => (
                    <a
                      className="dLink"
                      key={i}
                      target="_blank"
                      rel="noreferrer"
                      href={
                        'https://www.google.com/maps/search/?api=1&query=' +
                        encodeURIComponent(row.name + ' ' + place)
                      }
                    >
                      Open {place} in Maps ↗
                    </a>
                  ))}
                {['teams', 'partners'].includes(type) && (
                  <p>
                    {info.open} assigned · {info.done} completed · {info.wins} paid sales
                  </p>
                )}
                {type === 'teams' && (
                  <>
                    <h3>Members</h3>
                    <List type="partners" rows={db.partners.filter((p) => p.team === row.id)} />
                    <label>
                      Add existing partner
                      <select
                        value=""
                        onChange={(e) => {
                          const partner = db.partners.find((p) => p.id === e.target.value)
                          if (partner) show('partners', { ...partner, team: row.id }, true)
                        }}
                      >
                        <option value="">Choose partner to transfer…</option>
                        {db.partners
                          .filter(
                            (p) =>
                              p.team !== row.id &&
                              !db.tasks.some((t) => t.partner === p.id && active(t)),
                          )
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  </>
                )}
                {related.length > 0 && (
                  <>
                    <h3>Workload</h3>
                    <List type="tasks" rows={related} />
                  </>
                )}
                <h3>Activity history</h3>
                {events.length ? (
                  events.map((e) => (
                    <p className="dEvent" key={e.id}>
                      {dateText(e.date)} · {e.text}
                    </p>
                  ))
                ) : (
                  <p>No updates yet</p>
                )}
              </>
            )}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
