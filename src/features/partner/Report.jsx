import { useEffect, useState, useRef } from 'react'
import { motion } from 'motion/react'
import { Segmented, Switch } from '../../components/Controls'
import { day } from '../distributor/data'

export function Evidence({ file, change }) {
  const [preview, setPreview] = useState(''),
    [progress, setProgress] = useState(0),
    [error, fail] = useState('')
  useEffect(() => {
    setProgress(0)
    fail('')
    setPreview('')
    if (!file) return
    const reader = new FileReader()
    reader.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100))
    }
    reader.onload = () => {
      setProgress(100)
      setPreview(reader.result)
    }
    reader.onerror = () => fail('Unable to read this file. Choose another.')
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      fail('Select a photo or PDF.')
      return
    }
    reader.readAsDataURL(file)
    return () => reader.abort()
  }, [file])
  return (
    <div className="evidence">
      <label>
        Photo or PDF
        <input type="file" accept="image/*,.pdf" onChange={(e) => change(e.target.files[0])} />
      </label>
      {file && (
        <>
          <small>
            {file.name} · {Math.ceil(file.size / 1024)} KB
          </small>
          <progress aria-label="Reading file" value={progress} max="100" />
          {preview &&
            (file.type.startsWith('image/') ? (
              <img src={preview} alt="Selected evidence" />
            ) : (
              <object aria-label="PDF preview" type="application/pdf" data={preview}>
                <small>PDF preview unavailable in this browser.</small>
              </object>
            ))}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.parentElement.querySelector('input').value = ''
              change(null)
            }}
          >
            Remove file
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <small>Up to 3 MB. Reattach unsaved files after a reload.</small>
    </div>
  )
}

export function Report({ lead, task, now, submit, files }) {
  const key = 'partner-visit:' + task.partner + ':' + task.id
  const [draft, set] = useState(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key))
      if (data) return data
    } catch {}
    return {
      actual: now(),
      interest: 'Undecided',
      outcome: 'Met owner',
      branches: lead.branches,
      consent: 'Not obtained',
      notes: '',
      objections: '',
      follow: '',
      followTime: '10:00',
      reason: '',
    }
  })
  const [step, move] = useState(0),
    [error, fail] = useState(''),
    [stored, persist] = useState(true)
  const [file, choose] = useState(files.current.get(key))
  const heading = useRef(null)
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(draft))
    } catch {
      persist(false)
    }
  }, [draft, key])
  useEffect(() => {
    heading.current.focus({ preventScroll: true })
    heading.current.closest('dialog').scrollTop = 0
  }, [step])
  function update(patch) {
    set((prev) => ({ ...prev, ...patch }))
    fail('')
  }
  const field = (name) => ({ value: draft[name], onChange: (e) => update({ [name]: e.target.value }) })
  const labels = ['Visit details', 'Follow-up', 'Review']
  const declined = draft.consent === 'Declined'
  const reached = ['Met owner', 'Met staff'].includes(draft.outcome)
  const reason = reached && draft.interest === 'Not interested'
  async function next(e) {
    e.preventDefault()
    if (step === 0 && !draft.notes.trim()) return fail('Add a visit note before continuing.')
    if (reason && step === 0 && !draft.reason.trim()) return fail('Enter the reason for declining.')
    if (draft.follow && step >= 1 && draft.follow + 'T' + draft.followTime <= now()) {
      move(1)
      return fail('Choose a future follow-up time.')
    }
    if (step < 2) {
      move(step + 1)
      return
    }
    const data = { ...draft, attachment: file }
    if (!reached) {
      data.interest = 'Undecided'
      data.consent = 'Not obtained'
      data.objections = ''
    }
    if (!file) delete data.attachment
    if (!data.follow) delete data.followTime
    if (!reason) delete data.reason
    if(await submit(e, data)===false)return
    files.current.delete(key)
    try {
      sessionStorage.removeItem(key)
    } catch {}
  }
  return (
    <form onSubmit={next} onInvalidCapture={(e) => fail(e.target.validationMessage)}>
      <b>{lead.name}</b>
      <div className="reportTrack">
        <motion.div animate={{ width: (step + 1) * 100 / labels.length + '%' }} />
      </div>
      <h3 tabIndex={-1} ref={heading}>
        {step + 1} of {labels.length} · {labels[step]}
      </h3>
      <motion.div key={step} className="formStep" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        {step === 0 && (
          <>
            <label>
              Actual visit time
              <input required type="datetime-local" max={now()} {...field('actual')} />
            </label>
            <label>
              Contact outcome
              <select value={draft.outcome} onChange={e => {
                const outcome = e.target.value
                update(['No contact', 'Salon closed'].includes(outcome)
                  ? { outcome, branches: lead.branches, consent: 'Not obtained', interest: 'Undecided', objections: '', reason: '' }
                  : { outcome })
              }}>
                {['Met owner', 'Met staff', 'No contact', 'Salon closed'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {reached && (
              <>
                <label>
                  Verified branch count
                  <input type="number" required min="1" {...field('branches')} />
                </label>
                <b>Interest level</b>
                <Segmented
                  label="Interest level"
                  values={['Interested', 'Negotiation', 'Undecided', 'Not interested']}
                  value={draft.interest}
                  change={(interest) => update({ interest })}
                />
                {reason && (
                  <label>
                    Reason for no interest
                    <input required {...field('reason')} />
                  </label>
                )}
              </>
            )}
            <details open={!!file || !!draft.objections}>
              <summary>{reached ? 'Objections & evidence' : 'Evidence'} (optional)</summary>
              {reached && <label>
                Customer objections
                <input
                  list="objectionChoices"
                  placeholder="Choose or type an objection"
                  {...field('objections')}
                />
              </label>}
              <datalist id="objectionChoices">
                {['Pricing', 'Timing', 'Existing CRM', 'Team training', 'None'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
              <Evidence
                file={file}
                change={(f) => {
                  choose(f)
                  if (f) files.current.set(key, f)
                  else files.current.delete(key)
                }}
              />
            </details>
            <label>
              Visit notes
              <textarea rows={Math.min(12, Math.max(3, Math.ceil(draft.notes.length / 32)))}
                required {...field('notes')} />
            </label>
          </>
        )}
        {step === 1 && (
          <>
            {reached && <Switch
              label="Contact consent granted"
              checked={draft.consent === 'Granted'}
              onChange={(v) => update({ consent: v ? 'Granted' : 'Not obtained' })}
            />}
            {reached && draft.consent !== 'Granted' && (
              <Switch
                label="Contact explicitly declined"
                checked={declined}
                onChange={(v) => update({ consent: v ? 'Declined' : 'Not obtained', follow: '' })}
              />
            )}
            {declined ? (
              <p>Follow-up disabled because the contact declined.</p>
            ) : (
              <>
                <label>
                  Next follow-up date (optional)
                  <input type="date" min={day()} {...field('follow')} />
                </label>
                {draft.follow && (
                  <label>
                    Follow-up time
                    <input type="time" required {...field('followTime')} />
                  </label>
                )}
              </>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <p>
              {draft.actual.replace('T', ' ')} IST · {draft.outcome} · {draft.branches}{' '}
              {Number(draft.branches) === 1 ? 'branch' : 'branches'}
            </p>
            <p>
              {reached ? draft.interest : 'No contact'} {reason && draft.reason} · Consent: {reached ? draft.consent : 'Not obtained'}
            </p>
            <p>
              {reached && draft.objections && 'Objections: ' + draft.objections + '\n'}
              {draft.notes}
            </p>
            {file && <p>{file.name}</p>}
            <p>
              {draft.follow
                ? 'Next follow-up ' + draft.follow + ' ' + draft.followTime
                : 'No follow-up scheduled'}
            </p>
            <b>Saving this report will complete the assignment.</b>
          </>
        )}
      </motion.div>
      {error && <p role="alert">{error}</p>}
      <small>
        {stored ? 'Draft saved in this tab' : 'Draft storage unavailable. Keep this form open.'}
      </small>
      <footer className="pLine">
        {step > 0 && (
          <button
            type="button"
            onClick={() => {
              fail('')
              move(step - 1)
            }}
          >
            Back
          </button>
        )}
        <button className="pMain">
          {step === 2 ? 'Save visit & complete task' : step === 1 ? 'Review visit' : 'Continue'}
        </button>
      </footer>
    </form>
  )
}
