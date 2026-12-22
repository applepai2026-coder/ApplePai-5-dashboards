import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowRight, CheckCircle } from 'lucide-react'
import { Button, Field } from '../components/ui'


// Preserve unfinished sample details during in-app navigation only.
let draft = {}, attempt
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
    if (reference) document.querySelector('.confirmation')?.focus()
  }, [reference])
  function field(name, label, type = 'text', extra = {}) {
    return <Field {...register(name)} type={type} label={label} error={errors[name]} {...extra} />
  }
  async function submit(values) {
    try {
      const form=JSON.stringify(values)
      if(attempt?.form!==form)attempt={form,id:crypto.randomUUID()}
      const response=await fetch('/api/public',{signal:AbortSignal.timeout(18000),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'enquiry',values,requestId:attempt.id})})
      const {id}=await response.json()
      if(!response.ok||!id)throw Error()
      setStorageError(false)
      attempt=null
      setReference(id)
    } catch {
      setStorageError(true)
      return
    }
    reset({ topic, branches: 1, time: 'Any time', consent: false })
    draft = {}
  }
  if (reference)
    return (
      <section className="wrap inner confirmation" tabIndex={-1} role="status">
        <CheckCircle size={44} />
        <Heading>
          Enquiry <em>received.</em>
        </Heading>
        <h3>Reference · {reference}</h3>
        <p>
          Our team has received your enquiry. No appointment has been booked.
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
          Choose a walkthrough, a quote including your domain and add-ons or a general enquiry. All contact times are in India
          Standard Time.
        </p>
        <p className="notice">
          Your details will be shared with the ApplePai team to respond to your enquiry.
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
            Could not confirm your enquiry. Your details are still here. Please try again later.
          </p>
        )}
        <Button aria-busy={isSubmitting} className="wide" disabled={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Submit enquiry'}
          <ArrowRight size={17} />
        </Button>
      </form>
    </section>
  )
}
