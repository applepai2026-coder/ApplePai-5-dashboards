import {VaultPanel} from '../ProjectUI'
import { useState, useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { Emblem, Readiness } from './DashboardUI'
import { Link } from 'react-router-dom'
import { Check, Download, FileText, Upload, ChevronRight } from 'lucide-react'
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
import {BuildActions} from '../ProjectBrief'
export function ProjectCard({ remote, p, accept, shortcut, adminPhone }) {
  return (
    <article className="dvBox statusProject">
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
      <div className="orderPhase">{p.workLock||p.status} · Due {dateText(p.due)}</div>
      <details><summary>Project details</summary><p>{p.scope}</p>{p.instructions&&<p>{p.instructions}</p>}<p>{p.city} · {p.branches} branches</p></details>
      <div className="dvLine dvContacts">
        <Link className="dvLink" to={path(p,'Requirements')}>Requirements</Link>
        <a className="dvBtn" href={adminPhone?'tel:+91'+adminPhone:'mailto:applepai2026@gmail.com?subject='+encodeURIComponent(p.id)}>Contact Admin</a>
      </div>
      <Progress p={p} />
      <BuildActions p={p} remote={remote}/>
      <div className="dvLine dvRule">
        <b>{p.status === 'Cancelled' ? 'No fee' : money(p.fee)}</b>
        <small className="dvPriority" data-level={p.priority}>
          {p.priority} priority
        </small>
        {p.status === 'New assignment' ? (
          <button className="dvPrimary" disabled={!!p.workLock} onClick={() => accept(p)}>
            {p.workLock || 'Start project'}
          </button>
        ) : (
          p.workLock || (p.status==='Completed' && p.feeLock) ? <small>{p.workLock || p.feeLock}</small> : working(p) ? <>

            <Link className="dvBtn" to={path(p,shortcut||'Milestones')}>{shortcut|| (p.status==='Revision requested'?'Review feedback':'Milestones')}</Link>
            <Link className="dvPrimary" to={path(p,'Submission')}>Submit project</Link>
          </> : <Link className="dvBtn" to={path(p, shortcut|| (p.status==='Submitted'?'Submission':'Overview'))}>
            {shortcut || (p.status==='Submitted'?'View submission':'Open workspace')} <ChevronRight />
          </Link>
        )}
      </div>
    </article>
  )
}
function Assets({ p, update, files, remote }) {
  const [percent, set] = useState(null),
    [error, warn] = useState('')
  const reader = useRef(null)
  useEffect(() => () => reader.current?.abort(), [])
  const [dragging, drag] = useState(false)
  function upload(file) {
    if (!file || reader.current?.readyState === 1 || (percent!==null&&percent<100)) return
    set(null)
    warn('')
    if (
      !['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'].includes(file.type) ||
      file.size > (remote?3000000:10 * 1024 * 1024) ||
      !file.size
    )
      return warn('Choose a non-empty PNG, JPG, WebP, PDF or text file up to 3 MB.')
    const r = new FileReader()
    reader.current = r
    set(0)
    r.onprogress = (ev) => set(Math.round(((remote?30:95) * ev.loaded) / file.size))
    r.onerror = () => {
      warn('Could not read the file. Try again.')
      set(null)
    }
    r.onload = async () => {
      const asset = { id: crypto.randomUUID(), name: file.name, type: file.type }
      if(remote){try{asset.mediaId=await remote.upload(file,'projects')}catch(e){warn(e.message);set(null);return}}
      set(95)
      files.current.set(asset.id, URL.createObjectURL(file))
      if(await update({ assets: [asset, ...p.assets] }, 'Asset added · ' + file.name)===false){
        URL.revokeObjectURL(files.current.get(asset.id))
        files.current.delete(asset.id)
        warn('Could not link the file to this project. Check the latest assets and retry.')
        set(null)
        return
      }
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
      {!p.workLock && working(p) && (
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
            <small>PNG, JPG, WebP, PDF or text · Up to {remote?3:10} MB</small>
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
            {remote?'Files are available to authorized project members.':'Preview files stay in memory until you leave the developer dashboard. Only filenames are saved in this tab.'}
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
                remote&&a.mediaId?<button onClick={()=>remote.download(a.mediaId)}>Download</button>:<p>Local preview expired. Attach again to preview.</p>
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
function Milestones({ p, update }) {
  const edit = !p.workLock && working(p)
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
                  <small>Waiting for {s.owner}</small>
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
          onSubmit={async (e) => {
            e.preventDefault()
            const form=e.currentTarget
            const text = form.elements.issue.value
            const ok=await update({ blockers: [{ text }, ...p.blockers] }, 'Blocker reported · ' + text)
            if(ok!==false&&form.elements.issue.value===text)form.reset()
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
          {!b.closed && b.feedback && edit && (
            <button
              className="dvBtn"
              onClick={() => update(
                { blockers: p.blockers.map((v, j) => j === i ? { ...v, closed: true } : v) },
                'Blocker resolved',
              )}
            >
              Resolve blocker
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
    const values=new FormData(form)
    values.delete('activation')
    drafts.current.set(p.id,Object.fromEntries(values))
  }
  const previous = p.deliveries[0]
  const ready = progress(p) === 100 && !p.blockers.some((b) => !b.closed)
  return (
    <>
      <h3>Project delivery</h3>
      <Readiness p={p} />
      {p.status === 'Completed' && (
        <Link className="dvBtn" to={path(p, 'Earnings')}>Approved · View payment details <ChevronRight /></Link>
      )}
      {p.status === 'Submitted' && (
        <div className="dvBox">
          <b>Pending review</b>
          <p>Owner projects require delivery approval and verified handover before payout.</p>
        </div>
      )}
      {!p.workLock && working(p) &&
        (ready ? (
          <form
            className="dvDelivery"
            onChange={remember}
            onSubmit={async (e) => {
              e.preventDefault()
              const f = Object.fromEntries(new FormData(e.currentTarget))
              const ok=await update(
                {
                  status: 'Submitted',
                  feedback: '',
                  deliveries: [{ ...f, date: day() }, ...p.deliveries],
                },
                previous ? 'Resubmitted for review' : 'Submitted for review',
              )
              if(ok!==false)drafts.current.delete(p.id)
            }}
          >
            {['Requirements verified', 'Testing complete', 'Handover documented'].map((s) => (
              <label className="dvCheck" key={s}>
                <input type="checkbox" required />
                {s}
              </label>
            ))}
            <h3>Project setup form</h3>
            <p>Use four distinct HTTPS dashboard addresses without query strings. Generate a single-use setup link on the Admin domain.</p>
            {['admin','manager','staff','client','expiry','activation'].map((key,i)=><label key={key}>
              {['Admin URL','Manager URL','Staff URL','Public site URL','Domain expiry','One-time Admin password setup URL'][i]}
              <input required name={key} type={i===4?'date':'url'} pattern={i===4?undefined:'https://.+'} autoComplete="off" defaultValue={cached[key]??previous?.[key]}/>
            </label>)}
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

function Fee({ p }) {
  return (
    <>
      <h3>Project fee · {p.status === 'Cancelled' ? 'Cancelled' : money(p.fee)}</h3>
      <p>
        {p.status === 'Cancelled'
          ? 'Cancelled · no payment due'
          : p.feeLock ? p.feeLock : p.payment === 'Eligible'
            ? money(p.partial || 0) + ' paid · ' + money(p.fee - (p.partial || 0)) + ' pending'
            : p.payment==='Received'?'Paid':p.payment}
      </p>
      {p.transactions.filter(t => t.status !== 'Eligible').map((t, i) => (
        <div className="dvRule" key={i}>
          {dateText(t.date)} · {t.status==='Received'?'Paid':t.status} · {money(t.amount ?? p.fee)} {t.reference}
        </div>
      ))}
    </>
  )
}
export default function Workspace({ remote, p, tab, detail, commit, accept, files, drafts }) {
  const needsWork = working(p) && (progress(p) < 100 || p.blockers.some(b => !b.closed))
  const reviewSteps = needsWork || p.status === 'New assignment'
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
      <div className="dvTabs" role="navigation" aria-label="Project sections">
          {tabs.filter(t=>t!=='Credentials'||p.status==='Submitted').map((t) => (
            <Link key={t} to={path(p, t)} aria-current={tab === t ? 'page' : undefined}>
              {tab === t && <motion.i layoutId="devTab" />}
              {t}
            </Link>
          ))}
      </div>
      <section key={detail} className="dvPanel">
        <BuildActions p={p} remote={remote}/>
        {p.status === 'New assignment' && (
          <button className="dvPrimary" disabled={!!p.workLock} onClick={() => accept(p)}>
            {p.workLock || 'Start project'}
          </button>
        )}
        {p.feedback && <p className="dvRed">Admin feedback · {p.feedback}</p>}
        {tab === 'Overview' && (
          <>
            <h3>{p.scope}</h3>{p.instructions&&<p>{p.instructions}</p>}{p.domain&&<p>Domain · {p.domain}</p>}
            <p>{p.city} · {p.branches} {Number(p.branches) === 1 ? 'branch' : 'branches'} · Contact through the ApplePai coordinator.</p>
            <Progress p={p} />
            {p.status !== 'Cancelled' && (
              <Link className="dvBtn" to={path(p, reviewSteps ? 'Milestones' : 'Submission')}>
                {p.status === 'New assignment' ? 'Review milestones' :
                  needsWork ? 'Continue work' : 'View delivery'}
                <ChevronRight />
              </Link>
            )}
            <details className="dvRule" open={detail === 'requirements' || detail === 'client'}>
              <summary>Client & requirements</summary>
              <b>{p.name.replace(' CRM', '')}</b>
              <p>Deliver a responsive CRM for {p.branches} {Number(p.branches) === 1 ? 'branch' : 'branches'}. Keep staff access scoped to their branch and verify bookings on mobile and desktop.</p>
              <Link to={path(p, 'Milestones')}>Checklist and responsibilities</Link>
            </details>
            <details className="dvRule" open={detail === 'earnings'}>
              <summary>Fee & payments</summary>
              <Fee p={p} />
            </details>
            <details className="dvRule" open={detail === 'activity'}>
              <summary>Project history</summary>
              {p.events.map((e, i) => (
                <div className="dvRule dvTimeline" key={i}>
                  {e.text}
                  <p>{dateText(e.date)}</p>
                </div>
              ))}
            </details>
          </>
        )}
        {tab === 'Milestones' && <Milestones {...{ p, update }} />}
        {tab === 'Assets' && <Assets remote={remote} {...{ p, update, files }} />}
        {tab === 'Credentials' && p.status==='Submitted' && (remote?.practice?<p>Test project · Credentials disabled</p>:<VaultPanel remote={remote} id={p.id}/>)}
        {tab === 'Submission' && <Submission {...{ p, update, drafts }} />}
      </section>
    </div>
  )
}
