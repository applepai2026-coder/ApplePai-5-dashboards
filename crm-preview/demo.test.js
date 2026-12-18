import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { ready, reset, subscribe } from './src/demo/database.js'
import { createDemoClient } from './src/demo/client.js'
import { day } from './src/demo/seed.js'

async function ok(result) {
  const { data, error } = await result
  if (error) throw error
  return data
}
test('Browser-local salon demo', async (t) => {
  const epoch = await ready()
  const [client, admin, manager, staff] = ['public', 'admin', 'manager', 'staff'].map((r) =>
    createDemoClient(r, epoch),
  )
  const rpc = (c, name, p) => ok(c.rpc(name, p))
  const counts = { shops: 3, staff_members: 18, appointments: 1200, customers: 500 }
  await t.test('seed, automatic identities and assignment scope', async () => {
    for (const [k, n] of Object.entries(counts)) assert.equal((await ok(admin.from(k))).length, n)
    for (const [i, c] of [admin, manager, staff].entries()) {
      const { user } = await ok(c.auth.getUser())
      const profile = await ok(c.from('profiles').eq('id', user.id).single())
      assert.equal(profile.role, ['ADMIN', 'MANAGER', 'STAFF'][i])
      if (i === 1) assert.equal((await ok(c.from('shops').eq('manager_id', user.id).single())).id, 1)
      if (i === 2)
        assert.equal(
          (await ok(c.from('staff_members').eq('profile_user_id', user.id).single())).shop_id,
          1,
        )
    }
    const { session } = await ok(client.auth.getSession())
    assert.equal((await rpc(client, 'get_current_customer_profile')).auth_user_id, session.user.id)
    const query = admin.from('appointments').select('*', { count: 'exact' }).order('id')
    assert.equal((await query.range(0, 499)).count, 1200)
    assert.equal((await ok(query.range(1000, 1499))).length, 200)
  })
  await t.test('catalog and completed store sales are available per branch', async () => {
    for (const shop of [1, 2, 3]) {
      const menu = await ok(admin.from('services').eq('shop_id', shop))
      assert.equal(menu.length, 60)
      assert.equal(menu.filter(s => ['MALE', 'FEMALE'].includes(s.gender_applicable)).length, 60)
      assert.equal((await ok(admin.from('store_products').eq('shop_id', shop))).length, 80)
      const sales = await ok(admin.from('store_orders').eq('shop_id', shop).eq('payment_status', 'completed'))
      assert.ok(sales.some(s => s.total_amount > 0))
    }
  })
  await t.test('cancellation frees the slot and an absence blocks it again', async () => {
    const date = day(4)
    const args = { p_service_ids: [1], p_appointment_date: date }
    const available = async () => (await rpc(client, 'get_public_booking_availability', args)).staff[0]
    const stylist = await available()
    const request = {...args, p_staff_member_id: stylist.id, p_appointment_time: '11:00'}
    const id = await rpc(client, 'create_public_staff_appointment', request)
    await rpc(client, 'cancel_current_customer_appointment', {p_appointment_id: id})
    assert.ok((await available()).slots.find(s => s.time === '11:00').available)
    await ok(manager.from('staff_attendance').insert({staff_id: stylist.id, date, shop_id: 1, status: 'ABSENT'}))
    assert.equal((await available()).is_absent, true)
    await assert.rejects(rpc(client, 'create_public_staff_appointment', request))
  })
  await t.test('branch inventory transfers and staff credit use saved versions', async () => {
    const first = await ok(manager.from('inventory_items').eq('shop_id', 1).limit(1).single())
    const second = await ok(admin.from('inventory_items').eq('shop_id', 2).eq('name', first.name).single())
    await rpc(admin, 'inventory_operation', {
      p_shop_id: 1, p_action: 'transfer', p_request_id: 'supplies',
      p_payload: {targetShopId: 2, lines: [{itemId: first.id, quantity: 2}]},
    })
    const stock = async item => (await ok(admin.from('inventory_items').eq('id', item.id).single())).stock
    assert.equal(await stock(first), first.stock - 2)
    assert.equal(await stock(second), second.stock + 2)
    const member = await ok(staff.from('staff_members').eq('shop_id', 1).limit(1).single())
    const grant = {p_shop_id:1, p_staff_id:member.id, p_expected_revision:0, p_action:'grant', p_amount:500}
    assert.equal((await rpc(admin,'record_staff_credit',grant)).credits,500)
    await assert.rejects(rpc(admin,'record_staff_credit',grant))
    assert.equal((await rpc(admin,'record_staff_credit',{...grant, p_action:'remove', p_amount:0, p_expected_revision:1})).credits,0)
  })
  const args = { p_service_ids: [1], p_appointment_date: day(3) }
  const {
    staff: [stylist],
  } = await rpc(client, 'get_public_booking_availability', args)
  const booking = { ...args, p_staff_member_id: stylist.id, p_appointment_time: '11:00' }
  let id
  await t.test('one winner for competing bookings, manager refresh and staff completion', async () => {
    let changes = 0
    const watch = manager
      .channel('test')
      .on('postgres_changes', { table: 'appointments' }, () => changes++)
      .subscribe()
    const pair = await Promise.all([
      client.rpc('create_public_staff_appointment', booking),
      client.rpc('create_public_staff_appointment', booking),
    ])
    assert.equal(pair.filter((r) => r.error).length, 1)
    id = pair.find((r) => !r.error).data
    assert.equal(changes, 1)
    const row = await ok(manager.from('appointments').eq('id', id).single())
    assert.equal(row.status, 'scheduled')
    assert.equal(row.staff_member_id, stylist.id)
    await ok(staff.from('appointments').update({ status: 'completed' }).eq('id', id).single())
    assert.equal(
      (await rpc(client, 'get_current_customer_appointments')).find((a) => a.id === id).status,
      'completed',
    )
    watch.unsubscribe()
  })
  await t.test('partial, duplicate, conflicting and final payments flow to revenue', async () => {
    const payment = {
      p_appointment_id: id,
      p_expected_paid: 0,
      p_amount: 100,
      p_method: 'cash',
      p_request_id: 'payment-1',
    }
    const pay = (x) => rpc(manager, 'record_appointment_payment', { ...payment, ...x })
    assert.equal((await pay()).payment_status, 'partial')
    await pay()
    await assert.rejects(pay({ p_request_id: 'stale' }))
    await assert.rejects(pay({ p_request_id: 'excess', p_expected_paid: 100 }))
    assert.equal(
      (await pay({ p_request_id: 'payment-2', p_amount: 80, p_expected_paid: 100 })).payment_status,
      'completed',
    )
    const receipts = await ok(admin.from('tally_items').eq('appointment_id', id))
    assert.equal(receipts.length, 2)
    assert.equal(
      receipts.reduce((n, r) => n + r.total_cost, 0),
      180,
    )
  })
  await t.test('orders reserve stock, rollback errors and restore cancelled items', async () => {
    const product = await ok(client.from('store_products').limit(1).single())
    const stock = async () =>
      (await ok(manager.from('inventory_items').eq('id', product.inventory_item_id).single())).stock
    const line = { product_id: product.id, quantity: 2 }
    const order = (p_items) => rpc(client, 'create_public_store_order', { p_items })
    await assert.rejects(order([line, { ...line, quantity: 500 }]))
    assert.equal(await stock(), product.stock)
    const result = await order([line])
    assert.equal(await stock(), product.stock - 2)
    assert.equal((await rpc(client, 'get_current_customer_orders'))[0].items[0].quantity, 2)
    await rpc(client, 'cancel_current_customer_order', { p_order_id: result.id })
    assert.equal(await stock(), product.stock)
  })
  await t.test('fresh Staff punch, Manager approval and Admin records agree', async () => {
    const row = { shop_id: 1, staff_id: stylist.id, date: day(), status: 'PRESENT',
      punch_in_time: '09:10 AM', is_approved: false }
    const attendance = c => c.from('staff_attendance').eq('staff_id', stylist.id).eq('date', day())
    assert.equal((await ok(attendance(staff))).length, 0)
    await ok(staff.from('staff_attendance').upsert(row, { onConflict: 'staff_id,date' }))
    const pending = await ok(attendance(manager).single())
    assert.equal(pending.is_approved, false)
    await ok(manager.from('staff_attendance').update({is_approved:true}).eq('id', pending.id))
    for (const c of [staff, admin]) assert.equal((await ok(attendance(c).single())).is_approved, true)
  })
  await t.test('staff expense reaches the branch tally and fiscal export', async () => {
    const date = day()
    const expense = await ok(staff.from('staff_expenses').insert({
      staff_id:stylist.id, shop_id:1, category:'Travel', amount:175, expense_date:date,
    }).single())
    const read = (c, shop) => ok(c.from('staff_expenses').eq('shop_id',shop).eq('id',expense.id))
    assert.equal((await read(manager,1))[0].amount,175)
    assert.deepEqual(await read(admin,2),[])
    const backup = await rpc(admin,'export_branch_financial_year_backup',{
      p_shop_id:1, p_fiscal_year_start:Number(date.slice(0,4)) - Number(date.slice(5,7) < '04')
    })
    assert.ok(backup.tables.staff_expenses.some(e=>e.id===expense.id))
    for (const rows of Object.values(backup.tables)) assert.ok(rows.every(r=>r.shop_id===1))
    await ok(staff.from('staff_expenses').delete().eq('id',expense.id))
    assert.deepEqual(await read(manager,1),[])
  })
  await t.test('a successful pickup is paid once and cannot be cancelled', async () => {
    const product = await ok(client.from('store_products').eq('shop_id',1).limit(1).single())
    const order = await rpc(client,'create_public_store_order',{
      p_items:[{product_id:product.id,quantity:1}], p_payment_method:'cash'
    })
    const args = {p_order_id:order.id, p_status:'completed'}
    await rpc(manager,'set_store_order_status',args)
    await assert.rejects(rpc(manager,'set_store_order_status',args))
    await assert.rejects(rpc(client,'cancel_current_customer_order',args))
    const history = await rpc(client,'get_current_customer_orders')
    assert.equal(history.find(o=>o.id===order.id).payment_status,'completed')
    assert.equal((await ok(admin.from('store_products').eq('id',product.id).single())).stock,product.stock-1)
  })
  await t.test('CMS updates and saved styles are readable across sessions', async () => {
    const banners = async () => (await ok(client.from('hero_banners').order('display_order'))).map(b=>b.id)
    const original = await banners()
    await rpc(admin,'reorder_homepage_collection',{p_kind:'hero',p_ids:[...original].reverse()})
    assert.deepEqual(await banners(),[...original].reverse())
    const template = await ok(admin.from('homepage_reset_templates').eq('kind','hero').single())
    await rpc(admin,'reset_homepage_collection',{p_kind:'hero',p_items:template.items})
    assert.deepEqual(await banners(),original)
    const style = await ok(client.from('styles_showcase').limit(1).single())
    const toggle = () => rpc(client,'toggle_current_customer_saved_style',{p_shop_id:1,p_style_id:style.id})
    assert.equal(await toggle(),true)
    const fresh = createDemoClient('public', await ready())
    assert.equal((await rpc(fresh,'get_current_customer_saved_styles'))[0].style_id,style.id)
    assert.equal(await toggle(),false)
    assert.deepEqual(await rpc(fresh,'get_current_customer_saved_styles'),[])
  })
  await t.test('purchase stock, partial payment, rollback and open materials', async () => {
    const inv = (p_action,p_payload) => rpc(admin,'inventory_operation',{p_action,p_payload,p_shop_id:1})
    const {purchase} = await inv('purchase_create',{items:[{productName:'Trial serum',quantity:4,rate:100}]})
    const itemId = purchase.items[0].inventoryItemId
    const {purchase:paid} = await inv('purchase_pay',{purchaseId:purchase.id,amount:150,method:'cash'})
    assert.equal(paid.balance_amount,250)
    await assert.rejects(inv('purchase_pay',{purchaseId:purchase.id,amount:251}))
    assert.equal((await ok(manager.from('purchases').eq('id',purchase.id).single())).paid_amount,150)
    await inv('open',{itemId,quantity:2,station:'Chair 1'})
    const record = await ok(staff.from('inventory_in_use').eq('item_id',itemId).single())
    const finish = () => rpc(staff,'finish_inventory_in_use_units',{
      p_shop_id:1,p_record_id:record.id,p_quantity:1,p_expected_quantity:2
    })
    await finish()
    await assert.rejects(finish())
    assert.equal((await ok(manager.from('inventory_items').eq('id',itemId).single())).in_use_stock,1)
  })
  await t.test('protected demo identities survive deletion attempts and account changes stay local', async () => {
    const profile = await rpc(client,'get_current_customer_profile')
    await assert.rejects(ok(admin.from('customers').delete().eq('id',profile.id)))
    await assert.rejects(ok(admin.from('staff_members').delete().eq('id',stylist.id)))
    await assert.rejects(ok(admin.from('shops').delete().eq('id',1)))
    await rpc(client,'upsert_current_customer_profile',{
      p_name:'Sample Customer',p_phone:profile.phone,p_gender:profile.gender,p_dob:profile.dob,
    })
    assert.equal((await ok(manager.from('customers').eq('id',profile.id).single())).name,'Sample Customer')
    assert.ok((await client.auth.updateUser({})).error)
  })
  await t.test('customer changes, attendance and inventory survive a new client', async () => {
    const c = await ok(manager.from('customers').insert({ name: 'Test Visitor', shop_id: 1 }).single())
    await ok(admin.from('customers').update({ name: 'Updated' }).eq('id', c.id))
    const present = () =>
      staff
        .from('staff_attendance')
        .upsert(
          { staff_id: stylist.id, date: day(), status: 'PRESENT', shop_id: 1 },
          { onConflict: 'staff_id,date' },
        )
    await ok(present())
    await ok(present())
    assert.equal(
      (await ok(admin.from('staff_attendance').eq('staff_id', stylist.id).eq('date', day()))).length,
      1,
    )
    const { item } = await rpc(admin, 'inventory_operation', {
      p_action: 'create_item',
      p_shop_id: 1,
      p_payload: { name: 'Demo', stock: 10 },
    })
    await rpc(manager, 'inventory_operation', {
      p_action: 'open',
      p_shop_id: 1,
      p_payload: { itemId: item.id, quantity: 3 },
    })
    const fresh = createDemoClient('admin', await ready())
    assert.equal((await ok(fresh.from('inventory_items').eq('id', item.id).single())).stock, 7)
    assert.equal((await ok(fresh.from('customers').eq('id', c.id).single())).name, 'Updated')
  })
  await t.test('reset replaces only demo records and rejects writes from old frames', async () => {
    let change
    const off = subscribe((e) => (change = e))
    const next = await reset()
    off()
    assert.equal(change.reset, next)
    assert.notEqual(next, epoch)
    await assert.rejects(ok(admin.from('customers').insert({ name: 'Stale' })))
    const fresh = createDemoClient('admin', next)
    for (const [k, n] of Object.entries(counts)) assert.equal((await ok(fresh.from(k))).length, n)
    assert.equal((await ok(fresh.from('appointments').eq('id', id))).length, 0)
  })
})

test(
  'two independent connections broadcast committed edits and resets',
  { timeout: 12000 },
  async (t) => {
    // Separate module instances model the two frames. They share only IndexedDB
    // and the platform BroadcastChannel, never an in-memory listener registry.
    const channels = []
    const NativeChannel = globalThis.BroadcastChannel
    globalThis.window = {}
    globalThis.BroadcastChannel = class extends NativeChannel {
      constructor(name) {
        super(name)
        channels.push(this)
      }
    }
    window.BroadcastChannel = globalThis.BroadcastChannel
    t.after(() => {
      channels.forEach((c) => c.close())
      delete globalThis.window
      globalThis.BroadcastChannel = NativeChannel
    })
    const a = await import('./src/demo/database.js?tab=1')
    const b = await import('./src/demo/database.js?tab=2')
    const epoch = await a.ready()
    assert.equal(await b.ready(), epoch)
    const nextMessage = (key) =>
      new Promise((resolve) => {
        const off = b.subscribe((e) => {
          if (e[key]) {
            off()
            resolve(e[key])
          }
        })
      })
    const notice = nextMessage('tables')
    await a.mutate(['customers'], epoch, (tables, touch) => {
      tables.customers[0].name = 'Updated across tabs'
      touch('customers')
    })
    assert.deepEqual(await notice, ['customers'])
    assert.equal(
      await b.transaction(['customers'], false, (t) => t.customers[0].name, epoch),
      'Updated across tabs',
    )
    const resetNotice = nextMessage('reset')
    const fresh = await a.reset()
    assert.equal(await resetNotice, fresh)
    assert.equal(
      await b.transaction(['customers'], false, (t) => t.customers[0].name, fresh),
      'Meera Shah',
    )
  },
)
