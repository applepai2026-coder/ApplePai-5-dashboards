import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Download, X } from 'lucide-react'
import { app, names, appUrl, promptEvent, install } from '../pwa'
import './install.css'

const openEvent = 'applepai-install'
const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches

export function InstallButton() {
  const [hidden, setHidden] = useState(standalone)
  useEffect(() => {
    const done = () => setHidden(true)
    window.addEventListener('appinstalled', done)
    return () => window.removeEventListener('appinstalled', done)
  }, [])
  return hidden ? null : (
    <button
      type="button"
      className="apInstall"
      onClick={() => window.dispatchEvent(new Event(openEvent))}
    >
      <Download size={17} /> Install {names[app]}
    </button>
  )
}

export function InstallDialog() {
  const ref = useRef(null)
  const [ready, setReady] = useState(!!promptEvent)
  const [status, setStatus] = useState('')
  useEffect(() => {
    const open = () => {
      setReady(!!promptEvent)
      setStatus(standalone() ? 'This app is already running in standalone mode.' : '')
      ref.current.showModal()
    }
    const available = () => setReady(true)
    const done = () => {
      setReady(false)
      setStatus('Installation complete.')
    }
    window.addEventListener(openEvent, open)
    window.addEventListener('applepai-ready', available)
    window.addEventListener('appinstalled', done)
    const url = new URL(location.href)
    if (url.searchParams.get('install') === '1') {
      url.searchParams.delete('install')
      history.replaceState(history.state, '', url)
      open()
    }
    return () => {
      window.removeEventListener(openEvent, open)
      window.removeEventListener('applepai-ready', available)
      window.removeEventListener('appinstalled', done)
    }
  }, [])
  async function request() {
    setReady(false)
    try {
      const result = await install()
      setStatus(
        (current) =>
          current ||
          (result === 'accepted'
            ? 'Request accepted. Check your device for the app.'
            : 'Installation cancelled.'),
      )
    } catch {
      setStatus('The install prompt could not open. Try the browser menu.')
    }
  }
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return createPortal(
    <dialog className="apDialog" ref={ref} aria-labelledby="installTitle">
      <button aria-label="Close installation" onClick={() => ref.current.close()}>
        <X size={19} />
      </button>
      <img width="92" height="92" src={'/apps/' + app + '/192.png'} alt="" />
      <h2 id="installTitle">Install {app === 'public' ? 'ApplePai' : 'ApplePai ' + names[app]}</h2>
      <p>{location.hostname}</p>
      {ready && (
        <button className="apInstall" onClick={request}>
          <Download size={18} /> Install app
        </button>
      )}
      <p role="status">{status}</p>
      {!ready && !status && (
        <p>
          {!window.isSecureContext
            ? 'Open this site over HTTPS to install it.'
            : ios
              ? 'In Safari, tap Share, then Add to Home Screen. Enable Open as Web App if offered, then tap Add.'
              : 'Open your browser menu and choose Install app or Add to Home screen. If unavailable, check whether the app is already installed or open this page in Chrome or Edge.'}
        </p>
      )}
      <button className="apDone" onClick={() => ref.current.close()}>
        Done
      </button>
    </dialog>,
    document.body,
  )
}

export function InstallPage() {
  return (
    <main className="apApps">
      <h1>Install ApplePai</h1>
      <p>Choose an app to open its installation options.</p>
      {Object.entries(names).map(([key, name]) => (
        <a key={key} href={appUrl((key === 'public' ? '/' : '/' + key) + '?install=1')}>
          <img width="66" height="66" src={'/apps/' + key + '/192.png'} alt="" />
          <span>
            {key === 'public' ? 'Public website' : name}
            <small>{appUrl(key === 'public' ? '/' : '/' + key).split('://')[1]}</small>
          </span>
          <ArrowUpRight size={19} />
        </a>
      ))}
    </main>
  )
}
