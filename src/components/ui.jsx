import { Link } from 'react-router-dom'
import { useRef, useState, useEffect } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
import { useUI } from '../store'

const variants = cva('button', {
  variants: { variant: { primary: 'primary', outline: 'outlineBtn', plain: 'plain' } },
  defaultVariants: { variant: 'primary' },
})

export function Button({ asChild, variant, className, ...props }) {
  const Component = asChild ? Slot : 'button'
  return <Component className={twMerge(variants({ variant }), className)} {...props} />
}

export function Brand() {
  return (
    <Link className="brand" to="/">
      <img width="37" height="37" src="/mark.svg" alt="" />
      ApplePai
    </Link>
  )
}

export function ThemeSwitch() {
  const { mode, setMode, dark } = useUI()
  const [open, set] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = (e) => {
      if (!root.current?.contains(e.target)) set(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const close = () => {
    set(false)
    trigger.current.focus()
  }
  return (
    <div
      className="appearance"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false)
      }}
    >
      <button
        ref={trigger}
        className="icon"
        aria-label="Appearance"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {dark ? <Moon size={19} /> : <Sun size={19} />}
      </button>
      {open && (
        <div className="adlMenu" role="group" aria-label="Appearance options">
          {[
            ['light', Sun],
            ['dark', Moon],
            ['system', Monitor],
          ].map(([m, I]) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                close()
              }}
            >
              <I size={17} />
              {m}
              {mode === m && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Field({ label, error, action, ...input }) {
  return (
    <div className="field">
      <label htmlFor={input.name}>{label}</label>
      <div className="relative">
        <input
          {...input}
          id={input.name}
          aria-invalid={!!error}
          aria-describedby={error ? input.name + '-error' : undefined}
        />
        {action}
      </div>
      {error && (
        <small id={input.name + '-error'} role="alert">
          {error.message}
        </small>
      )}
    </div>
  )
}
