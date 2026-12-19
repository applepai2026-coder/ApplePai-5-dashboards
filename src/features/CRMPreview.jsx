import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { Monitor, Smartphone, RotateCcw, X } from 'lucide-react'
import './crm-preview.css'

const roles = ['admin', 'manager', 'staff', 'client']

export default function CRMPreview() {
  const { role } = useParams()
  const [params, setParams] = useSearchParams()
  const mobile = params.get('view') === 'mobile'
  const dialog = useRef(null)
  const frame = useRef(null)
  const [loaded, setLoaded] = useState('')
  const [attempt, retry] = useState(0)
  const frameKey = role + '-' + attempt
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function restore() {
    if (busy) return
    setBusy(true)
    try {
      const { reset } = await import('../../crm-preview/src/demo/database.js')
      await reset()
      dialog.current?.close()
      setMessage('Demo restored across all four dashboards.')
    } catch {
      setMessage('Could not reset the demo. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    const onMessage = (event) => {
      if (
        event.origin === location.origin &&
        event.source === frame.current?.contentWindow &&
        event.data === 'applepai:close-preview'
      )
        location.assign('/#gallery')
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])
  useEffect(() => {
    const title = document.title
    document.title = (role || 'admin').replace(/^./, c => c.toUpperCase()) + ' · Salon CRM Preview | ApplePai'
    return () => {
      document.title = title
    }
  }, [role])
  useEffect(() => {
    if (!roles.includes(role)) return
    try {
      sessionStorage.setItem('adl-role', role[0].toUpperCase() + role.slice(1))
      sessionStorage.setItem('adl-device', mobile ? 'Mobile' : 'Desktop')
    } catch {
      // The gallery can fall back to its defaults when storage is blocked.
    }
  }, [role, mobile])
  if (!roles.includes(role)) return <Navigate replace to="/crm-preview/admin" />

  return (
    <main className="crmPreview" data-mobile={mobile} data-preview-role={role}>
      <div className="crmToolbar">
        <strong className="crmIdentity">CRM Preview</strong>
        <nav aria-label="Salon dashboard">
          {roles.map((name) => (
            <Link
              key={name}
              replace
              to={'/crm-preview/' + name + (mobile ? '?view=mobile' : '')}
              aria-current={role === name ? 'page' : undefined}
            >
              {name[0].toUpperCase() + name.slice(1)}
            </Link>
          ))}
        </nav>
        <div className="crmActions">
          <button
            className="crmSize"
            type="button"
            aria-label={mobile ? "Use full width" : "Use mobile width"}
            title={mobile ? 'Use full width' : 'Use mobile width'}
            onClick={() => setParams(mobile ? {} : { view: 'mobile' }, { replace: true })}
          >
            {mobile ? <Monitor size={17} /> : <Smartphone size={17} />}
            {mobile ? 'Full width' : 'Mobile'}
          </button>
          <button
            type="button"
            className="crmRestore"
            aria-label="Reset Demo"
            title="Reset Demo"
            onClick={() => {
              setMessage('')
              dialog.current.showModal()
            }}
          >
            <RotateCcw size={16} />
            <span>Reset Demo</span>
          </button>
          <a href="/#gallery" className="crmExit" aria-label="Close Preview">
            <X size={16} />
            <span>Close<span className="crmExitSuffix"> Preview</span></span>
          </a>
        </div>
        <div role="status" className="crmNotice">
          {message || <span>Cloud demo · Resets monthly. Use fictional data and sample photos only.</span>}
        </div>
      </div>
      <dialog
        className="crmReset"
        ref={dialog}
        aria-labelledby="resetHeading" aria-describedby="resetExplanation"
        onCancel={(e) => {
          if (busy) e.preventDefault()
        }}
      >
        <h2 id="resetHeading">Reset all four dashboards?</h2>
        <p id="resetExplanation">
          This will replace your demo changes in every open tab with fresh sample data. You cannot undo
          this.
        </p>
        {message && <p role="alert">{message}</p>}
        <div>
          <button type="button" disabled={busy} onClick={() => dialog.current.close()}>
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={restore}>
            {busy ? 'Restoring…' : 'Reset Demo'}
          </button>
        </div>
      </dialog>
      <div className="crmStage">
        {loaded !== frameKey && (
          <div className="crmPending" role="status">
            {loaded === 'error:' + frameKey ? (
              <>Preview unavailable. <button type="button" onClick={() => retry(n => n + 1)}>Retry</button></>
            ) : 'Opening ' + role + ' demo…'}
          </div>
        )}
        <iframe
          ref={frame}
          key={frameKey}
          onLoad={event => {
            const doc = event.currentTarget.contentDocument
            if (doc?.URL === 'about:blank') return
            setLoaded(doc?.getElementById('salon-preview') ? frameKey : 'error:' + frameKey)
          }}
          onError={() => setLoaded('error:' + frameKey)}
          style={{ visibility: loaded === frameKey ? "visible" : "hidden" }}
          title={role + ' salon CRM'}
          src={'/crm-preview/app/' + (role === 'client' ? '' : role)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads"
        />
      </div>
    </main>
  )
}
