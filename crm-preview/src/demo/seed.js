// IDs stay stable on reset so links and role-specific assignments remain meaningful.
export const id = (n) => 'aad00000-1000-4000-8000-' + String(n).padStart(12, '0')
export const identities = { admin: id(1), manager: id(2), staff: id(10), public: id(5) }
export const india = (offset = 0, now = Date.now()) =>
  new Date(now + 19800000 + offset * 86400000).toISOString()
export const day = (offset = 0, now = Date.now()) => india(offset, now).slice(0, 10)
const stylists = [
  'Priyanka Patil',
  'Rahul Sharma',
  'Diya Rao',
  'Arjun Kadam',
  'Ira Shah',
  'Vikram Joshi',
  'Deepak Verma',
  'Sneha Jain',
  'Ananya Roy',
  'Aarav Gupta',
  'Riya Shetty',
  'Manish Das',
  'Kabir Rao',
  'Pooja Naik',
  'Neha Patil',
  'Kiran Kaur',
  'Tanvi Desai',
  'Akash Sen',
]
const names =
  'Meera Aarav Anika Kunal Diya Arjun Kavya Aman Priya Rohan Zara Dev Sakshi Aditya Aisha Nikhil Swara Neil Tara Yash Nisha Jay Kiara Samir Anya'.split(
    ' ',
  )
const family =
  'Shah Nair Patel Iyer Desai Kapoor Joshi Bhat Singh Das Jain Reddy Rao Shetty Mehta Kulkarni Roy Verma Pawar Kumar'.split(
    ' ',
  )
const menu = [
  [
    'Hair Cut',
    "Men's Dry Haircut",
    "Women's Haircut",
    'Cut & Wash',
    'Fringe Trim',
    'Layer Cut',
    'Kids Cut',
  ],
  [
    'Hair Spa',
    'Keratin Ritual',
    'Scalp Detox',
    'Hydrating Spa',
    'Deep Conditioning',
    'Bond Repair',
    'Head Massage',
  ],
  [
    'Hair Color',
    'Root Touch Up',
    'Global Colour',
    'Highlights',
    'Balayage',
    'Gloss Treatment',
    'Grey Blending',
  ],
  ['Styling', 'Blow Dry', 'Beach Waves', 'Curls', 'Straightening', 'Braided Style', 'Event Styling'],
  [
    'Skin Care',
    'Clean Up',
    'Gold Facial',
    'Vitamin C Facial',
    'Oxygen Facial',
    'Hydra Facial',
    'De-tan',
  ],
  [
    'Beard',
    'Beard Trim',
    'Classic Shave',
    'Beard Sculpt',
    'Hot Towel Shave',
    'Beard Colour',
    'Beard Spa',
  ],
  [
    'Nails',
    'Classic Manicure',
    'Spa Pedicure',
    'Gel Polish',
    'Nail Art',
    'French Tips',
    'Polish Removal',
  ],
  ['Waxing', 'Full Arms', 'Half Arms', 'Full Legs', 'Half Legs', 'Underarms', 'Back Wax'],
  ['Makeup', 'Day Makeup', 'Party Makeup', 'Bridal Trial', 'HD Makeup', 'Eye Makeup', 'Saree Draping'],
  ['Threading', 'Eyebrows', 'Upper Lip', 'Chin', 'Forehead', 'Full Face', 'Side Locks'],
]
const products = [
  'Repair Shampoo',
  'Leave-in Conditioner',
  'Keratin Mask',
  'Hair Serum',
  'Scalp Tonic',
  'Sea Salt Spray',
  'Styling Wax',
  'Curl Cream',
  'Beard Oil',
  'Matte Clay',
  'Volume Mousse',
  'Hair Oil',
  'Face Wash',
  'Hydrating Gel',
  'Sunscreen',
  'Toner',
  'Cuticle Oil',
  'Hand Cream',
  'Body Butter',
  'Cleansing Balm',
]
const stamp = (date, time = '10:00') => new Date(date + 'T' + time + ':00+05:30').toISOString()
export function seed(now = Date.now()) {
  const date = (n) => day(n, now)
  const created_at = stamp(date(-365))
  const tables = Object.fromEntries(
    'profiles shops staff_members staff_attendance services store_products inventory_items customers appointments tally_items operational_expenses styles_showcase hero_banners homepage_promotional_banners homepage_salon_spaces homepage_reset_templates store_orders store_order_items staff_expenses inventory_in_use inventory_stock_ledger purchases saved_styles public_notifications requests'
      .split(' ')
      .map((k) => [k, []]),
  )
  const t = tables
  t.app_settings = [{ singleton: true, public_catalog_shop_id: 1 }]
  t.store_tax_fee_configs = []
  const profile = (key, role, shop_id, full_name) => {
    const email = role.toLowerCase() + key + '@example.invalid'
    const row = {
      id: id(key),
      role,
      shop_id,
      full_name,
      email,
      user_name: full_name,
      phone_number: String(7000000000 + key),
      is_active: true,
      first_login: false,
      created_at,
    }
    t.profiles.push(row)
    return row
  }
  profile(1, 'ADMIN', 1, 'Ananya Mehta')
  for (let i = 0; i < 500; i++)
    t.customers.push({
      id: id(30000 + i),
      shop_id: 1 + (i % 3),
      name: names[i % 25] + ' ' + family[Math.floor(i / 25)],
      gender: i % 2 ? 'male' : 'female',
      phone: String(9000000000 + i),
      email: 'guest' + i + '@example.invalid',
      auth_user_id: i === 0 ? identities.public : null,
      created_at,
    })
  for (let shop_id = 1; shop_id <= 3; shop_id++) {
    const branch = ['Bandra', 'Andheri', 'Juhu'][shop_id - 1]
    const manager = profile(
      shop_id + 1,
      'MANAGER',
      shop_id,
      ['Sahil Desai', 'Naina Jain', 'Aditi Sharma'][shop_id - 1],
    )
    t.shops.push({
      id: shop_id,
      shop_name: 'ApplePai · ' + branch,
      manager_id: manager.id,
      manager_name: manager.full_name,
      manager_email: manager.email,
      manager_phone: manager.phone_number,
      owner_name: 'Ananya Mehta',
      phone_number: manager.phone_number,
      email: manager.email,
      address: branch + ' West, Mumbai',
      opening_hours: '09:00 - 21:00',
      is_available: true,
      created_at,
      updated_at: created_at,
    })
    for (let j = 0; j < 6; j++) {
      const i = (shop_id - 1) * 6 + j
      const user = profile(10 + i, 'STAFF', shop_id, stylists[i])
      const staff = {
        id: id(100 + i),
        shop_id,
        name: user.full_name,
        role: [
          'Senior Stylist',
          'Barber',
          'Colourist',
          'Hair Stylist',
          'Beauty Therapist',
          'Nail Artist',
        ][j],
        profile_user_id: user.id,
        staff_type: 'REGULAR_STAFF',
        working_start: '09:00',
        working_end: '21:00',
        available: true,
        phone_number: user.phone_number,
        email: user.email,
        rating: 4.9 - j * 0.1,
        credit_revision: 0,
        credits: 0,
        credit_history: [],
        specialties: ['Hair Cut', 'Styling'],
        created_at,
      }
      t.staff_members.push(staff)
      for (let n = -29; n <= 0; n++)
        // Keep today's shift open for the interactive Staff punch-in demo.
        if (n === 0 ? user.id !== identities.staff : (n + j + 35) % 7)
          t.staff_attendance.push({
            id: crypto.randomUUID(),
            shop_id,
            shop_name: t.shops.at(-1).shop_name,
            staff_id: staff.id,
            staff_name: staff.name,
            date: date(n),
            status: 'PRESENT',
            is_approved: true,
            punch_in_time: '09:0' + j + ' AM',
            created_at: stamp(date(n)),
          })
    }
    menu.forEach(([category, ...list], g) =>
      list.forEach((service_name, j) => {
        const i = g * 6 + j
        t.services.push({
          id: (shop_id - 1) * 60 + i + 1,
          shop_id,
          category,
          service_name,
          total_price: [180, 650, 990, 350, 500, 120, 400, 240, 1100, 70][g] + j * 50,
          duration_minutes: [30, 60, 90, 45, 60, 30, 45, 30, 90, 15][g],
          gender_applicable: g === 5 || (g !== 8 && j % 2 === 0) ? 'MALE' : 'FEMALE',
          price_type: 'fixed',
          photo_url: i % 2 ? '/studio.webp' : '/salon.webp',
          is_active: true,
          is_featured: j < 2,
          display_order: i,
          description: service_name + ' with a personal consultation.',
          created_at,
        })
      }),
    )
    for (let i = 0; i < 80; i++) {
      const key = shop_id * 1000 + i
      const brand = ['Aura', 'Velvet', 'Root & Bloom', 'Lumière'][Math.floor(i / 20)]
      const item = {
        id: id(10000 + key),
        shop_id,
        name: brand + ' ' + products[i % 20],
        brand,
        sku: 'AP-' + key,
        stock: 4 + ((i * 13) % 43),
        price: 220 + i * 15,
        cost: 120 + i * 8,
        unit: 'pcs',
        min_threshold: 6,
        category: i % 20 < 12 ? 'Hair Care' : 'Skin Care',
        image: '/crm-preview/product-' + (i % 4) + '.svg',
        description: 'Salon care · ' + (i % 2 ? 100 : 250) + ' ml',
        is_archived: false,
        in_use_stock: 0,
        stock_version: 0,
        stock_review_required: false,
        created_at,
        updated_at: created_at,
      }
      t.inventory_items.push(item)
      t.store_products.push({
        ...item,
        id: id(20000 + key),
        inventory_item_id: item.id,
        status: 'active',
        images: [item.image],
      })
    }
    for (let n = 0; n < 36; n++) {
      const customer = t.customers[n * 3 + shop_id - 1]
      const product = t.store_products[(shop_id - 1) * 80 + n]
      const when = n < 2 ? new Date(now - 60000).toISOString() : stamp(date(-10 * (n - 1)), '09:00')
      const paid = n !== 1
      const order = {
        id: id(50000 + shop_id * 100 + n),
        order_number: 'AP-' + shop_id + '-' + (800 - n),
        shop_id,
        customer_id: customer.id,
        customer_name: customer.name,
        customer_phone: customer.phone,
        delivery_type: 'pickup',
        payment_method: n % 2 ? 'cash' : 'upi',
        payment_status: paid ? 'completed' : 'pending',
        order_status: paid ? 'completed' : 'ready_for_pickup',
        subtotal_amount: product.price,
        total_amount: product.price,
        tax_amount: 0,
        fee_amount: 0,
        created_at: when,
        inventory_deducted_at: when,
        payment_collected_at: paid ? when : null,
      }
      t.store_orders.push(order)
      t.store_order_items.push({
        id: crypto.randomUUID(),
        order_id: order.id,
        shop_id,
        product_id: product.id,
        product_name: product.name,
        product_image: product.image,
        quantity: 1,
        price: product.price,
      })
    }
    for (let n = 0; n < 12; n++) {
      const d = date(-n * 30)
      for (const [category, amount] of [
        ['Rent', 22000],
        ['Utilities', 2650 + n * 65],
        ['Supplies', 4860 + n * 80],
      ])
        t.operational_expenses.push({
          id: crypto.randomUUID(),
          shop_id,
          expense_date: d,
          expense_month: d.slice(0, 7) + '-01',
          title: category,
          category,
          expense_type: 'operational',
          amount,
          quantity: 1,
          created_at: stamp(d),
        })
    }
    for (let j = 0; j < 6; j++)
      t.styles_showcase.push({
        id: crypto.randomUUID(),
        shop_id,
        title: menu[3][j + 1],
        name: menu[3][j + 1],
        category: 'Hair',
        is_published: true,
        service_id: (shop_id - 1) * 60 + 19 + j,
        price: 350 + j * 50,
        before_image: j % 2 ? '/studio.webp' : '/salon.webp',
        image_url: j % 2 ? '/studio.webp' : '/salon.webp',
        gender: j % 2 ? 'Women' : 'Men',
        is_active: true,
        created_at,
      })
  }

  for (let i = 0; i < 1200; i++) {
    const shop_id = (i % 3) + 1,
      n = Math.floor(i / 3)
    const offset = n < 8 ? 0 : n < 14 ? 1 : n < 17 ? 2 : -Math.ceil(((n - 16) * 364) / 383)
    const staff = t.staff_members[(shop_id - 1) * 6 + (n % 6)],
      customer = t.customers[(n * 3 + (i % 3)) % (shop_id === 3 ? 498 : 501)]
    const service = t.services[(shop_id - 1) * 60 + ((n * 7) % 60)]
    const status = n < 3 ? 'completed' : n < 17 ? 'scheduled' : n % 17 === 0 ? 'cancelled' : 'completed'
    const paid = status === 'completed' && n % 19 !== 7
    const time = String(9 + (n % 12)).padStart(2, '0') + ':00'
    const a = {
      id: id(40000 + i),
      shop_id,
      customer_id: customer.id,
      customer_name: customer.name,
      customer_phone: customer.phone,
      staff_member_id: staff.id,
      employee_id: staff.id,
      employee_name: staff.name,
      staff_name: staff.name,
      service_ids: [service.id],
      service_names: [service.service_name],
      service_name: service.service_name,
      appointment_time: time,
      appointment_date: date(offset),
      booked_duration_minutes: service.duration_minutes,
      booking_mode: n % 3 ? 'offline' : 'online',
      total: service.total_price,
      status,
      materials_used: [],
      materials_revision: 0,
      materials_review_required: false,
      payment_status: paid ? 'completed' : 'pending',
      paid_amount: paid ? service.total_price : 0,
      payment_method: paid ? ['cash', 'upi', 'card'][n % 3] : 'pending',
      payment_reconciliation_required: false,
      created_at: stamp(date(offset), time),
    }
    t.appointments.push(a)
    if (n === 12)
      Object.assign(a, {
        customer_id: t.customers[shop_id - 1].id,
        customer_name: t.customers[shop_id - 1].name,
        customer_phone: t.customers[shop_id - 1].phone,
      })
    if (paid) t.tally_items.push(receipt(a, a.total, a.payment_method, a.created_at))
  }
  t.hero_banners = [
    {
      id: id(91),
      image_url: '/salon.webp',
      is_active: true,
      display_order: 0,
      duration_type: 'permanent',
      shop_id: null,
      created_at,
    },
    {
      id: id(92),
      image_url: '/studio.webp',
      is_active: true,
      display_order: 1,
      duration_type: 'permanent',
      shop_id: null,
      created_at,
    },
  ]
  for (const [kind, table] of Object.entries({
    hero: 'hero_banners',
    spaces: 'homepage_salon_spaces',
    promotions: 'homepage_promotional_banners',
  })) {
    if (kind !== 'hero')
      t[table].push({
        id: crypto.randomUUID(),
        image_url: '/studio.webp',
        display_order: 0,
        is_active: true,
        title: kind === 'spaces' ? 'Our Bandra studio' : 'Discover our hair spa',
        created_at,
      })
    t.homepage_reset_templates.push({ kind, items: structuredClone(t[table]) })
  }
  return t
}
export function receipt(a, amount, method, created_at = new Date().toISOString()) {
  const when = india(0, Date.parse(created_at))
  return {
    id: crypto.randomUUID(),
    appointment_id: a.id,
    shop_id: a.shop_id,
    customer_name: a.customer_name,
    customer_phone: a.customer_phone,
    staff_name: a.employee_name,
    entry_date: when.slice(0, 10),
    entry_time: when.slice(11, 16),
    payment_date: created_at,
    created_at,
    total_cost: amount,
    payment_method: method,
    payment_status: 'completed',
    services: a.service_names.map((name) => ({ name, price: a.total / a.service_names.length })),
  }
}
