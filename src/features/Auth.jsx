import { appUrl } from '../pwa'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle, Eye, EyeOff } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Brand, Button, Field, ThemeSwitch } from '../components/ui'
import { simulateRequest } from '../services/mock'

export const screens = {
  '/login': {
    title: 'Welcome back',
    description: 'Log in to your ApplePai workspace.',
    fields: ['email', 'password'],
    submit: 'Log in',
    success: 'Login preview complete.',
    next: '/mfa',
    action: 'Try admin verification',
  },
  '/forgot-password': {
    title: 'Forgot password?',
    description: 'Enter your work email to request a reset link.',
    fields: ['email'],
    submit: 'Send reset link',
    success: 'Reset link preview ready.',
    next: '/reset-password',
    action: 'Open sample reset link',
  },
  '/reset-password': {
    title: 'Reset password',
    description: 'Choose a new password with at least 8 characters.',
    fields: ['newPassword', 'confirm'],
    submit: 'Reset password',
    success: 'Password reset preview complete.',
  },
  '/accept-invitation': {
    title: 'Accept invitation',
    description: 'Set up your invited ApplePai account.',
    fields: ['name', 'email', 'newPassword', 'confirm'],
    submit: 'Accept invitation',
    success: 'Invitation accepted in preview.',
    next: '/activate',
    action: 'Open activation link',
  },
  '/activate': {
    title: 'Activate account',
    description: 'Confirm your email to finish setting up your account.',
    fields: [],
    submit: 'Confirm email',
    success: 'Email verified in preview. Your account is awaiting approval.',
  },
  '/mfa': {
    title: 'Admin verification',
    description: 'Enter the 6-digit code from your authenticator. Use 123456 for this preview.',
    fields: ['code'],
    submit: 'Verify code',
    success: 'Admin verification preview complete.',
  },
  '/access-denied': {
    title: 'Access denied',
    description:
      'Your account does not have permission to view this page. Contact your administrator to request access.',
  },
}
const required = z.string().trim().min(1, 'This field is required')
const definitions = {
  name: ['Full name', required, 'name'],
  salon: ['Salon name', required, 'organization'],
  email: ['Work email', z.string().trim().email('Enter a valid email address'), 'email'],
  password: ['Password', z.string().min(1, 'Enter your password'), 'current-password'],
  newPassword: ['New password', z.string().min(8, 'Use at least 8 characters'), 'new-password'],
  confirm: ['Confirm password', required, 'new-password'],
  code: [
    'Verification code',
    z.string().regex(/^123456$/, 'Use the preview code 123456'),
    'one-time-code',
  ],
}

export function Form({ fields, submit, success, next = '/login', action = 'Back to login', onDone }) {
  const [visible, toggle] = useState({})
  const [done, finish] = useState(false)
  let schema = z.object(Object.fromEntries(fields.map((key) => [key, definitions[key][1]])))
  if (fields.includes('confirm'))
    schema = schema.refine((data) => data.newPassword === data.confirm, {
      message: 'Passwords must match',
      path: ['confirm'],
    })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })
  async function send() {
    await simulateRequest()
    reset()
    finish(true)
  }
  if (done)
    return (
      <div className="success" role="status">
        <CheckCircle />
        {success}
        {onDone ? (
          <Button onClick={onDone}>Close</Button>
        ) : (
          <Button asChild>
            <Link to={next}>
              {action}
              <ArrowRight size={17} />
            </Link>
          </Button>
        )}
      </div>
    )
  return (
    <form noValidate onSubmit={handleSubmit(send)}>
      {fields.map((key) => {
        const [label, , autoComplete] = definitions[key]
        const secret = autoComplete.endsWith('password')
        return (
          <Field
            key={key}
            {...register(key)}
            label={label}
            autoComplete={autoComplete}
            error={errors[key]}
            type={secret && !visible[key] ? 'password' : key === 'email' ? 'email' : 'text'}
            maxLength={key === 'code' ? 6 : undefined}
            inputMode={key === 'code' ? 'numeric' : undefined}
            action={
              secret && (
                <button
                  type="button"
                  className="icon reveal"
                  aria-label={(visible[key] ? 'Hide ' : 'Show ') + label}
                  onClick={() => toggle({ ...visible, [key]: !visible[key] })}
                >
                  {visible[key] ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              )
            }
          />
        )
      })}
      {fields.includes('password') && (
        <Link className="textLink self-end" to="/forgot-password">
          Forgot password?
        </Link>
      )}
      <Button aria-busy={isSubmitting} disabled={isSubmitting}>
        {isSubmitting ? 'Please wait…' : submit}
        <ArrowRight size={17} />
      </Button>
    </form>
  )
}

export default function Auth({ path }) {
  const screen = screens[path]
  return (
    <main className="auth">
      <div className="authMain">
        <div className="flex items-center justify-between">
          <Brand />
          <ThemeSwitch />
        </div>
        <div className="authBody">
          <div className="eyebrow">ApplePai workspace</div>
          <h1 className="title">{screen.title}</h1>
          <p>{screen.description}</p>
          {screen.fields && (
            <>
              <Form {...screen} />
              <small>UI preview only. Use sample details. No account changes or emails are sent.</small>
            </>
          )}
          {path === '/login' && (
            <>
              <Link className="textLink" to={appUrl('/distributor')}>
                Preview distributor dashboard <ArrowRight size={16} />
              </Link>
              <Link className="textLink" to={appUrl('/partner')}>
                Preview marketing partner dashboard <ArrowRight size={16} />
              </Link>
              <Link className="textLink" to={appUrl('/admin')}>
                Preview admin dashboard <ArrowRight size={16} />
              </Link>
              <Link className="textLink" to={appUrl('/developer')}>
                Preview developer dashboard <ArrowRight size={16} />
              </Link>
              <Link className="textLink" to="/install">
                Install ApplePai apps <ArrowRight size={16} />
              </Link>
              <Link className="textLink" to="/accept-invitation">
                Accept an invitation <ArrowRight size={16} />
              </Link>
            </>
          )}
          <Link className="back" to={path === '/login' ? '/' : '/login'}>
            <ArrowLeft size={16} />
            Back to {path === '/login' ? 'home' : 'login'}
          </Link>
        </div>
      </div>
      <div className="authPhoto" aria-hidden="true">
        <div>
          Every branch.
          <br />
          <em>One workspace.</em>
        </div>
      </div>
    </main>
  )
}
