import { CalendarDays, CalendarClock, History } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import type { Appointment } from '@/contexts/AppointmentsContext'
import { BriefCarousel } from './OwnerBrief'

type Props = {
  today: string
  appointments: Appointment[]
  todayCount: number
  upcomingCount: number
  historyCount: number
  onOpen: (tab: 'today' | 'upcoming' | 'history') => void
}

function Completion({ done, total }: { done: number; total: number }) {
  return <div className="branchRatio">
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="20" />
      {done > 0 && <circle cx="24" cy="24" r="20" pathLength="100" strokeDasharray={100 * done / total + ' 100'} />}
    </svg>
    <strong>{done}</strong><small>Completed</small>
  </div>
}

export function StaffBrief({ today, appointments, todayCount, upcomingCount, historyCount, onOpen }: Props) {
  const completed = appointments.filter(a => a.status === 'completed')
  const next = appointments.reduce((date, a) =>
    a.status !== 'cancelled' && a.status !== 'completed' && a.date > today && (!date || a.date < date)
      ? a.date : date, '')
  return <BriefCarousel label="My appointment highlights" slides={[
    { title: "Today's appointments", icon: CalendarDays, value: String(todayCount),
      detail: format(parseISO(today), 'EEEE, d MMMM'), action: 'View today', open: () => onOpen('today'),
      visual: <Completion done={completed.filter(a => a.date === today).length} total={todayCount} /> },
    { title: 'Upcoming appointments', icon: CalendarClock, value: String(upcomingCount),
      detail: next ? 'Next visit on ' + format(parseISO(next), 'd MMM yyyy') : 'No future bookings',
      action: 'View upcoming', open: () => onOpen('upcoming'),
      visual: <div className="staffCalendar" aria-hidden="true">{next ? <>
        <span>{format(parseISO(next), 'MMM')}</span><strong>{format(parseISO(next), 'd')}</strong>
      </> : <CalendarDays size={36}/>}</div> },
    { title: 'Appointment history', icon: History, value: String(historyCount),
      detail: 'Past, completed and cancelled', action: 'View history', open: () => onOpen('history'),
      visual: <Completion done={completed.length} total={historyCount} /> },
  ]} />
}
