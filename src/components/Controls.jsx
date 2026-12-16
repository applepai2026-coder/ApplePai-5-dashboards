import { Search } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { useId } from 'react'
import { motion, useReducedMotion } from 'motion/react'

export function Segmented({ values, icons, label, value, change }) {
  const group = useId(),
    reduced = useReducedMotion()
  return (
    <div className="adlSegments" role="group" aria-label={label}>
      {values.map((s, i) => {
        const Icon = icons?.[i]
        return (
          <button key={s} type="button" aria-pressed={s === value} onClick={() => change(s)}>
            {s === value && <motion.span className="adlPill" layoutId={reduced ? undefined : group} />}
            {Icon && <Icon size={16} />}
            {s}
          </button>
        )
      })}
    </div>
  )
}

export function SearchField({label='Search',...props}) {
  return <label className="adlSearch"><Search size={18}/><input type="search" aria-label={label} placeholder={label} {...props}/></label>
}

export function DateField({label,...props}) {
  return <label className="field">{label}<input type="date" {...props}/></label>
}

export function DataTable({caption,columns,rows}) {
  return <div className="adlTable" tabIndex={0} role="region" aria-label={caption}>
    <table><caption>{caption}</caption>
      <thead><tr>{columns.map(c=><th key={c.key} scope="col">{c.title}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}>{columns.map(c=><td key={c.key}>{c.render?c.render(r):r[c.key]}</td>)}</tr>)}</tbody>
    </table>
  </div>
}

export function Confirm({trigger,title,description,action,onConfirm,busy=false}) {
  return <Dialog.Root><Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="shade"/>
      <Dialog.Content className="adlModal panel modal">
        <Dialog.Title>{title}</Dialog.Title><Dialog.Description>{description}</Dialog.Description>
        <div className="buttons"><Dialog.Close disabled={busy}>Cancel</Dialog.Close>
        <Dialog.Close disabled={busy} onClick={onConfirm} className="button primary">{action}</Dialog.Close></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function Tooltip({children,text}){
  return <span className="adlHint">{children}<span role="tooltip">{text}</span></span>
}

export function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="adlSwitch"
      onClick={() => onChange(!checked)}
    >
      {label}
      <span>
        <motion.i layout />
      </span>
    </button>
  )
}
