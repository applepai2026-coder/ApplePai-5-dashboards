import { Link } from 'react-router-dom'
import { Button } from '../components/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  Maximize2,
  Monitor,
  Smartphone,
  X,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { motion, useReducedMotion, useDragControls } from 'motion/react'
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
          src={'/previews/' + role.toLowerCase() + '/index.html'}
          title={role + ' dashboard preview'}
          sandbox=""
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
  const dragControls=useDragControls()
  useLayoutEffect(()=>{
    sessionStorage.setItem('adl-role',role)
    sessionStorage.setItem('adl-device', mobile?'Mobile':'Desktop')
  },[role,mobile])
  const [open, set] = useState(false)
  const [zoom, magnify] = useState(false)
  const reduced = useReducedMotion()
  function step(n) {
    choose(roles[(roles.indexOf(role) + n + 4) % 4])
  }
  const launch = (
    <Button asChild>
      <Link to={'/crm-preview/' + role.toLowerCase() + (mobile ? '?view=mobile' : '')}>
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
            magnify(false)
          }}
        />
      </div>
    )
  }
  const start = useRef(null)
  const match = reduced ? undefined : 'expanded-screen'
  return (
    <section id="gallery" className="wrap inner">
      <div className="eyebrow">UI gallery</div>
      <Heading>
        Inside <em>ApplePai.</em>
      </Heading>
      <p>Choose a role and screen size. Enlarge the sample screen or try the working demo with fictional data.</p>
      {controls()}
      <div className="buttons">{launch}</div>
      <Dialog.Root
        open={open}
        onOpenChange={(v) => {
          set(v)
          magnify(false)
        }}
      >
        <motion.div
          layoutId={match}
          className="snapshotCard"
          onTouchStart={(e) => {
            start.current = e.touches[0]?.clientX
          }}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - start.current
            if (Math.abs(dx) > 65) step(dx > 0 ? -1 : 1)
          }}
        >
          <DashboardPreview key={role} {...{ role, mobile, step: () => {} }} />
          <Dialog.Trigger className="caption">
            {role} dashboard <Maximize2 size={18} />
          </Dialog.Trigger>
        </motion.div>
        <Dialog.Portal>
          <Dialog.Overlay className="shade" />
          <Dialog.Content
            asChild
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight'].includes(e.key)) step(e.key === 'ArrowLeft' ? -1 : 1)
            }}
          >
            <motion.div layoutId={match} className="panel modal lightbox dashboardViewer"
              drag={reduced?false:'y'} dragListener={false} dragControls={dragControls}
              dragConstraints={{top:0,bottom:0}} dragElastic={{top:0,bottom:.8}} dragSnapToOrigin
              onDragEnd={(_,info)=>{if(info.offset.y>125 || info.velocity.y>650){set(false);magnify(false)}}}>
              <div className="adlGrip" aria-hidden="true" onPointerDown={e=>dragControls.start(e)}/>
              <Dialog.Close className="icon close" aria-label="Close preview">
                <X />
              </Dialog.Close>
              <Dialog.Title className="text-2xl font-semibold">{role} dashboard</Dialog.Title>
              <Dialog.Description>Read-only preview with sample data</Dialog.Description>
              {controls()}
              <div className="adlViewerBar">
                <button aria-label="Previous role" onClick={() => step(-1)}>
                  <ChevronLeft />
                </button>
                <button aria-label={zoom ? 'Fit preview' : 'Zoom in'} onClick={() => magnify(!zoom)}>
                  {zoom ? <ZoomOut /> : <ZoomIn />}
                  {zoom ? 'Fit preview' : 'Zoom in'}
                </button>
                <button aria-label="Next role" onClick={() => step(1)}>
                  <ChevronRight />
                </button>
              </div>
              <div className="buttons">{launch}</div>
              <DashboardPreview key={role} {...{ role, mobile, step, zoom }} expanded />
            </motion.div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  )
}
