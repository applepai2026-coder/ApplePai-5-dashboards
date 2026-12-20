import { useId, createContext, useContext, useEffect, useRef, useState } from 'react'
import { motion, useDragControls } from 'motion/react'
import { X, Inbox } from 'lucide-react'
export const Context = createContext(null)
export const useAdmin = () => useContext(Context)
export const opts = (rows) => rows.map((r) => [r.id, r.name])
export const amount = (max, min = 0.01) => ['amount', 'Amount (₹)', 'number', undefined, { min, max, step:0.01 }]
export const note = ['reason', 'Reason', 'textarea']
export function check(ok, text) {
  if (!ok) throw Error(text)
}
export function Form({ config, close }) {
  const ref = useRef()
  const drag = useDragControls()
  const [busy, pending] = useState(false)
  const lock = useRef(false)
  const errorRef = useRef()

  const [error, fail] = useState('')
  const { title, fields, action, button } = config
  const [role, setRole] = useState(fields.find(([name]) => name === 'role')?.[3])
  const visibleFields = fields.filter(([, , , , props]) => !props?.forRole || props.forRole === role)
  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <motion.dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!lock.current) close()
      }}
      aria-label={title}
      drag="y"
      dragListener={false}
      dragControls={drag}
      dragSnapToOrigin
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.8 }}
      onDragEnd={(e, { offset, velocity }) => {
        if (
          !lock.current &&
          e.type !== 'pointercancel' &&
          offset.y > 35 &&
          offset.y + velocity.y * 0.16 > 155
        )
          close()
      }}
    >
      <div className="acGrip" onPointerDown={(e) => drag.start(e)} />
      <div className="acLine">
        <h2>{title}</h2>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (lock.current) return
          const data = new FormData(e.currentTarget)
          lock.current = true
          pending(true)
          fail('')
          const values = {}
          try {
            for (const [key, label, type, , props = {}] of visibleFields) {
              let value = data.get(key)
              if (type === 'file') {
                check(!value?.size || value.size <= 1500000, 'Use a file up to 1.5 MB.')
                value = value?.name || ''
              } else if (typeof value === 'string') value = value.trim()
              check(props.required === false || value, 'Enter ' + label.toLowerCase() + '.')
              values[key] = type === 'number' ? Number(value) : value
            }
            await action(values, data)
            close()
          } catch (err) {
            lock.current = false
            pending(false)
            fail(err.message)
          }
        }}
      >
        {visibleFields.map(([name, label, type = 'text', value, { forRole, ...props } = {}]) => {
          const attrs = { name, required: true, defaultValue: value, ...props }
          return (
            <label key={name}>
              {label}
              {Array.isArray(type) ? (
                <select {...attrs} onChange={name === 'role' ? e => setRole(e.target.value) : undefined}>
                  {type.map((o) =>
                    Array.isArray(o) ? (
                      <option key={o[0]} value={o[0]}>
                        {o[1]}
                      </option>
                    ) : (
                      <option key={o}>{o}</option>
                    ),
                  )}
                </select>
              ) : type === 'textarea' ? (
                <textarea rows="3" {...attrs} />
              ) : (
                <input type={type} {...attrs} />
              )}
            </label>
          )
        })}
        {error && (
          <p tabIndex={-1} ref={errorRef} role="alert">
            {error}
          </p>
        )}
        <button className="acPrimary" aria-busy={busy} disabled={busy}>
          {busy ? 'Saving…' : button || title}
        </button>
      </form>
    </motion.dialog>
  )
}
export function List({ rows, render, empty = 'No records here yet.', limit = 12 }) {
  const [count, set] = useState(limit)
  return (
    <div className="acList">
      {!rows.length && (
        <p className="acEmpty">
          <Inbox />
          {empty}
        </p>
      )}
      {rows.slice(0, count).map((r, i) => (
        <div className="acItem" key={r.id || i}>
          {render(r, i)}
        </div>
      ))}
      {count < rows.length && (
        <button className="acBtn" onClick={() => set(count + limit)}>
          Show more ({rows.length - count})
        </button>
      )}
    </div>
  )
}
export function Info({ title, sub, children, status, avatar }) {
  return (
    <div className="acLine acInfo">
      <div>
        {avatar && (
          <i className="acInitials" aria-hidden="true">
            {title
              ?.split(' ')
              .map((s) => s[0])
              .slice(0, 2)
              .join('')}
          </i>
        )}
        <b>{title}</b>
        {sub && <p>{sub}</p>}
      </div>
      <div className="acActions">
        {status && (
          <span className="acTag" data-status={String(status).split(' ')[0]}>
            {status}
          </span>
        )}
        {children}
      </div>
    </div>
  )
}
export function Tabs({ options, value, set }) {
  const group = useId()
  return (
    <div className="acActions acTabs" role="group" aria-label="View options">
      {options.map((o) => (
        <button key={o} aria-pressed={value === o} onClick={() => set(o)}>
          {value === o && <motion.i layoutId={group} />}
          {o}
        </button>
      ))}
    </div>
  )
}
export function Stats({ items }) {
  return (
    <div className="acStats">
      {items.map(([name, value, label, click, Icon]) => (
        <button className="acCard" key={name} disabled={!click} onClick={click}>
          <span>
            {Icon && <Icon />}
            {name}
          </span>
          <strong>{value}</strong>
          <small>{label}</small>
        </button>
      ))}
    </div>
  )
}
export function RecordLink({ page, id, children }) {
  const { go } = useAdmin()
  return (
    <button className="acBtn" onClick={() => go(page, id)}>
      {children || 'Review'}
    </button>
  )
}
export function Attachment({ id }) {
  const { files } = useAdmin()
  const file = files.current.get(id)
  return file ? (
    <button
      className="acBtn"
      onClick={() => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(file)
        a.download = file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }}
    >
      Download
    </button>
  ) : null
}
