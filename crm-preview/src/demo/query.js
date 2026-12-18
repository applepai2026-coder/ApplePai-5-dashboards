import { mutate, transaction } from './database.js'
import { bookingConflict } from './booking.js'
import { identities } from './seed.js'

const equal = (a, b) => a === b || (a != null && b != null && String(a) === String(b))
function like(a, b) {
  const q = b.toLowerCase().replace(/^%|%$/g, '')
  const text = String(a ?? '').toLowerCase()
  return b.startsWith('%') ? text.includes(q) : b.endsWith('%') ? text.startsWith(q) : text === q
}
function defaults(table, rows, input) {
  const numeric = table === 'services' || table === 'shops'
  const now = new Date().toISOString()
  const row = {
    id: numeric ? Math.max(0, ...rows.map((r) => Number(r.id))) + 1 : crypto.randomUUID(),
    created_at: now,
    updated_at: now,
    ...input,
  }
  if (table === 'appointments')
    Object.assign(row, {
      payment_reconciliation_required: false,
      materials_review_required: false,
      materials_revision: 0,
      paid_amount: 0,
      payment_status: 'pending',
      ...input,
    })
  if (table === 'operational_expenses') row.expense_month = row.expense_date.slice(0, 7) + '-01'
  if (table === 'shops') row.is_available ??= true
  return row
}

// The subset of PostgREST used by the CRM. A paginated builder can be awaited
// multiple times, each range is evaluated against the full ordered result.
export function query(table, epoch, role) {
  const filters = [],
    sorts = []
  let mode = 'read',
    payload,
    options = {},
    first = 0,
    last = Infinity,
    one,
    columns = '*'
  const where = (predicate) => {
    filters.push(predicate)
    return api
  }
  const api = {
    select(fields = '*') {
      columns = fields
      return api
    },
    eq: (key, val) => where((r) => equal(r[key], val)),
    is: (key, val) => where((r) => (val === null ? r[key] == null : r[key] === val)),
    neq: (key, val) => where((r) => !equal(r[key], val)),
    in: (key, values) => where((r) => values.some((v) => equal(r[key], v))),
    ilike: (key, val) => where((r) => like(r[key], val)),
    gte: (key, val) => where((r) => r[key] >= val),
    lte: (key, val) => where((r) => r[key] <= val),
    lt: (key, val) => where((r) => r[key] < val),
    gt: (key, val) => where((r) => r[key] > val),
    or(expression) {
      if (expression.startsWith('and(deferred_to_month.')) {
        const dates = expression.match(/\d{4}-\d{2}-\d{2}/g)
        return where((r) =>
          r.deferred_to_month
            ? r.deferred_to_month === dates[0]
            : r.expense_date >= dates[0] && r.expense_date < dates[1],
        )
      }
      const parts = expression.split(',').map((s) => s.match(/^([\w_]+)\.(eq|ilike|is)\.(.*)$/))
      return where((r) =>
        parts.some(
          (m) =>
            m &&
            (m[2] === 'ilike'
              ? like(r[m[1]], m[3])
              : m[2] === 'is'
                ? r[m[1]] == null
                : equal(r[m[1]], m[3])),
        ),
      )
    },
    order(key, { ascending = true } = {}) {
      sorts.push([key, ascending ? 1 : -1])
      return api
    },
    limit(n) {
      last = n - 1
      return api
    },
    range(a, b) {
      first = a
      last = b
      return api
    },
    single() {
      one = 'required'
      return api
    },
    maybeSingle() {
      one = 'optional'
      return api
    },
    insert(value) {
      mode = 'insert'
      payload = value
      return api
    },
    update(value) {
      mode = 'update'
      payload = value
      return api
    },
    upsert(value, opts = {}) {
      mode = 'upsert'
      payload = value
      options = opts
      return api
    },
    delete() {
      mode = 'delete'
      return api
    },
    then(resolve, reject) {
      return execute()
        .catch((error) => ({ error, data: null }))
        .then(resolve, reject)
    },
  }
  async function execute() {
    const keys = [table]
    if (table === 'store_orders') keys.push('store_order_items')
    if (table === 'appointments' && mode !== 'read')
      keys.push('staff_attendance', 'staff_members', 'services')
    if (mode === 'read') return transaction(keys, false, (t) => apply(t), epoch)
    return mutate(keys, epoch, apply)
  }
  function apply(t, touch) {
    const rows = t[table]
    let found = rows.filter((r) => filters.every((f) => f(r)))
    if (mode === 'insert' || mode === 'upsert') {
      found = []
      for (const raw of Array.isArray(payload) ? payload : [payload]) {
        const input = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined))
        const fields = (options.onConflict || 'id').split(',')
        const old = rows.find((r) => fields.every((k) => input[k] != null && equal(input[k], r[k])))
        if (old && mode === 'insert') throw Error('This record already exists.')
        if (old && options.ignoreDuplicates) continue
        const row = old
          ? Object.assign(old, input, { updated_at: new Date().toISOString() })
          : defaults(table, rows, input)
        if (!old) rows.push(row)
        found.push(row)
      }
    } else if (mode === 'update') {
      for (const row of found) {
        if (
          table === 'profiles' &&
          Object.values(identities).includes(row.id) &&
          payload.is_active === false
        )
          throw Error('This account is required for demo access.')
        if (
          table === 'shops' &&
          row.id === 1 &&
          (payload.is_available === false ||
            ('manager_id' in payload && payload.manager_id !== identities.manager))
        )
          throw Error('The Bandra branch is required for demo access.')
        Object.assign(row, payload, { updated_at: new Date().toISOString() })
        if (table === 'operational_expenses' && payload.expense_date)
          row.expense_month = payload.expense_date.slice(0, 7) + '-01'
        if (table === 'appointments') {
          if ('staff_member_id' in payload) {
            const employee = t.staff_members.find((s) => s.id === row.staff_member_id)
            row.employee_id = row.staff_member_id
            row.employee_name = row.staff_name = employee?.name
          }
          if (payload.service_ids) row.booked_duration_minutes = null
        }
      }
    } else if (mode === 'delete') {
      if (
        (table === 'customers' && found.some((r) => r.auth_user_id === identities.public)) ||
        (table === 'profiles' && found.some((r) => Object.values(identities).includes(r.id))) ||
        (table === 'shops' && found.some((r) => r.id === 1)) ||
        (table === 'staff_members' && found.some((r) => r.profile_user_id === identities.staff))
      )
        throw Error('This record is required by the demo login.')
      t[table] = rows.filter((r) => !found.includes(r))
    }
    if (mode !== 'read' && found.length) {
      if (table === 'appointments' && mode !== 'delete') {
        for (const row of found) {
          row.booked_duration_minutes ??=
            t.services
              .filter((s) => row.service_ids.includes(s.id))
              .reduce((n, s) => n + s.duration_minutes, 0) || 30
          if (row.status === 'scheduled' && bookingConflict(t, row))
            throw Error('This time is unavailable. Please select another slot.')
        }
      }
      touch(table)
    }
    for (const [k, dir] of [...sorts].reverse())
      found.sort((a, b) => (a[k] > b[k] ? dir : a[k] < b[k] ? -dir : 0))
    const count = found.length
    found = found.slice(first, last + 1)
    if (table === 'store_orders')
      found = found.map((row) => ({
        ...row,
        store_order_items: t.store_order_items.filter((i) => i.order_id === row.id),
      }))
    if (columns && !columns.includes('*'))
      found = found.map((row) =>
        Object.fromEntries(columns.split(',').map((k) => [k.trim(), row[k.trim()]])),
      )
    if (one && (found.length > 1 || (!found.length && one === 'required')))
      throw Error('Expected one matching ' + table + ' record.')
    return { data: one ? (found[0] ?? null) : found, count, error: null }
  }
  return api
}
