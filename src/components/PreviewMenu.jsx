import { InstallButton } from './Install'
import { appUrl } from '../pwa'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  PanelsTopLeft,
  Users,
  MapPin,
  CodeXml,
  ShieldCheck,
  ArrowUpRight,
  X,
  LayoutGrid,
} from 'lucide-react'
const previews = [
  ['Public website', '/', PanelsTopLeft],
  ['Distributor', '/distributor', Users],
  ['Marketing partner', '/partner', MapPin],
  ['Developer', '/developer', CodeXml],
  ['Admin', '/admin', ShieldCheck],
]
export default function PreviewMenu() {
  const ref = useRef(null)
  const close = () => ref.current?.close()
  return (
    <>
      <InstallButton />
      <button type="button" className="adlChoose" onClick={() => ref.current.showModal()}>
        <LayoutGrid />
        Switch preview
      </button>
      {createPortal(
        <dialog className="adlChooser" aria-label="Dashboard previews" ref={ref}>
          <div>
            <b>Dashboard previews</b>
            <button aria-label="Close previews" onClick={close}>
              <X />
            </button>
          </div>
          {previews.map(([name, path, Icon]) => (
            <Link key={path} to={appUrl(path)} onClick={close}>
              <Icon />
              {name}
              <ArrowUpRight />
            </Link>
          ))}
          <Link to={appUrl('/login')} onClick={close}>
            Sign-in preview
            <ArrowUpRight />
          </Link>
        </dialog>,
        document.body,
      )}
    </>
  )
}
