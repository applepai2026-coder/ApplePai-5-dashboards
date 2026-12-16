import { motion, useDragControls } from 'motion/react'
import { createContext, useContext, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X, ChevronRight } from 'lucide-react'
import { day, dateText, states, sources, stages, money, overdue } from './data'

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
  partners: 'Invite partner',
  leads: 'Add salon lead',
  tasks: 'Create assignment',
  meetings: 'Schedule meeting',
  deals: 'Request conversion',
}
export const total = (rows, key) => rows.reduce((n, r) => n + r[key], 0)
export const statusOf = (p) => (p.paid === p.amount ? 'Paid' : p.paid ? 'Partly paid' : 'Eligible')
export const active = (t) => states.slice(0, 3).includes(t.status)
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
    return <div className="dEmpty">No matching records. Try a different filter or date range.</div>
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
          deals: money(row.price),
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
                : dateText(row.date || row.created)}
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
                <Tag>{type === 'payments' ? statusOf(row) : row.status}</Tag>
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

export function RecordDialog({ modal, close }) {
  const { type, row = {}, edit } = modal
  const drag = useDragControls()
  const { origin, db, show, name, stats, commit, team, files } = useDesk()
  const [lead, setLead] = useState(row.lead || '')
  const [warning, warn] = useState('')
  const [error, fail] = useState('')
  const [status, setStatus] = useState(row.status)
  const selected = db.leads.find((l) => l.id === lead)
  const options = (rows) => rows.map((r) => [r.id, r.name])
  const people = db.partners.filter((p) => p.status === 'Active' && p.team === selected?.team)
  const assigned = db.tasks.find((t) => t.lead === lead && t.status !== 'Cancelled')
  const proposed = row.partner || assigned?.partner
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
  function submit(e) {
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
    if (type === 'partners' && other.some((p) => p.email.toLowerCase() === fields.email.toLowerCase()))
      return fail('This email already belongs to a partner.')
    if (
      type === 'partners' &&
      row.id &&
      (fields.team !== row.team || fields.status !== 'Active') &&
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
    if (selected) {
      if (
        type === 'tasks' &&
        row.id &&
        fields.status !== 'Cancelled' &&
        states.indexOf(fields.status) < states.indexOf(row.status)
      )
        return fail('Choose the current status or a later step.')
      fields.team = selected.team
      if (!fields.partner) fields.partner = assigned?.partner
      if (type === 'tasks' && other.some((t) => t.lead === lead && active(t)))
        return fail('This lead already has an open assignment. Edit that assignment to reassign it.')
      if (type === 'deals' && other.some((d) => d.lead === lead && d.status !== 'Rejected'))
        return fail('This sale is already approved or under review.')
    }
    const item = { created: day(), id: crypto.randomUUID(), ...row, ...fields }
    if (type === 'deals') {
      item.status = 'Pending'
      item.price = Number(fields.price)
      item.attachment = fields.attachment.name
      if (item.attachment) files.current.set(item.id, fields.attachment)
    }
    if (type === 'partners' && !row.id) item.status = 'Pending'
    if (type === 'tasks' && !row.id) item.status = 'Assigned'
    if (type === 'meetings' && row.id && (row.date !== item.date || row.time !== item.time))
      item.previous = row.date + ' ' + row.time
    if (!commit(type, item))
      return fail('This record could not be saved. Check its assignment and status.')
    close()
  }
  const related = db.tasks.filter((t) => t.lead === row.id || t.partner === row.id || t.team === row.id)
  const canEdit =
    actions[type] &&
    type !== 'deals' &&
    !(type === 'tasks' && !active(row)) &&
    !(type === 'meetings' && ['Held', 'Cancelled', 'No show'].includes(row.status))
  const title = edit
    ? row.id
      ? 'Edit ' + labels[type].toLowerCase()
      : actions[type]
    : row.name || name(row.lead)
  const leadOptions = db.leads.filter(
    (l) =>
      (!team || team === l.team || l.id === lead) &&
      !db.deals.some((d) => d.lead === l.id && d.status === 'Approved' && l.id !== lead),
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
            {edit ? (
              <form onSubmit={submit}>
                {type === 'teams' && (
                  <>
                    {field('name', 'Team name')}
                    {field('area', 'Territory')}
                  </>
                )}
                {type === 'partners' && (
                  <>
                    {field('name', 'Full name')}
                    {field('email', 'Work email', 'email')}
                    {field('phone', 'Phone (optional)', 'tel', { optional: true })}
                    {row.id ? (
                      field('status', 'Membership', ['Active', 'Pending', 'Inactive'])
                    ) : (
                      <p>Preview invitation only. No email will be sent.</p>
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
                {['tasks', 'meetings', 'deals'].includes(type) && (
                  <>
                    {field('lead', 'Salon', options(leadOptions), {
                      onChange: (e) => setLead(e.target.value),
                      disabled: !!row.id,
                    })}
                    <div key={lead}>
                      {field('partner', 'Partner', options(people), {
                        initial: proposed,
                        disabled: !!row.id && type === 'meetings',
                      })}
                    </div>
                    {selected && !people.length && (
                      <p>Assign an active partner to {name(selected.team)} first.</p>
                    )}
                  </>
                )}
                {type === 'tasks' && (
                  <>
                    {field('priority', 'Priority', ['Low', 'Medium', 'High'], { initial: 'Medium' })}
                    {field('date', 'Deadline', 'date', { initial: day(1) })}
                    {row.id &&
                      field('status', 'Task status', [...states, 'Cancelled'], {
                        onChange: (e) => setStatus(e.target.value),
                      })}
                    {row.id &&
                      field(
                        'reason',
                        status === 'Cancelled' ? 'Cancellation reason' : 'Change reason',
                        'text',
                        { initial: '' },
                      )}
                  </>
                )}
                {type === 'meetings' && (
                  <>
                    {field('type', 'Meeting type', ['Visit', 'Follow-up', 'Demo', 'Demo request'])}
                    {field('date', 'Meeting date', 'date', { initial: day() })}
                    {field('time', 'Time (IST)', 'time')}
                    {field(
                      'status',
                      'Meeting status',
                      ['Proposed', 'Confirmed', 'Held', 'Cancelled', 'No show'],
                      { initial: 'Proposed', onChange: (e) => setStatus(e.target.value) },
                    )}
                    {status === 'Held' &&
                      field('outcome', 'Outcome', [
                        'Interested',
                        'Not interested',
                        'Negotiation',
                        'Follow-up',
                      ])}
                  </>
                )}
                {type === 'deals' && (
                  <>
                    {field('price', 'Agreed quote (₹)', 'number', { min: 1, step: '0.01' })}
                    {field('scope', 'Agreed scope', 'textarea')}
                    <label>
                      Quotation (optional, available until refresh)
                      <input name="attachment" type="file" accept=".pdf,image/*" />
                    </label>
                    <label className="inlineCheck">
                      <input type="checkbox" required />
                      Owner confirmed the price and scope
                    </label>
                  </>
                )}
                {['leads', 'tasks', 'meetings'].includes(type) &&
                  field(
                    'notes',
                    type === 'tasks'
                      ? 'Instructions'
                      : type === 'meetings'
                        ? 'Visit report / next action'
                        : 'Qualification notes',
                    'textarea',
                    { optional: type === 'leads' || (type === 'meetings' && status !== 'Held') },
                  )}
                {error && (
                  <p className="dError" role="alert">
                    {error}
                  </p>
                )}
                <button className="dBtn primaryD">{row.id ? 'Save changes' : actions[type]}</button>
              </form>
            ) : (
              <>
                <div className="dActions">
                  {canEdit && (
                    <button className="dBtn" onClick={() => show(type, row, true)}>
                      Edit {labels[type].toLowerCase()}
                    </button>
                  )}
                  {type === 'teams' && (
                    <button className="dBtn" onClick={() => show('partners', { team: row.id }, true)}>
                      Invite partner
                    </button>
                  )}
                  {type === 'leads' &&
                    ['tasks', 'meetings', 'deals'].map((k) => (
                      <button key={k} className="dBtn" onClick={() => show(k, { lead: row.id }, true)}>
                        {actions[k]}
                      </button>
                    ))}
                  {type === 'tasks' && (
                    <button
                      className="dBtn"
                      onClick={() => show('meetings', { lead: row.lead, partner: row.partner }, true)}
                    >
                      Schedule meeting
                    </button>
                  )}
                </div>
                <dl>
                  {Object.entries(row)
                    .filter(([k, v]) => v !== '' && !['id', 'name', 'locations'].includes(k))
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>{k.replace(/([A-Z])/g, ' $1')}</dt>
                        <dd>
                          {['team', 'partner', 'lead'].includes(k)
                            ? name(v)
                            : [
                                  'amount',
                                  'price',
                                  'eligible',
                                  'paid',
                                  'partnerAmount',
                                  'partnerPaid',
                                ].includes(k)
                              ? money(v)
                              : v}
                        </dd>
                      </div>
                    ))}
                </dl>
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
                {files.current.has(row.id) && (
                  <button
                    className="dBtn"
                    onClick={() => {
                      const a = document.createElement('a')
                      a.href = URL.createObjectURL(files.current.get(row.id))
                      a.download = row.attachment
                      a.click()
                      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                    }}
                  >
                    Download quotation
                  </button>
                )}
                {['teams', 'partners'].includes(type) && (
                  <p>
                    {info.open} assigned · {info.done} completed · {info.wins} conversions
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
