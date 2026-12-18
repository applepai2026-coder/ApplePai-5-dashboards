import { useMemo, useRef, useState, type ReactNode } from 'react'
import { addDays, format } from 'date-fns'
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Scissors, Store, Wallet, BarChart3, Users, Package } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useInventory } from '@/contexts/InventoryContext'
import { useStaff } from '@/contexts/StaffContext'
import { useCustomers } from '@/contexts/CustomersContext'
import type { Appointment } from '@/contexts/AppointmentsContext'
import { sameBranch } from '@/utils/reporting'

type Totals = { today: number; month: number }
type Row = { date: string; amount: number }
type Props = {
  manager: boolean
  branch: string; date: Date; salon: Totals; store: Totals
  receipts: Row[]; sales: Row[]; appointments: Appointment[]
  onDetails: (tab: 'orders' | 'schedule' | 'transactions') => void
}
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN')
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function OwnerBrief({ manager, date, branch, salon, store, receipts, sales, appointments, onDetails }: Props) {
  const { customers } = useCustomers()
  const navigate = useNavigate()


  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(date, i - 6)
      return { key: format(day, 'yyyy-MM-dd'), label: format(day, 'EEE'), salon: 0, store: 0, bookings: 0 }
    })
    const map = new Map(days.map(d => [d.key, d]))
    for (const row of receipts) {
      const day = map.get(row.date)
      if (day) day.salon += row.amount
    }
    for (const row of sales) {
      const day = map.get(row.date)
      if (day) day.store += row.amount
    }
    for (const apt of appointments) {
      const day = map.get(apt.date)
      if (day && sameBranch(apt, branch) && apt.status !== 'cancelled') day.bookings++
    }
    return days
  }, [date, branch, receipts, sales, appointments])
  const pending = customers.filter(c => String(c.shopId) === branch && Number(c.pendingAmount) > 0)
  const total = salon.month + store.month
  const dateLabel = format(date, 'dd MMM yyyy')
  if (manager) return <ManagerBrief dateLabel={dateLabel} amount={salon.today}
    week={week} branch={branch} onDetails={onDetails} pendingCount={pending.length}
    balance={pending.reduce((n, c) => n + Number(c.pendingAmount), 0)} />
  const slides = [
    { title: 'Appointment revenue', icon: Scissors, value: rupees(salon.today), detail: dateLabel, chart: 'salon', action: 'View transactions', open: () => onDetails('transactions') },
    { title: 'Store sales', icon: Store, value: rupees(store.today), detail: dateLabel, chart: 'store', action: 'View orders', open: () => onDetails('orders') },
    { title: 'Appointments', icon: CalendarDays, value: String(week[6].bookings), detail: dateLabel, chart: 'bookings', action: 'View schedule', open: () => onDetails('schedule') },
    { title: 'Pending payments', icon: Wallet, value: rupees(pending.reduce((n,c) => n + Number(c.pendingAmount), 0)), detail: 'All outstanding balances', action: 'View customers', open: () => navigate('/admin/customers?payment=pending&shop=' + encodeURIComponent(branch)) },
    { title: 'Monthly revenue', icon: BarChart3, value: rupees(total), detail: format(date, 'MMMM yyyy'), action: 'View transactions', open: () => onDetails('transactions') },
  ] as const
  return <BriefCarousel slides={slides} week={week} pendingCount={pending.length}
    monthly={<div className="ownerMix">
      <svg viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="18" />
        {total > 0 && <circle cx="22" cy="22" r="18" pathLength="100" strokeDasharray={100 * salon.month / total + ' 100'} />}</svg>
      <span>Salon <b>{rupees(salon.month)}</b><br/>Store <b>{rupees(store.month)}</b></span>
    </div>} />
}

type Day = { key: string; label: string; salon: number; store: number; bookings: number }
type Slide = {
  title: string; icon: typeof CalendarDays; value: string; detail: string
  chart?: 'bookings' | 'salon' | 'store'; action: string; open: () => void; visual?: ReactNode
}
function Ratio({ count, total, label }: { count: number; total: number; label: string }) {
  return <div className="branchRatio">
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="20" />
      {total > 0 && <circle cx="24" cy="24" r="20" pathLength="100" strokeDasharray={100 * count / total + ' 100'} />}
    </svg>
    <strong>{total}</strong><small>{label}</small>
  </div>
}

function ManagerBrief({ week, dateLabel, amount, pendingCount, balance, branch, onDetails }: {
  week: Day[]; dateLabel: string; amount: number; pendingCount: number; balance: number
  branch: string; onDetails: Props['onDetails']
}) {
  const { employees } = useStaff()
  const { items } = useInventory()
  const navigate = useNavigate()
  const available = employees.filter(employee => employee.available).length
  const low = items.filter(item => item.stock <= item.minThreshold).length
  const slides: Slide[] = [
    { title: 'Appointments', icon: CalendarDays, value: String(week[6].bookings), detail: dateLabel, chart: 'bookings', action: 'View schedule', open: () => onDetails('schedule') },
    { title: 'Branch collections', icon: Wallet, value: rupees(amount), detail: 'Services · ' + dateLabel, chart: 'salon', action: 'View transactions', open: () => onDetails('transactions') },
    { title: 'Staff availability', icon: Users, value: String(available), detail: 'Marked available now', action: 'View staff', open: () => navigate('/manager/schedule'),
      visual: <Ratio count={available} total={employees.length} label="on team" /> },
    { title: 'Pending payments', icon: Wallet, value: rupees(balance), detail: 'Current outstanding balance', action: 'View customers', open: () => navigate('/manager/customers?payment=pending&shop=' + encodeURIComponent(branch)) },
    { title: 'Inventory', icon: Package, value: String(low), detail: 'At or below minimum stock', action: 'View inventory', open: () => navigate('/manager/inventory'),
      visual: <Ratio count={low} total={items.length} label="items" /> },
  ]
  return <BriefCarousel slides={slides} week={week} pendingCount={pendingCount} />
}

export function BriefCarousel({ slides, week = [], pendingCount = 0, monthly, label = "Branch highlights" }: {
  slides: readonly Slide[]; week?: Day[]; pendingCount?: number; label?: string; monthly?: ReactNode
}) {
  const [page, setPage] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  function jump(index: number) {
    const node = track.current
    if (node) node.scrollTo({ left: node.clientWidth * ((index + slides.length) % slides.length), behavior: reduced() ? 'instant' : 'smooth' })
  }
  return <section className="ownerBrief" aria-label={label} aria-roledescription="carousel">
    <div className="ownerTrack" ref={track} tabIndex={0} aria-label="Use arrow keys to change highlight"
      onScroll={e => {
        const el = e.currentTarget
        if (el.clientWidth) setPage(Math.max(0, Math.min(slides.length - 1, Math.round(el.scrollLeft / el.clientWidth))))
      }}
      onKeyDown={e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          jump(page + (e.key === 'ArrowRight' ? 1 : -1))
        }
      }}>
      {slides.map((slide, i) => {
        const series = slide.chart ? week.map(d => d[slide.chart]) : null
        const max = series && Math.max(1, ...series)
        return <article key={slide.title} aria-hidden={page !== i}>
          <div className="ownerMetric">
            <h2><slide.icon size={18} />{slide.title}</h2>
            <strong key={slide.value}>{slide.value}</strong>
            <span>{slide.detail}</span>
          </div>
          {series ? <figure aria-label="Seven days ending on selected date">
            {series.map((v, j) => {
              const label = week[j].key + ' · ' + (slide.chart === 'bookings' ? v : rupees(v))
              return <div key={week[j].key} title={label}>
                <span className="sr-only">{label}</span>
                <i style={{height: Math.max(3, v / max * 76) + '%'}} />
                <small aria-hidden>{week[j].label}</small>
              </div>
            })}
          </figure> : slide.visual ?? (i === 3 ? <div className="ownerCount"><strong>{pendingCount}</strong> {pendingCount === 1 ? 'customer' : 'customers'}</div> : monthly)}
        </article>
      })}
    </div>
    <div className="ownerActions">
      <button className="ownerLink" onClick={slides[page].open}>{slides[page].action}<ArrowUpRight size={15}/></button>
      <div className="ownerDots">{slides.map((s,i) => <button key={s.title} aria-label={s.title}
        aria-pressed={page === i} onClick={() => jump(i)} />)}</div>
      <div className="ownerArrows">
        <button aria-label="Previous highlight" onClick={() => jump(page - 1)}><ChevronLeft size={18}/></button>
        <button aria-label="Next highlight" onClick={() => jump(page + 1)}><ChevronRight size={18}/></button>
      </div>
    </div>
    <span className="sr-only" aria-live="polite">{slides[page].title} {slides[page].value}</span>
  </section>
}
