import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowRight, CheckCircle } from 'lucide-react'
import { Button, Field } from '../components/ui'
import { simulateRequest } from '../services/mock'

// Preserve unfinished sample details during in-app navigation only.
let draft = {}
const topics = ['Product demo', 'Pricing quote', 'General enquiry']
const required = z.string().trim().min(1, 'Please fill in this field').max(120)
const schema = z.object({
  topic: z.enum(topics),
  name: required,
  salon: required,
  locality: required,
  branches: z.coerce.number().int().min(1, 'Enter at least one branch').max(9999),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => /^([+]91|91|0)?[6-9][0-9]{9}$/.test(value.replace(/[ ()-]/g, '')),
      'Enter a valid Indian mobile number',
    ),
  email: z.string().trim().email('Enter a valid business email'),
  time: required,
  message: z.string().max(1000),
  consent: z.boolean().refine((value) => value, 'Consent is required to continue'),
})

export function Enquiry({ embedded = false }) {
  const Heading = embedded ? 'h2' : 'h1'
  const [params] = useSearchParams()
  const [reference, setReference] = useState('')
  const [storageError, setStorageError] = useState(false)
  const topic = topics.find((item) => item === params.get('topic')) || topics[0]
  const {
    register,
    reset,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { topic, time: 'Any time', branches: 1, ...draft, consent: false },
  })
  useEffect(() => {
    const subscription = watch(({ consent, ...values }) => {
      draft = values
    })
    return () => subscription.unsubscribe()
  }, [watch])
  useEffect(() => {
    if (params.has('topic')) setValue('topic', topic)
  }, [topic, setValue, params])
  useEffect(() => {
    if (reference) document.querySelector('.confirmation')?.scrollIntoView()
  }, [reference])
  function field(name, label, type = 'text', extra = {}) {
    return <Field {...register(name)} type={type} label={label} error={errors[name]} {...extra} />
  }
  async function submit(values) {
    await simulateRequest()
    const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0')
    const reference = 'AP-' + id.toUpperCase()
    try {
      const inbox = JSON.parse(sessionStorage.getItem('applepai-public-inbox') || '[]')
      sessionStorage.setItem(
        'applepai-public-inbox',
        JSON.stringify([{ ...values, id: reference, status: 'New' }, ...inbox]),
      )
    } catch {
      setStorageError(true)
      return
    }
    setStorageError(false)
    setReference(reference)
    reset({ topic, branches: 1, time: 'Any time', consent: false })
    draft = {}
  }
  if (reference)
    return (
      <section className="wrap inner confirmation" role="status">
        <CheckCircle size={44} />
        <Heading>
          Enquiry <em>previewed.</em>
        </Heading>
        <h3>Sample reference · {reference}</h3>
        <p>
          This sample is available in the admin inbox in this browser tab. No details were sent and no
          appointment has been booked.
        </p>
        <div className="buttons">
          <Button onClick={() => setReference('')}>New enquiry</Button>
          <Link to="/">Back home</Link>
        </div>
      </section>
    )
  return (
    <section className="wrap inner pair enquiry">
      <div>
        <div className="eyebrow">Contact ApplePai</div>
        <Heading>
          Tell us about <em>your salon.</em>
        </Heading>
        <p>
          Choose a walkthrough, a tailored quote or a general enquiry. All contact times are in India
          Standard Time.
        </p>
        <p className="notice">
          Frontend preview · Use fictional details. This preview keeps samples in this tab for the admin
          inbox. No messages are sent.
        </p>
      </div>
      <form className="panel enquiryForm" noValidate onSubmit={handleSubmit(submit)}>
        <label className="wide">
          I'm interested in
          <select {...register('topic')}>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {field('name', 'Full name', 'text', { autoComplete: 'name' })}
        {field('salon', 'Salon or business', 'text', { autoComplete: 'organization' })}
        {field('branches', 'Number of branches', 'number', { min: 1 })}
        {field('locality', 'Locality and city')}
        {field('phone', 'Business mobile', 'tel', { placeholder: '+91', autoComplete: 'tel' })}
        {field('email', 'Business email', 'email', { autoComplete: 'email' })}
        <label className="wide">
          Preferred contact time (IST)
          <select {...register('time')}>
            {['Any time', 'Morning (9 am – noon)', 'Afternoon (noon – 4 pm)', 'Evening (4 – 7 pm)'].map(
              (t) => (
                <option key={t}>{t}</option>
              ),
            )}
          </select>
        </label>
        <label className="wide">
          Message (optional)
          <textarea
            {...register('message')}
            maxLength={1000}
            rows={3}
            placeholder="What would you like to explore?"
          />
        </label>
        <div className="wide">
          <label className="consent">
            <input type="checkbox" {...register('consent')} />I agree to be contacted about this enquiry.
          </label>
          <Link className="underline text-sm" to="/privacy" target="_blank">
            Read the privacy notice
          </Link>
          {errors.consent && <small role="alert">{errors.consent.message}</small>}
        </div>
        {storageError && (
          <p className="wide" role="alert">
            This tab cannot store your sample. Free some browser storage and try again.
          </p>
        )}
        <Button aria-busy={isSubmitting} className="wide" disabled={isSubmitting}>
          {isSubmitting ? 'Preparing preview…' : 'Submit enquiry'}
          <ArrowRight size={17} />
        </Button>
      </form>
    </section>
  )
}
