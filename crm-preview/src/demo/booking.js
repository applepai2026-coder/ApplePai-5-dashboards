import { india, receipt, identities } from './seed.js'
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const absent = (t, id, date) =>
  t.staff_attendance.some((r) => r.date === date && r.staff_id === id && r.status === 'ABSENT')
export function bookingConflict(t, a) {
  const start = minutes(a.appointment_time)
  return (
    absent(t, a.staff_member_id, a.appointment_date) ||
    t.appointments.some((b) => {
      if (
        b.id === a.id ||
        b.status === 'cancelled' ||
        a.staff_member_id !== b.staff_member_id ||
        a.appointment_date !== b.appointment_date
      )
        return false
      const other = minutes(b.appointment_time)
      return (
        start < other + Number(b.booked_duration_minutes || 30) &&
        other < start + Number(a.booked_duration_minutes || 30)
      )
    })
  )
}
export function booking(t, p, touch, create) {
  const date = p.p_appointment_date
  const services = t.services.filter(
    (s) => s.shop_id === 1 && s.is_active && p.p_service_ids.includes(s.id),
  )
  if (!services.length || services.length !== p.p_service_ids.length)
    throw Error('Select an available service.')
  const duration = services.reduce((n, s) => n + Number(s.duration_minutes), 0)
  const now = india()
  const staff = t.staff_members
    .filter((s) => s.shop_id === 1 && s.available)
    .map((s) => {
      const is_absent = absent(t, s.id, date)
      const slots = []
      for (let hour = 9; hour < 24; hour++) {
        const time = String(hour).padStart(2, '0') + ':00'
        if (
          hour * 60 < minutes(s.working_start || '09:00') ||
          hour * 60 + duration > minutes(s.working_end || '21:00')
        )
          continue
        const status = is_absent
          ? 'absent'
          : date + 'T' + time <= now.slice(0, 16)
            ? 'past'
            : bookingConflict(t, {
                  staff_member_id: s.id,
                  appointment_date: date,
                  appointment_time: time,
                  booked_duration_minutes: duration,
                })
              ? 'booked'
              : 'available'
        slots.push({ time, status, available: status === 'available' })
      }
      return { ...s, is_absent, slots }
    })
  if (!create) return { duration_minutes: duration, staff }
  const stylist = staff.find((s) => s.id === p.p_staff_member_id)
  const time = p.p_appointment_time.slice(0, 5)
  if (!stylist?.slots.some((s) => s.time === time && s.available))
    throw Error('This slot is no longer available.')
  const customer = t.customers.find((c) => c.auth_user_id === identities.public)
  const names = services.map((s) => s.service_name)
  const a = {
    id: crypto.randomUUID(),
    shop_id: 1,
    customer_id: customer.id,
    customer_name: p.p_customer_name || customer.name,
    customer_phone: p.p_customer_phone || customer.phone,
    staff_member_id: stylist.id,
    staff_name: stylist.name,
    employee_id: stylist.id,
    employee_name: stylist.name,
    appointment_date: date,
    appointment_time: time,
    service_ids: p.p_service_ids,
    service_names: names,
    service_name: names.join(', '),
    notes: p.p_notes,
    booked_duration_minutes: duration,
    booking_mode: 'online',
    status: 'scheduled',
    total: services.reduce((n, s) => n + Number(s.total_price), 0),
    paid_amount: 0,
    payment_status: 'pending',
    materials_revision: 0,
    materials_used: [],
    materials_review_required: false,
    payment_reconciliation_required: false,
    created_at: new Date().toISOString(),
  }
  t.appointments.push(a)
  touch('appointments')
  return a.id
}

export function metrics(t) {
  const customers = new Map(
    t.customers.map((c) => [
      c.id,
      {
        customer_id: c.id,
        visit_count: 0,
        total_spent: 0,
        pending_amount: 0,
        last_visit: '',
        completed_orders_count: 0,
        cancelled_orders_count: 0,
      },
    ]),
  )
  for (const a of t.appointments) {
    const c = customers.get(a.customer_id)
    if (!c || a.status === 'cancelled') continue
    c.total_spent += Number(a.paid_amount || 0)
    if (a.status !== 'completed') continue
    c.visit_count++
    if (c.last_visit < a.appointment_date) c.last_visit = a.appointment_date
    c.pending_amount += Number(a.total) - Number(a.paid_amount || 0)
  }
  for (const order of t.store_orders) {
    const c = customers.get(order.customer_id)
    if (!c) continue
    if (order.order_status === 'completed') {
      c.completed_orders_count++
      c.total_spent += order.total_amount
    }
    if (order.order_status === 'cancelled') c.cancelled_orders_count++
  }
  return customers
}
export function pay(t, a, p, touch) {
  const cents = (n) => Math.round(n * 100)
  const paid = cents(a.paid_amount || 0),
    amount = cents(p.p_amount)
  if (
    a.status === 'cancelled' ||
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    amount + paid > cents(a.total) ||
    paid !== cents(p.p_expected_paid)
  )
    throw Error('The outstanding amount changed. Refresh and try again.')
  if (
    !['cash', 'card', 'upi', 'pending'].includes(p.p_method) ||
    (p.p_method === 'pending') !== (amount === 0)
  )
    throw Error('Choose a valid payment method.')
  if (amount) {
    const row = receipt(a, amount / 100, p.p_method)
    row.upi_transaction_id = p.p_upi_reference
    t.tally_items.push(row)
    touch('tally_items')
  }
  a.paid_amount = (paid + amount) / 100
  a.payment_status =
    a.paid_amount === Number(a.total) ? 'completed' : a.paid_amount ? 'partial' : 'pending'
  a.payment_method = p.p_method
  a.status = 'completed'
  a.updated_at = new Date().toISOString()
  touch('appointments', 'customers')
  return { ...a, appointment_id: a.id }
}
export function settle(t, p, touch) {
  const pending = metrics(t).get(p.p_customer_id)?.pending_amount
  if (!(p.p_amount > 0) || pending !== p.p_expected_pending || pending < p.p_amount)
    throw Error('Check the pending balance.')
  let balance = p.p_amount
  for (const a of t.appointments.filter(
    (a) => a.status === 'completed' && a.customer_id === p.p_customer_id,
  )) {
    const amount = Math.min(balance, a.total - a.paid_amount)
    if (amount > 0)
      pay(
        t,
        a,
        { p_amount: amount, p_expected_paid: a.paid_amount, p_method: p.p_payment_method },
        touch,
      )
    balance -= amount
    if (!balance) break
  }
  return metrics(t).get(p.p_customer_id)
}
