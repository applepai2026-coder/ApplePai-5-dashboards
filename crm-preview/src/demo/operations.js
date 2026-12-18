import { mutate, transaction } from './database.js'
import { identities, day } from './seed.js'
import { booking, metrics, pay, settle } from './booking.js'
import { inventory, move } from './inventory.js'

const readTables = {
  resolve_public_catalog_shop_id: [],
  get_shop_staff_counts: ['shops', 'staff_members'],
  get_public_staff_directory: ['staff_members'],
  get_current_customer_profile: ['customers'],
  get_current_customer_orders: ['customers', 'store_orders', 'store_order_items'],
  get_current_customer_appointments: ['appointments', 'customers'],
  get_public_booking_availability: ['staff_members', 'staff_attendance', 'appointments', 'services'],
  get_public_store_tax_fee_configs: ['store_tax_fee_configs'],
  get_current_customer_saved_styles: ['saved_styles'],
  get_customer_live_metrics: ['customers', 'appointments', 'store_orders'],
}
export async function operation(name, p, epoch, role) {
  const read = readTables[name]
  if (read) return transaction(read, false, (t) => execute(name, t, p, null, role), epoch)
  return mutate(null, epoch, (t, touch) => {
    const key = p.p_request_id
    const previous = key && t.requests.find((r) => r.key === key)
    if (previous) {
      if (name !== previous.name || JSON.stringify(p) !== previous.args)
        throw Error('This request was already used for another change.')
      return previous.result
    }
    const result = execute(name, t, p, touch, role)
    if (key) {
      t.requests.push({ key, name, args: JSON.stringify(p), result: structuredClone(result) })
      touch('requests')
    }
    return result
  })
}

function execute(name, t, p, touch, role) {
  const now = new Date().toISOString()
  const customer = t.customers?.find((c) => c.auth_user_id === identities.public)
  const profile = t.profiles?.find((r) => r.id === identities[role])
  const shop = p.p_shop_id || 1
  const appointment = () => {
    const row = t.appointments.find((a) => a.id === p.p_appointment_id)
    if (!row) throw Error('Appointment not found.')
    return row
  }
  switch (name) {
    case 'resolve_public_catalog_shop_id':
      return 1
    case 'demo_account': {
      const existing = t.profiles.find((r) => r.id === p.userId)
      const account = existing || { id: crypto.randomUUID(), created_at: now }
      Object.assign(account, {
        role: p.role,
        shop_id: p.shopId,
        full_name: p.fullName,
        user_name: p.userName || p.email,
        phone_number: p.phone,
        email: p.email,
        is_active: true,
      })
      if (!existing) t.profiles.push(account)
      touch('profiles')
      let staffId = null
      if (p.role === 'STAFF') {
        const old = t.staff_members.find((r) => r.id === p.staffId || r.profile_user_id === account.id)
        const row = old || {
          id: crypto.randomUUID(),
          created_at: now,
          available: true,
          working_start: p.workingStart || '09:00',
          working_end: p.workingEnd || '21:00',
          role: p.designation || 'Stylist',
          photo: p.photo,
          specialties: p.specialties || [],
          staff_type: 'REGULAR_STAFF',
          credit_revision: 0,
          credits: 0,
        }
        Object.assign(row, {
          shop_id: p.shopId,
          name: p.fullName,
          email: p.email,
          phone_number: p.phone,
          profile_user_id: account.id,
          user_name: account.user_name,
        })
        if (!old) t.staff_members.push(row)
        staffId = row.id
        touch('staff_members')
      }
      return { id: account.id, userId: account.id, staffId, userName: account.user_name, phone: p.phone }
    }
    case 'get_shop_staff_counts':
      return t.shops.map((s) => ({
        shop_id: s.id,
        staff_count: t.staff_members.filter((r) => r.shop_id === s.id).length,
      }))
    case 'get_public_staff_directory':
      return t.staff_members.filter((s) => s.shop_id === shop)
    case 'get_public_store_tax_fee_configs':
      return t.store_tax_fee_configs.filter((x) => !x.shop_id || x.shop_id === 1)
    case 'get_current_customer_profile':
      return role === 'public' ? customer : null
    case 'get_current_customer_appointments':
      return t.appointments.filter((r) => r.customer_id === customer.id)
    case 'get_customer_live_metrics':
      return [...metrics(t).values()]
    case 'get_public_booking_availability':
      return booking(t, p, touch, false)
    case 'create_public_staff_appointment':
      return booking(t, p, touch, true)
    case 'cancel_current_customer_appointment': {
      const a = appointment()
      if (a.customer_id !== customer.id || a.status !== 'scheduled' || a.paid_amount)
        throw Error('This booking cannot be cancelled.')
      a.status = 'cancelled'
      touch('appointments')
      return true
    }
    case 'record_appointment_payment':
      return pay(t, appointment(), p, touch)
    case 'settle_customer_pending_balance':
      return settle(t, p, touch)
    case 'adjust_appointment_final_price': {
      const a = appointment()
      if (a.shop_id !== shop || a.total !== p.p_expected_total || p.p_final_total < a.paid_amount)
        throw Error('Review the current appointment price.')
      a.original_total ??= a.total
      a.total = p.p_final_total
      a.price_adjustment_reason = p.p_reason
      a.payment_status = a.total === a.paid_amount ? 'completed' : a.paid_amount ? 'partial' : 'pending'
      touch('appointments')
      return { ...a, appointment_id: a.id }
    }
    case 'reconcile_appointment_payment': {
      const a = appointment()
      const receipts = t.tally_items.filter(
        (b) =>
          p.p_receipt_ids.includes(b.id) &&
          b.shop_id === a.shop_id &&
          b.payment_status === 'completed' &&
          (!b.appointment_id || b.appointment_id === a.id),
      )
      const paid = receipts.reduce((n, b) => n + b.total_cost, 0)
      if (paid > a.total || receipts.length !== p.p_receipt_ids.length)
        throw Error('Check selected receipts.')
      receipts.forEach((b) => (b.appointment_id = a.id))
      a.payment_reconciliation_required = false
      a.paid_amount = paid
      a.payment_status = paid === a.total ? 'completed' : paid ? 'partial' : 'pending'
      touch('appointments', 'tally_items')
      return { ...a, appointment_id: a.id }
    }
    case 'get_current_customer_orders':
      return t.store_orders
        .filter((o) => o.customer_id === customer.id)
        .map((o) => ({ ...o, items: t.store_order_items.filter((i) => i.order_id === o.id) }))
        .reverse()
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    case 'create_public_store_order': {
      if (!p.p_items.length) throw Error('Cart is empty.')
      const order_id = crypto.randomUUID()
      let subtotal = 0
      for (const line of p.p_items) {
        const product = t.store_products.find(
          (s) => s.id === line.product_id && s.shop_id === 1 && s.status === 'active',
        )
        if (
          !product ||
          !Number.isSafeInteger(line.quantity) ||
          line.quantity < 1 ||
          line.quantity > product.stock
        )
          throw Error('Review product availability.')
        subtotal += product.price * line.quantity
        stock(t, product, -line.quantity, touch)
        t.store_order_items.push({
          ...line,
          id: crypto.randomUUID(),
          order_id,
          shop_id: 1,
          product_name: product.name,
          product_image: product.image,
          price: product.price,
        })
      }
      const charges = t.store_tax_fee_configs.filter(
        (c) => c.is_active && (!c.shop_id || c.shop_id === 1) && c.applies_to !== 'delivery',
      )
      const amount = (kind) =>
        charges
          .filter((c) => c.type === kind)
          .reduce(
            (n, c) =>
              n + Math.round(Number(c.rate) * (kind === 'tax_percentage' ? subtotal : 100)) / 100,
            0,
          )
      const tax_amount = amount('tax_percentage'),
        fee_amount = amount('fixed_fee')
      const order = {
        id: order_id,
        order_id,
        order_number: 'DEMO-' + (1001 + t.store_orders.length),
        customer_id: customer.id,
        customer_name: p.p_customer_name,
        customer_phone: p.p_customer_phone,
        delivery_type: 'pickup',
        payment_method: p.p_payment_method,
        payment_status: 'pending',
        order_status: 'pending',
        subtotal_amount: subtotal,
        tax_amount,
        fee_amount,
        total_amount: subtotal + tax_amount + fee_amount,
        shop_id: 1,
        notes: p.p_notes,
        created_at: now,
        inventory_deducted_at: now,
      }
      t.store_orders.push(order)
      touch('store_orders', 'store_order_items')
      return order
    }
    case 'cancel_current_customer_order':
    case 'set_store_order_status': {
      const order = t.store_orders.find((o) => o.id === p.p_order_id)
      const cancel = name === 'cancel_current_customer_order'
      if (
        !order ||
        ['completed', 'cancelled'].includes(order.order_status) ||
        (cancel && order.customer_id !== customer.id)
      )
        throw Error('Order can no longer be changed.')
      order.order_status = cancel ? 'cancelled' : p.p_status
      if (order.order_status === 'cancelled' && order.inventory_deducted_at) {
        for (const item of t.store_order_items.filter((i) => i.order_id === order.id))
          stock(
            t,
            t.store_products.find((s) => s.id === item.product_id),
            item.quantity,
            touch,
          )
        order.inventory_deducted_at = null
      }
      if (order.order_status === 'completed') {
        order.payment_status = 'completed'
        order.payment_collected_at = now
      }
      touch('store_orders')
      return cancel ? true : order
    }
    case 'publish_store_product_from_inventory_with_images': {
      const item = t.inventory_items.find((i) => i.id === p.p_inventory_item_id && i.shop_id === shop)
      if (!item || item.stock < p.p_stock) throw Error('Insufficient stock.')
      const product = {
        ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k.slice(2), v])),
        id: crypto.randomUUID(),
        created_at: now,
      }
      t.store_products.push(product)
      touch('store_products')
      return product
    }
    case 'inventory_operation':
    case 'finish_inventory_in_use_units':
      return inventory(t, p, touch)
    case 'get_current_customer_saved_styles':
      return t.saved_styles
    case 'toggle_current_customer_saved_style': {
      const i = t.saved_styles.findIndex((s) => s.style_id === p.p_style_id)
      if (i >= 0) t.saved_styles.splice(i, 1)
      else t.saved_styles.push({ style_id: p.p_style_id, shop_id: shop })
      touch('saved_styles')
      return i < 0
    }
    case 'upsert_current_customer_profile':
    case 'set_current_customer_photo':
      touch('customers')
      return Object.assign(
        customer,
        p.p_url
          ? { photo_url: p.p_url }
          : { name: p.p_name, phone: p.p_phone, gender: p.p_gender, dob: p.p_dob },
      )
    case 'save_current_shop_settings': {
      const s = t.shops.find((r) => r.id === shop)
      Object.assign(s, {
        shop_name: p.p_shop_name,
        phone_number: p.p_phone_number,
        email: p.p_email,
        address: p.p_address,
        updated_at: now,
      })
      touch('shops')
      return { ...s, shop_id: shop }
    }
    case 'save_own_profile_settings':
    case 'save_own_profile_photo': {
      Object.assign(
        profile,
        name.endsWith('photo')
          ? { photo_url: p.p_photo_url }
          : { full_name: p.p_full_name, phone_number: p.p_phone_number, gender: p.p_gender },
        { updated_at: now },
      )
      touch('profiles')
      return { ...profile, profile_id: profile.id }
    }
    case 'reorder_homepage_collection':
    case 'reset_homepage_collection': {
      const key = {
        hero: 'hero_banners',
        promotions: 'homepage_promotional_banners',
        spaces: 'homepage_salon_spaces',
      }[p.p_kind]
      t[key] = (p.p_items || p.p_ids.map((id) => t[key].find((r) => r.id === id))).map((r, i) => ({
        ...r,
        id: r.id || crypto.randomUUID(),
        display_order: i,
      }))
      touch(key)
      return t[key]
    }
    case 'settle_payment_tally_month':
    case 'record_staff_credit': {
      const s = t.staff_members.find((s) => s.id === p.p_staff_id && s.shop_id === shop)
      if (
        !s ||
        Number(s.credit_revision || 0) !== (p.p_expected_revision ?? p.p_expected_credit_revision)
      )
        throw Error('Refresh the staff balance.')
      const settlement = name === 'settle_payment_tally_month'
      if (settlement) {
        const month = p.p_settlement_month
        const expenses = t.staff_expenses.filter(
          (e) =>
            e.staff_id === s.id &&
            (e.deferred_to_month || e.expense_date).slice(0, 7) === month.slice(0, 7),
        )
        if (expenses.reduce((sum, e) => sum + Number(e.amount), 0) !== p.p_expected_expense_amount)
          throw Error('Check the expense total.')
        if (p.p_carry_expenses) {
          const next = new Date(month)
          next.setUTCMonth(next.getUTCMonth() + 1)
          expenses.forEach((e) => (e.deferred_to_month = next.toISOString().slice(0, 10)))
          touch('staff_expenses')
        }
      }
      const change = settlement
        ? p.p_carry_loan
          ? 0
          : -p.p_loan_amount
        : p.p_action === 'grant'
          ? p.p_amount
          : p.p_action === 'remove'
            ? -s.credits
            : -p.p_amount
      s.credits = Number(s.credits || 0) + change
      if (!Number.isFinite(s.credits) || s.credits < 0) throw Error('Check the loan amount.')
      s.credit_revision = Number(s.credit_revision || 0) + 1
      if (change)
        (s.credit_history ??= []).unshift({
          ...p.p_details,
          id: crypto.randomUUID(),
          type: p.p_action || 'settle',
          date: now,
          amount: Math.abs(change),
          balanceAfter: s.credits,
        })
      touch('staff_members')
      return { ...s, request_id: p.p_request_id }
    }
    case 'export_branch_financial_year_backup':
    case 'export_financial_year_backup': {
      const tables = {}
      for (const key of [
        'tally_items',
        'operational_expenses',
        'appointments',
        'store_orders',
        'staff_expenses',
        'purchases',
      ]) {
        tables[key] = t[key].filter((r) => {
          const d =
            r.entry_date || r.appointment_date || r.expense_date || r.purchase_date || r.created_at
          return (
            (!p.p_shop_id || r.shop_id === shop) &&
            d >= p.p_fiscal_year_start + '-04-01' &&
            d < Number(p.p_fiscal_year_start) + 1 + '-04-01'
          )
        })
      }
      return { demo: true, tables, generatedAt: now }
    }
    case 'acknowledge_financial_year_backup':
      t.backups ??= []
      t.backups.push({ ...p, created_at: now })
      touch('backups')
      return true
    default:
      throw Error('Unsupported demo operation: ' + name)
  }
}
function stock(t, product, delta, touch) {
  const item = t.inventory_items.find((i) => i.id === product.inventory_item_id)
  if (item) move(t, item, delta, 'store', touch)
  else product.stock += delta
  touch('store_products')
}
