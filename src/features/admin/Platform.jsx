import { useState } from 'react'
import { day } from '../distributor/data'
import { uid, by, roles } from './model'
import { useAdmin, List, Info, Tabs, opts, check } from './ui'
import { Rules } from './Finance'
const sections = [
  'Homepage',
  'Products',
  'Portfolio',
  'Directors',
  'Gallery',
  'Testimonials',
  'Media library',
]
const optional = { required: false }
export function CMS() {
  const {
    db: { a },
    commit,
    form,
    match,
  } = useAdmin()
  const [section, set] = useState('Homepage')
  function edit(r) {
    form(
      r ? 'Edit draft' : 'Create draft',
      [
        ['title', 'Title', 'text', r?.title],
        ['body', 'Content', 'textarea', r?.body],
        [
          'url',
          'Image URL (optional)',
          'url',
          r?.url?.startsWith('data:') ? '' : r?.url,
          { ...optional, pattern: 'https://.+' },
        ],
        [
          'file',
          'Local image (optional, max 250 KB)',
          'file',
          undefined,
          { ...optional, accept: 'image/jpeg,image/webp,image/png' },
        ],
      ],
      async (v, data) => {
        const file = data.get('file')
        delete v.file
        if (!v.url && r?.url?.startsWith('data:')) v.url = r.url
        if (file.size) {
          check(
            file.size <= 250000 && ['image/jpeg', 'image/webp', 'image/png'].includes(file.type),
            'Choose a PNG, WebP or JPEG under 250 KB.',
          )
          v.url = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = () => reject(Error('Cannot read image'))
            reader.readAsDataURL(file)
          })
        }
        commit('Draft saved · ' + v.title, () => {
          if (r) Object.assign(r, v, { status: 'Draft' })
          else a.content.unshift({ ...v, id: uid(), section, status: 'Draft' })
        })
      },
    )
  }
  function publish(r, status) {
    commit(status + ' · ' + r.title, () => {
      r.status = status
      r.live = status === 'Published' ? { title: r.title, body: r.body, url: r.url } : null
      if (status === 'Published' && r.section === 'Homepage')
        for (const x of a.content)
          if (x !== r && x.section === 'Homepage' && x.live) {
            x.live = null
            x.status = 'Archived'
          }
    })
  }
  return (
    <>
      <Tabs options={sections} value={section} set={set} />
      <div className="acActions">
        <button className="acPrimary" onClick={() => edit()}>
          Create draft
        </button>
        <a className="acBtn" href="/">
          View public site
        </a>
      </div>
      <p>
        Publish to this tab’s website preview. The current live version stays up while you edit a draft.
      </p>
      <List
        rows={a.content.filter((r) => r.section === section && match(r))}
        render={(r) => (
          <>
            <Info title={r.title} status={r.status}>
              <button onClick={() => edit(r)}>Edit</button>
              {r.status !== 'Published' && (
                <button onClick={() => publish(r, 'Published')}>Publish</button>
              )}
              {r.status !== 'Archived' && (
                <button onClick={() => publish(r, 'Archived')}>Archive</button>
              )}
            </Info>
            <details className="acCMSPreview">
              <summary>Preview</summary>
              <h3>{r.title}</h3>
              <p>{r.body}</p>
              {r.url && <img loading="lazy" src={r.url} alt={r.title} />}
            </details>
          </>
        )}
      />
    </>
  )
}
export function Messages() {
  const {
    db: { s, a },
    people,
    form,
    commit,
    match,
  } = useAdmin()
  function create(kind) {
    const targets = {
      Role: roles,
      Team: opts(s.teams),
      Individual: opts(people.filter((u) => u.status === 'Active')),
    }[kind]
    form(
      'Compose notification',
      [
        ...(targets ? [['target', kind, targets]] : []),
        ['title', 'Subject'],
        ['body', 'Message', 'textarea'],
        ['schedule', 'Schedule locally (optional)', 'datetime-local', undefined, optional],
      ],
      (v) => {
        const recipients = people
          .filter(
            (u) =>
              u.status === 'Active' &&
              (kind === 'Broadcast' ||
                (kind === 'Team'
                  ? u.team === v.target
                  : kind === 'Role'
                    ? u.role === v.target
                    : u.id === v.target)),
          )
          .map((u) => u.id)
        check(recipients.length, 'No active recipients.')
        commit('Notification queued · ' + v.title, () =>
          a.messages.unshift({ ...v, id: uid(), kind, recipients, status: 'Scheduled' }),
        )
      },
    )
  }
  return (
    <>
      <div className="acActions">
        {['Broadcast', 'Role', 'Team', 'Individual'].map((t) => (
          <button className="acBtn" key={t} onClick={() => create(t)}>
            {t}
          </button>
        ))}
      </div>
      <p>Preview delivery runs while the console is open. No external messages are sent.</p>
      <List
        rows={a.messages.filter(match)}
        render={(m) => (
          <Info
            title={m.title}
            sub={[m.kind, m.recipients.length + ' recipients', m.schedule, m.body]
              .filter(Boolean)
              .join(' · ')}
            status={m.status}
          >
            {m.status === 'Scheduled' && (
              <button
                onClick={() => commit('Cancelled notice · ' + m.title, () => (m.status = 'Cancelled'))}
              >
                Cancel
              </button>
            )}
          </Info>
        )}
      />
    </>
  )
}
export function deliver({ s, d, a }) {
  let changed = false
  for (const m of a.messages) {
    if (m.status !== 'Scheduled' || (m.schedule && Date.parse(m.schedule) > Date.now())) continue
    changed = true
    m.status = 'Delivered in preview'
    const text = m.title + ' · ' + m.body
    if (m.recipients.includes('dist')) s.alerts.unshift({ page: 'Notifications', text })
    for (const u of a.users.filter((u) => u.role === 'Developer' && m.recipients.includes(u.id)))
      (d.notices ??= []).unshift({ id: m.id, developer: u.id, text, date: day() })
    for (const p of s.partners) if (m.recipients.includes(p.id)) (p.notices ??= []).unshift(text)
  }
  return changed
}
export function Security() {
  const {
    db: { a, d },
    page,
    form,
    commit,
    match,
  } = useAdmin()
  const [tab, set] = useState('Audit log')
  if (page === 'credentials')
    return (
      <>
        <p>
          Demo credential metadata only. Rotation replaces the simulated version and invalidates pending
          requests.
        </p>
        <List
          rows={d.projects
            .flatMap((p) => p.credentials.map((c) => ({ p, c, id: c.id })))
            .filter((x) => match(x.c, x.p.name))}
          empty="No credentials yet. Add a generated test credential in an active developer project."
          render={({ c, p }) => (
            <>
              <Info
                title={c.label}
                sub={[p.name, c.provider, c.environment, 'Version ' + (c.version || 1)].join(' · ')}
                status={c.status}
              >
                <button
                  onClick={() =>
                    form(
                      'Rotate credential',
                      [['confirm', 'Type ROTATE', 'text', undefined, { pattern: 'ROTATE' }]],
                      () =>
                        commit('Rotated credential · ' + c.label, () => {
                          c.version = (c.version || 1) + 1
                          c.status = 'Sealed'
                          c.history.unshift(day() + ' · Version ' + c.version + ' rotated')
                        }),
                    )
                  }
                >
                  Rotate
                </button>
              </Info>
              {c.history.map((h, i) => (
                <p className="acEvent" key={i}>
                  {h}
                </p>
              ))}
            </>
          )}
        />
      </>
    )
  if (page === 'logs')
    return (
      <>
        <Tabs options={['Audit log', 'Access log', 'Sessions']} value={tab} set={set} />
        {tab === 'Sessions' ? (
          <List
            rows={a.sessions}
            render={(r) => (
              <Info title={r.name} status={r.status}>
                {r.id !== 'current' && r.status === 'Active' && (
                  <button
                    onClick={() => commit('Session revoked · ' + r.name, () => (r.status = 'Revoked'))}
                  >
                    Revoke session
                  </button>
                )}
              </Info>
            )}
          />
        ) : (
          <List
            rows={[
              ...a.logs,
              ...d.projects.flatMap((p) =>
                p.credentials.flatMap((c) =>
                  c.history.map((text, i) => ({
                    id: c.id + '-' + i,
                    text: c.label + ' · ' + text,
                    at: p.name,
                    actor: 'Developer vault',
                    access: true,
                  })),
                ),
              ),
            ].filter((l) => match(l) && (tab === 'Audit log' || l.access))}
            render={(l) => <Info title={l.text} sub={l.at + ' · ' + l.actor} />}
          />
        )}
      </>
    )
  const config = a.settings
  return (
    <>
      <div className="acCard">
        <h3>{config.company} · Company settings</h3>
        <p>
          Website title · {config.site} · {config.support}
        </p>
        <p>
          MFA · {config.mfa} · {config.approval} · {config.timezone} · {config.currency}
        </p>
        <button
          className="acBtn"
          onClick={() =>
            form(
              'Save settings',
              [
                ['company', 'Company', 'text', config.company],
                ['site', 'Website title', 'text', config.site],
                ['support', 'Support email', 'email', config.support],
                ['mfa', 'MFA policy (preview)', ['Required', 'Admin only', 'Optional'], config.mfa],
                [
                  'approval',
                  'Approval workflow',
                  ['Manual review', 'Manual review with note'],
                  config.approval,
                ],
                ['density', 'Display density', ['Comfortable', 'Compact'], config.density],
              ],
              (v) => commit('System settings updated', () => Object.assign(config, v)),
            )
          }
        >
          Edit settings
        </button>
      </div>
      <Rules />
    </>
  )
}
