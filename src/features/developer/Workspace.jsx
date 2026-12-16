import { useState, useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { Emblem, Readiness } from './DashboardUI'
import { Link, useNavigate } from 'react-router-dom'
import { Check, LockKeyhole, Download, FileText, Upload, ChevronRight } from 'lucide-react'
import { money, dateText, day } from '../distributor/data'
import { working, progress, tabs, late, path } from './model'

export { path }
export function Badge({ p }) {
  return (
    <span className={'dvTag ' + (late(p) ? 'late' : p.status.split(' ')[0])}>
      {late(p) ? 'Overdue · ' : ''}
      {p.status}
    </span>
  )
}
export function Progress({ p }) {
  return (
    <>
      <div className="dvLine">
        <b>Development progress</b>
        <b>{progress(p)}%</b>
      </div>
      <progress aria-label="Development progress" value={progress(p)} max="100" />
      <div className="dvLine">
        <small>
          {p.steps.filter((s) => s.done).length} / {p.steps.length} milestones
        </small>
        <small className={late(p) ? 'dvRed' : ''}>Due {dateText(p.due)}</small>
      </div>
    </>
  )
}
export function ProjectCard({ p, accept }) {
  return (
    <article className="dvBox">
      <div className="dvLine">
        <div className="dvLine">
          <Emblem p={p} />
          <small>{p.id}</small>
        </div>
        <Badge p={p} />
      </div>
      <h3>
        <Link to={path(p)}>{p.name}</Link>
      </h3>
      <p>{p.scope}</p>
      <Progress p={p} />
      <div className="dvLine dvRule">
        <b>{money(p.fee)}</b>
        <small className="dvPriority" data-level={p.priority}>
          {p.priority} priority
        </small>
        {p.status === 'New assignment' ? (
          <button className="dvPrimary" onClick={() => accept(p)}>
            Accept project
          </button>
        ) : (
          <Link className="dvBtn" to={path(p)}>
            Open workspace <ChevronRight />
          </Link>
        )}
      </div>
    </article>
  )
}
function Assets({ p, update, files }) {
  const [percent, set] = useState(null),
    [error, warn] = useState('')
  const reader = useRef(null)
  useEffect(() => () => reader.current?.abort(), [])
  const [dragging, drag] = useState(false)
  function upload(file) {
    if (!file || reader.current?.readyState === 1) return
    set(null)
    warn('')
    if (
      !['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'].includes(file.type) ||
      file.size > 10 * 1024 * 1024 ||
      !file.size
    )
      return warn('Choose a non-empty PNG, JPG, WebP, PDF or text file up to 10 MB.')
    const r = new FileReader()
    reader.current = r
    set(0)
    r.onprogress = (ev) => set(Math.round((100 * ev.loaded) / file.size))
    r.onerror = () => {
      warn('Could not read the file. Try again.')
      set(null)
    }
    r.onload = () => {
      const asset = { id: crypto.randomUUID(), name: file.name, type: file.type }
      files.current.set(asset.id, URL.createObjectURL(file))
      update({ assets: [asset, ...p.assets] }, 'Asset added · ' + file.name)
      set(100)
    }
    r.readAsArrayBuffer(file)
  }
  const brief =
    p.name +
    ' · ' +
    p.scope +
    '\n' +
    p.steps.map((s) => s.title + ' · ' + s.owner + ' · ' + s.due).join('\n')
  return (
    <>
      <h3>Project assets</h3>
      {working(p) && (
        <>
          <label
            className="dvUpload"
            data-drag={dragging}
            onDragOver={(e) => {
              e.preventDefault()
              drag(true)
            }}
            onDragLeave={() => drag(false)}
            onDrop={(e) => {
              e.preventDefault()
              drag(false)
              upload(e.dataTransfer.files[0])
            }}
          >
            <Upload />
            Drop a screenshot or delivery file here{' '}
            <small>PNG, JPG, WebP, PDF or text · Up to 10 MB</small>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
              disabled={percent !== null && percent < 100}
              onChange={(e) => {
                upload(e.target.files[0])
                e.target.value = ''
              }}
            />
          </label>
          <p>
            Preview files stay in memory until you leave the developer dashboard. Only filenames are
            saved in this tab.
          </p>
        </>
      )}
      {percent !== null && (
        <div role="status">
          <progress max="100" value={percent} />
          {percent}% loaded
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="dvGrid">
        {p.assets.map((a) => {
          const url = files.current.get(a.id)
          return (
            <div className="dvBox" key={a.id}>
              <b>{a.name}</b>
              {url ? (
                <>
                  {a.type.startsWith('image') ? (
                    <img src={url} alt={a.name} />
                  ) : (
                    <iframe sandbox="" src={url} title={a.name} />
                  )}
                  <div className="dvLine">
                    <a className="dvBtn" href={url} target="_blank" rel="noreferrer">
                      Preview
                    </a>
                    <a className="dvBtn" href={url} download={a.name}>
                      <Download />
                      Download
                    </a>
                  </div>
                </>
              ) : (
                <p>Local preview expired. Attach again to preview.</p>
              )}
            </div>
          )
        })}
      </div>
      <h3>Documents</h3>
      <details>
        <summary>
          <FileText /> Project brief
        </summary>
        <pre>{brief}</pre>
        <a
          className="dvBtn"
          href={'data:text/plain;charset=utf-8,' + encodeURIComponent(brief)}
          download={p.id + '.txt'}
        >
          Download brief
        </a>
      </details>
    </>
  )
}
function Vault({ p, update }) {
  const [request, set] = useState('')
  const [revealed, reveal] = useState('')
  useEffect(() => {
    if (revealed) {
      const timer = setTimeout(() => reveal(''), 15000)
      return () => clearTimeout(timer)
    }
  }, [revealed])
  function log(c, text) {
    const next = { ...c, history: [day() + ' · ' + text, ...c.history] }
    update(
      { credentials: [next, ...p.credentials.filter((v) => v.id !== c.id)] },
      text + ' · ' + c.label,
    )
  }
  return (
    <>
      <h3 className="dvVaultTitle">
        <LockKeyhole /> Credentials vault
      </h3>
      <p>
        Simulation only. Use the generated test value. Real secrets are never requested. Labels and
        access events are visible in project history.
      </p>
      {working(p) && (
        <form
          className="dvGrid"
          onSubmit={(e) => {
            e.preventDefault()
            const f = Object.fromEntries(new FormData(e.currentTarget))
            log({ ...f, id: crypto.randomUUID(), history: [], status: 'Sealed' }, 'Credential created')
            e.currentTarget.reset()
          }}
        >
          <label>
            Provider
            <select name="provider">
              {['Supabase', 'Cloudinary', 'Vercel', 'GitHub', 'Other'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Environment
            <select name="environment">
              <option>Development</option>
              <option>Staging</option>
              <option>Production</option>
            </select>
          </label>
          <label>
            Credential label
            <input
              name="label"
              required
              maxLength="55"
              pattern=".*\S.*"
              placeholder="e.g. Staging database"
            />
          </label>
          <label>
            Generated demo value
            <input readOnly type="password" value="demo-only" autoComplete="off" />
          </label>
          <button className="dvPrimary">
            <LockKeyhole />
            Save once
          </button>
        </form>
      )}
      {p.credentials.length === 0 && <p>No credentials added.</p>}
      {p.credentials.map((c) => (
        <div className="dvBox dvSecret" key={c.id}>
          <div className="dvLine">
            <b>{c.label}</b>
            <span className="dvTag">{c.status}</span>
          </div>
          <p>
            {c.provider} · {c.environment}
          </p>
          <code aria-live="polite">
            {revealed === c.id ? 'demo-only-v' + (c.version || 1) : '•••••••••'}
          </code>
          {working(p) &&
            (revealed === c.id ? (
              <button className="dvBtn" onClick={() => reveal('')}>
                Hide demo value
              </button>
            ) : request === c.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  log({ ...c, status: 'Sealed' }, 'Demo access granted for 15 seconds')
                  reveal(c.id)
                  set('')
                }}
              >
                <label>
                  Simulated MFA · enter 123456
                  <input
                    required
                    pattern="123456"
                    title="Use demo code 123456"
                    inputMode="numeric"
                    maxLength="6"
                  />
                </label>
                <div className="dvLine">
                  <button className="dvPrimary">Confirm MFA</button>
                  <button
                    type="button"
                    className="dvBtn"
                    onClick={() => {
                      log({ ...c, status: 'Sealed' }, 'Access cancelled')
                      set('')
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                className="dvBtn"
                onClick={() => {
                  log({ ...c, status: 'MFA pending' }, 'Access requested')
                  set(c.id)
                }}
              >
                Request access
              </button>
            ))}
          <details>
            <summary>Access history</summary>
            {c.history.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </details>
        </div>
      ))}
    </>
  )
}
function Milestones({ p, update }) {
  const edit = working(p)
  const [pendingOnly, filterSteps] = useState(false)
  const blockers = useRef(null)
  function finish(i, evidence) {
    const s = p.steps[i]
    update(
      { steps: p.steps.map((step, j) => (i === j ? { ...step, done: !s.done, evidence } : step)) },
      (s.done ? 'Reopened · ' : 'Completed · ') + s.title,
    )
  }
  return (
    <>
      <div className="dvLine">
        <h3>Development checklist</h3>
        <div className="dvLine">
          <button className="dvBtn" aria-pressed={pendingOnly} onClick={() => filterSteps(!pendingOnly)}>
            {pendingOnly ? 'Show all' : 'Pending only'}
          </button>
          <button
            className="dvBtn"
            onClick={() => {
              blockers.current.scrollIntoView({ block: 'center' })
              blockers.current.focus({ preventScroll: true })
            }}
          >
            Blockers · {p.blockers.filter((b) => !b.closed).length}
          </button>
        </div>
      </div>
      <Progress p={p} />
      {pendingOnly && p.steps.every((s) => s.done) && <p>All milestones completed.</p>}
      {p.steps.map(
        (s, i) =>
          (!pendingOnly || !s.done) && (
            <div key={s.title} className="dvRule dvStep" data-complete={s.done}>
              <div className="dvLine">
                <b>
                  <motion.i key={String(s.done)} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    {s.done ? <Check /> : i + 1}
                  </motion.i>
                  {s.title}
                </b>
                <span className={'dvTag ' + (s.done ? 'Completed' : s.due < day() ? 'late' : '')}>
                  {s.done ? 'Completed' : s.due < day() ? 'Overdue' : 'Pending'}
                </span>
              </div>
              <p>
                {s.owner} · Due {dateText(s.due)}
              </p>
              {s.done && <small>{s.evidence}</small>}
              {edit &&
                (s.done ? (
                  s.owner === 'You' && (
                    <button className="dvBtn" onClick={() => finish(i, '')}>
                      Reopen
                    </button>
                  )
                ) : s.owner !== 'You' ? (
                  <button
                    className="dvBtn"
                    onClick={() => finish(i, 'Backend checks passed in preview')}
                  >
                    Simulate teammate completion
                  </button>
                ) : (
                  <form
                    className="dvInline"
                    onSubmit={(e) => {
                      e.preventDefault()
                      finish(i, e.currentTarget.elements.proof.value)
                    }}
                  >
                    <input
                      aria-label={'Completion evidence for ' + s.title}
                      name="proof"
                      placeholder="Completion evidence or file name"
                      required
                      pattern=".*\S.*"
                    />
                    <button className="dvBtn">Complete</button>
                  </form>
                ))}
            </div>
          ),
      )}
      <h3 ref={blockers} tabIndex={-1}>
        Blockers & admin feedback
      </h3>
      {edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const text = e.currentTarget.elements.issue.value
            update({ blockers: [{ text }, ...p.blockers] }, 'Blocker reported · ' + text)
            e.currentTarget.reset()
          }}
        >
          <label>
            Describe the blocker
            <textarea required name="issue" />
          </label>
          <button className="dvBtn">Report blocker</button>
        </form>
      )}
      {p.blockers.map((b, i) => (
        <div key={i} className="dvRule dvBlocker">
          <b>{b.text}</b>
          <p>{b.feedback || 'Awaiting admin feedback'}</p>
          {!b.closed && edit && (
            <button
              className="dvBtn"
              onClick={() => {
                const msg = b.feedback
                  ? 'Blocker resolved'
                  : 'Admin preview · Use the approved staging data and rerun checks.'
                update(
                  {
                    blockers: p.blockers.map((v, j) =>
                      j !== i ? v : b.feedback ? { ...v, closed: true } : { ...v, feedback: msg },
                    ),
                  },
                  msg,
                )
              }}
            >
              {b.feedback ? 'Resolve blocker' : 'Simulate admin feedback'}
            </button>
          )}
          {b.closed && <small>Resolved</small>}
        </div>
      ))}
    </>
  )
}
function Submission({ p, update, drafts }) {
  const cached = drafts.current.get(p.id) || {}
  function remember(e) {
    const form = e.currentTarget
    drafts.current.set(p.id, Object.fromEntries(new FormData(form)))
  }
  const previous = p.deliveries[0]
  const ready = progress(p) === 100 && !p.blockers.some((b) => !b.closed)
  return (
    <>
      <h3>Project delivery</h3>
      <Readiness p={p} />
      {p.status === 'Completed' && <p>Approved delivery · Track the project fee in Earnings.</p>}
      {p.status === 'Submitted' && (
        <div className="dvBox">
          <b>Pending review</b>
          <p>Simulate an admin decision</p>
          <button
            className="dvPrimary"
            onClick={() =>
              update(
                {
                  status: 'Completed',
                  payment: 'Approved',
                  transactions: [{ date: day(), status: 'Approved' }],
                },
                'Delivery approved',
              )
            }
          >
            Simulate approval
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const feedback = e.currentTarget.elements.feedback.value
              update({ status: 'Revision requested', feedback }, 'Revision requested · ' + feedback)
            }}
          >
            <label>
              Revision instructions
              <textarea required name="feedback" />
            </label>
            <button className="dvBtn">Simulate revision request</button>
          </form>
        </div>
      )}
      {working(p) &&
        (ready ? (
          <form
            className="dvDelivery"
            onChange={remember}
            onSubmit={(e) => {
              e.preventDefault()
              const f = Object.fromEntries(new FormData(e.currentTarget))
              drafts.current.delete(p.id)
              update(
                {
                  status: 'Submitted',
                  feedback: '',
                  deliveries: [{ ...f, date: day() }, ...p.deliveries],
                },
                previous ? 'Resubmitted for review' : 'Submitted for review',
              )
            }}
          >
            {['Requirements verified', 'Testing complete', 'Handover documented'].map((s) => (
              <label className="dvCheck" key={s}>
                <input type="checkbox" required />
                {s}
              </label>
            ))}
            <label>
              Live project URL
              <input
                type="url"
                pattern="https?://.+"
                required
                name="live"
                defaultValue={cached.live ?? previous?.live}
              />
            </label>
            <label>
              Demo URL
              <input
                type="url"
                pattern="https?://.+"
                required
                name="demo"
                defaultValue={cached.demo ?? previous?.demo}
              />
            </label>
            <label>
              Completion notes
              <textarea name="notes" defaultValue={cached.notes} required />
            </label>
            <label>
              Supporting evidence
              <input
                list="dvEvidence"
                defaultValue={cached.proof}
                placeholder="QA report, link or attached asset"
                required
                name="proof"
              />
            </label>
            <datalist id="dvEvidence">
              {p.assets.map((a) => (
                <option key={a.id} value={a.name} />
              ))}
            </datalist>
            <small>
              Text fields stay in this workspace until reload. Reconfirm the checklist before submitting.
            </small>
            <button className="dvPrimary">
              {previous ? 'Resubmit for approval' : 'Submit for approval'}
            </button>
          </form>
        ) : (
          <Link className="dvBtn" to={path(p, 'Milestones')}>
            Finish milestones and resolve blockers first <ChevronRight />
          </Link>
        ))}
      {p.deliveries.map((d, i) => (
        <div key={i} className="dvRule">
          <b>
            Delivery {p.deliveries.length - i} · {dateText(d.date)}
          </b>
          <p>{d.notes}</p>
          <p>{d.proof}</p>
          <a href={d.live} target="_blank" rel="noreferrer">
            Live project
          </a>{' '}
          ·{' '}
          <a href={d.demo} target="_blank" rel="noreferrer">
            Demo
          </a>
        </div>
      ))}
    </>
  )
}

function Fee({ p, update }) {
  const next = { Approved: 'Eligible', Eligible: 'Received', Received: 'Reversed' }[p.payment]
  return (
    <>
      <h3>Personal fee · {money(p.fee)}</h3>
      <p>
        {p.status === 'Cancelled'
          ? 'Cancelled · no payment due'
          : p.payment === 'Eligible'
            ? 'Eligible · Pending payment'
            : p.payment}
      </p>
      {next && (
        <button
          className="dvBtn"
          onClick={() =>
            update(
              {
                payment: next,
                partial: 0,
                transactions: [
                  {
                    status: next,
                    date: day(),
                    amount: next === 'Received' ? p.fee - (p.partial || 0) : p.fee,
                  },
                  ...p.transactions,
                ],
              },
              'Payment · ' + next,
            )
          }
        >
          Simulate {next === 'Eligible' ? 'eligibility' : next === 'Received' ? 'payment' : 'reversal'}
        </button>
      )}
      {p.transactions.map((t, i) => (
        <div className="dvRule" key={i}>
          {dateText(t.date)} · {t.status} · {money(t.amount ?? p.fee)} {t.reference}
        </div>
      ))}
    </>
  )
}
export default function Workspace({ p, tab, commit, accept, files, drafts }) {
  const strip = useRef(null),
    navigate = useNavigate()
  useEffect(() => {
    const node = strip.current.querySelector('[aria-current]')
    if (node)
      strip.current.scrollLeft = node.offsetLeft - (strip.current.clientWidth - node.offsetWidth) / 2
  }, [tab])
  const update = (patch, text) => commit(p, patch, text)
  return (
    <div className="dvBox dvWorkspace">
      <div className="dvLine dvProjectHead">
        <Emblem p={p} />
        <div>
          <h1>{p.name}</h1>
          <small>
            {p.id} · {p.priority} priority
          </small>
        </div>
        <Badge p={p} />
      </div>
      <div className="dvTabFrame">
        <div className="dvTabs" ref={strip} role="navigation" aria-label="Project sections">
          {tabs.map((t) => (
            <Link key={t} to={path(p, t)} aria-current={tab === t ? 'page' : undefined}>
              {tab === t && <motion.i layoutId="devTab" />}
              {t}
            </Link>
          ))}
        </div>
        <label className="dvTabJump">
          <ChevronRight />
          <select
            aria-label="Jump to project section"
            value={tab}
            onChange={(e) => navigate(path(p, e.target.value))}
          >
            {tabs.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <section key={tab} className="dvPanel">
        {p.status === 'New assignment' && (
          <button className="dvPrimary" onClick={() => accept(p)}>
            Accept project
          </button>
        )}
        {p.feedback && <p className="dvRed">Admin feedback · {p.feedback}</p>}
        {tab === 'Overview' && (
          <>
            <p>
              {p.scope} · {p.city} · {p.branches} branches
            </p>
            <Readiness p={p} />
            <Progress p={p} />
            {p.steps.map((s) => (
              <div className="dvLine dvRule" key={s.title}>
                <span>
                  {s.done ? <Check /> : <i />} {s.title}
                </span>
                <small>{s.done ? 'Completed' : 'Pending'}</small>
              </div>
            ))}
            <Link className="dvBtn" to={path(p, 'Milestones')}>
              Manage milestones <ChevronRight />
            </Link>
          </>
        )}
        {tab === 'Client' && (
          <>
            <h3>{p.name.replace(' CRM', '')}</h3>
            <p>
              {p.city} · {p.branches} branches
            </p>
            <p>
              Contact through the ApplePai project coordinator. Client contact and billing details are
              private.
            </p>
          </>
        )}
        {tab === 'Requirements' && (
          <>
            <h3>{p.scope}</h3>
            <p>
              Deliver a responsive CRM for {p.branches} branches. Keep staff access scoped to their
              branch and verify bookings on mobile and desktop.
            </p>
            {p.steps.map((s) => (
              <div className="dvRule" key={s.title}>
                {s.title} · {s.owner}
              </div>
            ))}
          </>
        )}
        {tab === 'Milestones' && <Milestones {...{ p, update }} />}
        {tab === 'Assets' && <Assets {...{ p, update, files }} />}
        {tab === 'Credentials' && <Vault {...{ p, update }} />}
        {tab === 'Activity' &&
          p.events.map((e, i) => (
            <div className="dvRule dvTimeline" key={i}>
              {e.text}
              <p>{dateText(e.date)}</p>
            </div>
          ))}
        {tab === 'Submission' && <Submission {...{ p, update, drafts }} />}
        {tab === 'Earnings' && <Fee {...{ p, update }} />}
      </section>
    </div>
  )
}
