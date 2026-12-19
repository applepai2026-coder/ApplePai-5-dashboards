import { Link,useNavigate } from 'react-router-dom'
import { Button } from '../components/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import {Maximize2,Monitor,Smartphone} from 'lucide-react'
import { Segmented } from '../components/Controls'

const roles = ['Admin', 'Manager', 'Staff', 'Client']

function DashboardPreview({ role, mobile, zoom = false, expanded = false, step }) {
  const box = useRef(null)
  const [ready, loaded] = useState(false)
  const width = mobile ? 390 : 1366,
    height = mobile ? 844 : 868
  const start = useRef(null)
  useLayoutEffect(() => {
    const node = box.current
    const resize = () => {
      const scale = Math.min(1, node.clientWidth / width)
      node.style.setProperty('--preview-scale', scale)
      node.style.height = height * scale + 'px'
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    return () => observer.disconnect()
  }, [width, height])
  return (
    <div
      className="snapshotViewport"
      data-mobile={mobile}
      data-zoom={zoom}
      onTouchStart={(e) => {
        start.current = e.touches.length === 1 ? e.touches[0] : null
      }}
      onTouchEnd={(e) => {
        if (!start.current || zoom) return
        const dx = e.changedTouches[0].clientX - start.current.clientX,
          dy = e.changedTouches[0].clientY - start.current.clientY
        if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.8) step(dx > 0 ? -1 : 1)
        start.current = null
      }}
    >
      <div ref={box} className={'snapshot ' + (ready ? '' : 'adlSkeleton')} style={{ maxWidth: width }}>
        <iframe
          src={'/crm-preview/app/' + (role==='Client'?'':role.toLowerCase()) + '?gallery=1'}
          title={role + ' dashboard preview'}
          sandbox="allow-scripts allow-same-origin" inert
          loading={expanded ? 'eager' : 'lazy'}
          onLoad={() => loaded(true)}
          tabIndex={expanded ? 0 : -1}
          style={{ width, height, opacity: ready ? 1 : 0 }}
        />
      </div>
    </div>
  )
}
export default function Gallery({ embedded = false }) {
  const Heading = embedded ? 'h2' : 'h1'
  const [role, choose] = useState(() => roles.find(r=>r===sessionStorage.getItem('adl-role')) || 'Admin')
  const [mobile, device] = useState(() => (sessionStorage.getItem('adl-device') ?? (matchMedia('(max-width: 760px)').matches?'Mobile':'Desktop'))==='Mobile')
  const navigate=useNavigate()
  const destination='/crm-preview/'+role.toLowerCase()+(mobile?'?view=mobile':'')
  useLayoutEffect(()=>{
    sessionStorage.setItem('adl-role',role)
    sessionStorage.setItem('adl-device', mobile?'Mobile':'Desktop')
  },[role,mobile])
  function step(n) {
    choose(roles[(roles.indexOf(role) + n + 4) % 4])
  }
  const launch = (
    <Button asChild>
      <Link to={destination}>
        Try {role} demo <Maximize2 size={16} aria-hidden="true" />
      </Link>
    </Button>
  )
  function controls() {
    return (
      <div className="tools">
        <Segmented label="Role" values={roles} value={role} change={choose} />
        <Segmented
          label="Preview size"
          values={['Desktop', 'Mobile']}
          icons={[Monitor, Smartphone]}
          value={mobile ? 'Mobile' : 'Desktop'}
          change={(s) => {
            device(s === 'Mobile')

          }}
        />
      </div>
    )
  }
  return (
    <section id="gallery" className="wrap inner">
      <div className="eyebrow">UI gallery</div>
      <Heading>
        Inside <em>ApplePai.</em>
      </Heading>
      <p>Choose a role and screen size. Select the screen to try the live demo with fictional data.</p>
      {controls()}
      <div className="buttons">{launch}</div>
      <div className="snapshotCard">
        <DashboardPreview key={role+mobile} {...{role,mobile,step}}/>
        <button type="button" className="caption" onClick={()=>navigate(destination)}>
          Try {role} demo <Maximize2 size={18}/>
        </button>
      </div>
    </section>
  )
}
