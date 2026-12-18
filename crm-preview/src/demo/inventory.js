import { day } from './seed.js'
function quantity(n) {
  n = Number(n)
  if (!Number.isFinite(n) || n <= 0) throw Error('Enter a positive quantity.')
  return n
}
function checkVersion(expected, actual) {
  if (expected != null && expected !== (actual || 0))
    throw Error('Stock changed. Reload and review quantities.')
}
const columns = (obj) =>
  Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()), v]),
  )

export function move(t, item, amount, action, touch) {
  const before = item.stock
  const after = Number((before + amount).toFixed(3))
  if (!Number.isFinite(after) || after < 0) throw Error('Insufficient stock for ' + item.name)
  item.stock = after
  item.stock_version = (item.stock_version || 0) + 1
  item.updated_at = new Date().toISOString()
  t.inventory_stock_ledger.push({
    id: crypto.randomUUID(),
    item_id: item.id,
    item_name: item.name,
    shop_id: item.shop_id,
    unit: item.unit,
    available_before: before,
    available_after: after,
    action,
    created_at: item.updated_at,
  })
  for (const product of t.store_products.filter((p) => p.inventory_item_id === item.id)) {
    product.stock = after
    if (product.status === 'out_of_stock' || product.status === 'active')
      product.status = after ? 'active' : 'out_of_stock'
    touch('store_products')
  }
  touch('inventory_items', 'inventory_stock_ledger')
}

export function inventory(t, p, touch) {
  const action = p.p_action || 'finish_units',
    shop_id = p.p_shop_id
  const x = p.p_payload || {
    recordId: p.p_record_id,
    quantity: p.p_quantity,
    expectedQuantity: p.p_expected_quantity,
  }
  const now = new Date().toISOString()
  const find = (key) => {
    const row = t.inventory_items.find((r) => r.shop_id === shop_id && r.id === key && !r.is_archived)
    if (!row) throw Error('Select an active inventory item.')
    return row
  }
  function create(data, branch = shop_id) {
    const item = {
      ...data,
      id: crypto.randomUUID(),
      shop_id: branch,
      stock: 0,
      in_use_stock: 0,
      stock_version: 0,
      is_archived: false,
      stock_review_required: false,
      created_at: now,
      updated_at: now,
    }
    t.inventory_items.push(item)
    touch('inventory_items')
    return item
  }
  if (action.startsWith('purchase_') || action === 'review_purchase') {
    const purchase =
      action === 'purchase_create'
        ? {
            id: crypto.randomUUID(),
            shop_id,
            created_at: now,
            stock_version: 0,
            items: [],
            paid_amount: 0,
            payment_history: [],
            is_archived: false,
            stock_review_required: false,
          }
        : t.purchases.find((r) => r.shop_id === shop_id && r.id === x.purchaseId && !r.is_archived)
    if (!purchase) throw Error('Purchase not found.')
    checkVersion(x.expectedVersion, purchase.stock_version)
    const deltas = new Map()
    function adjust(lines, direction) {
      for (const line of lines) {
        if (!line.inventoryItemId && direction > 0) {
          const match = t.inventory_items.find(
            (r) => r.shop_id === shop_id && r.name === line.productName && !r.is_archived,
          )
          line.inventoryItemId = (
            match || create({ name: line.productName, cost: line.rate, unit: line.unit || 'pcs' })
          ).id
        }
        if (line.inventoryItemId)
          deltas.set(
            line.inventoryItemId,
            (deltas.get(line.inventoryItemId) || 0) + direction * quantity(line.quantity),
          )
      }
    }
    if (action === 'purchase_create') t.purchases.push(purchase)
    if (action === 'purchase_pay') {
      purchase.paid_amount += quantity(x.amount)
      purchase.payment_history.push({
        id: crypto.randomUUID(),
        amount: x.amount,
        date: day(),
        method: x.method,
        notes: x.note,
      })
    } else if (action === 'review_purchase') {
      if (!x.alreadyReceived) adjust(purchase.items, 1)
      purchase.stock_review_required = false
    } else {
      if (x.items || action === 'purchase_archive') adjust(purchase.items, -1)
      if (action === 'purchase_archive') purchase.is_archived = true
      else {
        Object.assign(purchase, columns(x))
        if (x.items) adjust(purchase.items, 1)
      }
    }
    for (const [key, n] of deltas) if (n) move(t, find(key), n, action, touch)
    purchase.total_amount = purchase.items.reduce(
      (sum, i) => sum + Number(i.amount ?? i.rate * i.quantity),
      0,
    )
    purchase.balance_amount = purchase.total_amount - purchase.paid_amount
    if (purchase.balance_amount < 0) throw Error('Payment exceeds the purchase amount.')
    purchase.payment_status =
      purchase.balance_amount === 0 ? 'Paid' : purchase.paid_amount ? 'Partially Paid' : 'Pending'
    purchase.stock_version++
    purchase.updated_at = now
    touch('purchases')
    return { purchase }
  }
  if (action === 'transfer') {
    if (x.targetShopId === shop_id || !t.shops.some((s) => s.id === x.targetShopId))
      throw Error('Choose another branch.')
    for (const line of x.lines) {
      const item = find(line.itemId)
      const target =
        t.inventory_items.find(
          (r) => r.shop_id === x.targetShopId && !r.is_archived && r.name === item.name,
        ) || create(item, x.targetShopId)
      move(t, item, -quantity(line.quantity), action, touch)
      move(t, target, Number(line.quantity), action, touch)
    }
    return { success: true }
  }
  if (action === 'usage' || action === 'review_usage') {
    const a = t.appointments.find((r) => r.id === x.appointmentId && r.shop_id === shop_id)
    if (!a) throw Error('Appointment not found.')
    checkVersion(x.expectedVersion, a.materials_revision)
    const adjust = (line, direction) => {
      const item = find(line.materialId || line.itemId)
      const n = quantity(line.quantity) * direction
      if (line.source === 'in_use') {
        if (item.in_use_stock + n < 0) throw Error('Insufficient open stock.')
        let remaining = -n
        const batches = t.inventory_in_use.filter((b) => b.item_id === item.id && !b.closed_at)
        if (n > 0 && !batches.length)
          t.inventory_in_use.push({
            id: crypto.randomUUID(),
            shop_id,
            item_id: item.id,
            quantity: n,
            opened_date: day(),
          })
        for (const b of batches) {
          const take = Math.min(remaining, b.quantity)
          b.quantity -= take
          remaining -= take
          if (!b.quantity) b.closed_at = now
        }
        item.in_use_stock += n
        touch('inventory_in_use')
        move(t, item, 0, action, touch)
      } else move(t, item, n, action, touch)
      return {
        ...line,
        id: crypto.randomUUID(),
        appointmentId: a.id,
        materialId: item.id,
        materialName: item.name,
        category: item.category,
        unit: item.unit,
        unitCost: item.cost,
        totalCost: item.cost * line.quantity,
        recordedAt: now,
      }
    }
    for (const line of a.materials_used || []) adjust(line, 1)
    a.materials_used = x.items.map((line) => adjust(line, -1))
    a.materials_revision = (a.materials_revision || 0) + 1
    a.materials_review_required = false
    touch('appointments')
    return { materials: a.materials_used }
  }
  const batch = x.recordId && t.inventory_in_use.find((b) => b.id === x.recordId && !b.closed_at)
  const item = action === 'create_item' ? create(columns(x)) : find(x.itemId || batch?.item_id)
  checkVersion(x.expectedVersion, item.stock_version)
  if (action === 'open') {
    const n = quantity(x.quantity)
    move(t, item, -n, action, touch)
    item.in_use_stock += n
    t.inventory_in_use.push({
      id: crypto.randomUUID(),
      shop_id,
      item_id: item.id,
      assigned_station: x.station,
      quantity: n,
      opened_date: day(),
      notes: x.note,
    })
    touch('inventory_in_use')
  } else if (batch) {
    const n = quantity(x.quantity)
    if (batch.quantity < n || batch.quantity !== x.expectedQuantity)
      throw Error('Open quantity changed.')
    batch.quantity -= n
    item.in_use_stock -= n
    if (!batch.quantity) batch.closed_at = now
    move(t, item, action === 'return' ? n : 0, action, touch)
    touch('inventory_in_use')
  } else if (action === 'archive_item') {
    if (item.in_use_stock) throw Error('Close open batches before archiving.')
    item.is_archived = true
    touch('inventory_items')
  } else if (['create_item', 'edit_item', 'review_item'].includes(action)) {
    const { stock, ...fields } = columns(x)
    Object.assign(item, fields, { stock_review_required: false })
    move(t, item, Number(stock ?? item.stock) - item.stock, action, touch)
  } else throw Error('Unknown inventory action.')
  return { item }
}
