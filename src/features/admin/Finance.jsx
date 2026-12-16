import { useId, useState } from 'react'
import { day, money } from '../distributor/data'
import { month } from '../developer/model'
import { financial, ledger, logProject, by, uid, paid, pending } from './model'
import { Stats, Info, List, Tabs, RecordLink, Attachment, useAdmin, amount, check, note } from './ui'
const ref = ['reference', 'Payment reference']
const headings = {
  booked: 'Booked sales',
  receipts: 'Net customer receipts',
  outstanding: 'Receivables',
  commissions: 'Commissions',
  developers: 'Developer fees',
  expenses: 'Operating expenses',
  gross: 'Gross profit',
  profit: 'Operating profit',
  pending: 'Pending payouts',
  payable: 'Total payables',
  cash: 'Net cash flow',
}
export function Invoices() {
  const {
    db: { s, a },
    match,
    commit,
    form,
    focus,
  } = useAdmin()
  const [history, set] = useState(false)
  const title = (i) => by(s.leads, i.lead)?.name
  function record(i, refund) {
    const balance = paid(a, i.id)
    const max = refund ? balance : i.amount - balance
    form(
      refund ? 'Record refund' : 'Record payment',
      [amount(max), ref, ...(refund ? [note] : [])],
      (v) => {
        check(
          !a.receipts.some((r) => r.reference === v.reference && r.status !== 'Rejected'),
          'Reference already recorded.',
        )
        commit((refund ? 'Refund' : 'Payment') + ' recorded · ' + title(i), () =>
          a.receipts.unshift({
            ...v,
            id: uid(),
            date: day(),
            invoice: i.id,
            amount: refund ? -v.amount : v.amount,
            status: 'Pending',
          }),
        )
      },
    )
  }
  function verify(i, r) {
    const n = paid(a, i.id) + r.amount
    commit('Payment verified · ' + r.reference, () => {
      check(n >= 0 && n <= i.amount, 'Reconcile this payment before verification.')
      r.status = 'Verified'
    })
  }
  function line(r) {
    const i = by(a.invoices, r.invoice)
    return (
      <Info
        key={r.id}
        title={money(r.amount) + ' · ' + r.reference}
        sub={title(i) + ' · ' + r.date + ' ' + (r.reason || '')}
        status={r.status}
      >
        {pending(r) && (
          <>
            <button onClick={() => verify(i, r)}>Verify</button>
            <button
              onClick={() => commit('Rejected receipt · ' + r.reference, () => (r.status = 'Rejected'))}
            >
              Reject
            </button>
          </>
        )}
      </Info>
    )
  }
  return (
    <>
      <Tabs
        options={['Invoices', 'Payment history']}
        value={history ? 'Payment history' : 'Invoices'}
        set={(t) => set(t === 'Payment history')}
      />
      {history ? (
        <List
          rows={a.receipts.filter((r) => match(r, title(by(a.invoices, r.invoice))))}
          render={line}
        />
      ) : (
        <List
          rows={a.invoices.filter((i) => match(i, title(i)) || i.id === by(a.receipts, focus)?.invoice)}
          render={(i) => {
            const received = paid(a, i.id),
              balance = i.amount - received
            return (
              <>
                <Info
                  title={title(i) + ' · ' + money(i.amount)}
                  sub={'INV-' + i.id.slice(0, 8) + ' · ' + i.date + ' · Received ' + money(received)}
                  status={money(balance) + ' due'}
                >
                  {balance > 0 && <button onClick={() => record(i, false)}>Record payment</button>}
                  {received > 0 && <button onClick={() => record(i, true)}>Refund</button>}
                  <button
                    onClick={() =>
                      form(
                        'Invoice · ' + title(i),
                        [
                          [
                            'reference',
                            'Invoice',
                            'text',
                            'INV-' + i.id.slice(0, 8) + ' · ' + i.date,
                            { readOnly: true },
                          ],
                          ['amount', 'Amount', 'text', money(i.amount), { readOnly: true }],
                          ['balance', 'Balance', 'text', money(balance), { readOnly: true }],
                        ],
                        () => window.print(),
                        'Print invoice',
                      )
                    }
                  >
                    Print
                  </button>
                </Info>
                {a.receipts.filter((r) => r.invoice === i.id).map(line)}
              </>
            )
          }}
        />
      )}
    </>
  )
}
export function Expenses() {
  const {
    db: { a, d },
    form,
    commit,
    match,
    files,
  } = useAdmin()
  function add() {
    form(
      'Add expense',
      [
        amount(),
        ['category', 'Expense category'],
        ['project', 'Project', [['overhead', 'Company overhead'], ...opts(d.projects)]],
        ['vendor', 'Vendor'],
        ['date', 'Paid on', 'date', day(), { max: day() }],
        [
          'proof',
          'Payment proof (optional)',
          'file',
          undefined,
          { required: false, accept: '.pdf,image/*' },
        ],
      ],
      (v, data) => {
        const id = uid()
        if (v.proof) files.current.set(id, data.get('proof'))
        commit('Expense submitted · ' + v.vendor, () =>
          a.expenses.unshift({ id, ...v, status: 'Pending' }),
        )
      },
    )
  }
  return (
    <>
      <button className="acPrimary" onClick={add}>
        Add expense
      </button>
      <p>Files remain available until you leave Admin. Only filenames are retained in the tab.</p>
      <List
        rows={a.expenses.filter(match)}
        render={(e) => (
          <Info
            title={e.category + ' · ' + money(e.amount)}
            sub={[e.date, e.vendor, by(d.projects, e.project)?.name || 'Overhead', e.proof, e.reason]
              .filter(Boolean)
              .join(' · ')}
            status={e.status}
          >
            <Attachment id={e.id} />
            {pending(e) && (
              <>
                <button
                  onClick={() => commit('Expense approved · ' + e.vendor, () => (e.status = 'Approved'))}
                >
                  Approve expense
                </button>
                <button
                  onClick={() =>
                    form('Reject expense', [note], (v) =>
                      commit('Expense rejected · ' + e.vendor, () =>
                        Object.assign(e, { ...v, status: 'Rejected' }),
                      ),
                    )
                  }
                >
                  Reject
                </button>
              </>
            )}
          </Info>
        )}
      />
    </>
  )
}
export function Rules() {
  const {
    db: { a },
    commit,
    form,
  } = useAdmin()
  function edit(r) {
    form(
      r ? 'Edit product' : 'Add product',
      [
        ['name', 'Product', 'text', r?.name],
        ['price', 'Price (₹)', 'number', r?.price, { min: 1 }],
        ...['partner', 'distributor'].map((k) => [
          k,
          k + ' (%)',
          'number',
          r?.[k],
          { min: 0, max: 100, step: 0.01 },
        ]),
      ],
      (v) => {
        check(v.partner + v.distributor <= 100, 'Combined rates cannot exceed 100%.')
        check(!a.rules.some((x) => x.name === v.name && x.id !== r?.id), 'Duplicate product name.')
        commit('Pricing updated · ' + v.name, () =>
          r ? Object.assign(r, v) : a.rules.push({ ...v, id: uid() }),
        )
      },
    )
  }
  return (
    <>
      <h2>Pricing & commission rules</h2>
      <p>Rate changes apply to new approvals.</p>
      <button className="acBtn" onClick={() => edit()}>
        Add product
      </button>
      <List
        rows={a.rules}
        render={(r) => (
          <Info
            title={r.name + ' · ' + money(r.price)}
            sub={'Partner ' + r.partner + '% · Distributor ' + r.distributor + '%'}
          >
            <button onClick={() => edit(r)}>Edit rule</button>
          </Info>
        )}
      />
    </>
  )
}
export function Commissions() {
  const {
    db,
    db: { a, d, s },
    people,
    form,
    commit,
    match,
    focus,
  } = useAdmin()
  const [tab, set] = useState(focus ? 'Payout requests' : 'Ledger')
  const rows = ledger(db)
  function eligible(l) {
    commit('Eligibility released · ' + l.name, () => {
      if (l.role === 'Developer') {
        const p = by(d.projects, l.id)
        p.payment = 'Eligible'
        p.transactions.unshift({ date: day(), status: 'Eligible' })
        logProject(p, 'Fee eligible')
      } else {
        const r = by(s.payments, l.source)
        if (l.role === 'Partner') r.partnerEligible = r.partnerAmount
        else r.eligible = r.amount
      }
    })
  }
  function request(l) {
    form('Request payout', [amount(l.available)], (v) =>
      commit('Payout requested · ' + l.name, () =>
        a.requests.unshift({
          ...v,
          id: uid(),
          name: l.name,
          item: l.id,
          status: 'Pending',
          date: day(),
        }),
      ),
    )
  }
  function apply(l, n, reference) {
    check(
      l && l.received + n >= 0 && l.received + n <= l.eligible,
      'The outstanding amount changed. Review the allocation.',
    )
    check(!a.payouts.some((x) => x.reference === reference), 'Payment reference already used.')
    const received = l.received + n
    if (l.role === 'Developer') {
      const p = by(d.projects, l.id)
      p.partial = received
      p.payment = received === l.amount ? 'Received' : 'Eligible'
      p.transactions.unshift({
        date: day(),
        status: n < 0 ? 'Recovery' : received === l.amount ? 'Received' : 'Partial payment',
        amount: n,
        reference,
      })
      logProject(p, reference + ' · ' + money(n))
    } else {
      const p = by(s.payments, l.source)
      p[l.role === 'Partner' ? 'partnerPaid' : 'paid'] = received
      if (l.role === 'Partner') {
        p.partnerReference = reference
        p.partnerPaidAt = day()
      } else {
        p.partnerReference ??= p.reference
        p.partnerPaidAt ??= p.paidAt
        p.reference = reference
        p.paidAt = day()
      }
    }
    a.payouts.unshift({ item: l.id, id: uid(), name: l.name, date: day(), amount: n, reference })
  }
  function adjust(l) {
    form(
      'Adjust allocation',
      [['value', 'New allocation (₹)', 'number', l.amount, { min: Math.max(1, l.received) }], note],
      (v) => {
        const delta = v.value - l.amount
        commit('Adjustment · ' + l.name + ' · ' + money(delta), () => {
          if (l.role === 'Developer') {
            const p = by(d.projects, l.id)
            p.fee = v.value
            if (p.payment === 'Received' && delta > 0) {
              p.partial = l.received
              p.payment = 'Eligible'
            }
          } else {
            const p = by(s.payments, l.source)
            if (l.role === 'Partner') {
              p.partnerAmount = v.value
              p.partnerEligible = Math.min(v.value, l.eligible)
            } else {
              p.amount = v.value
              p.eligible = Math.min(p.eligible, v.value)
            }
          }
          a.adjustments.unshift({
            id: uid(),
            date: day(),
            name: l.name,
            amount: delta,
            reference: v.reason,
          })
        })
      },
    )
  }
  return (
    <>
      <Tabs
        options={['Ledger', 'Payout requests', 'Adjustments & payouts', 'Rules']}
        value={tab}
        set={set}
      />
      {tab === 'Ledger' ? (
        <List
          rows={rows.filter((l) => match(l, by(people, l.user)?.name))}
          render={(l) => (
            <Info
              title={l.name + ' · ' + money(l.amount)}
              sub={[
                by(people, l.user)?.name,
                'Eligible ' + money(l.eligible),
                'Paid ' + money(l.received),
              ].join(' · ')}
              status={money(l.available) + ' available'}
            >
              {l.eligible < l.amount && <button onClick={() => eligible(l)}>Mark eligible</button>}
              {l.available > 0 && <button onClick={() => request(l)}>Request payout</button>}
              {l.received > 0 && (
                <button
                  onClick={() =>
                    form('Record recovery', [amount(l.received), ref], (v) =>
                      commit('Recovery · ' + l.name, () => apply(l, -v.amount, v.reference)),
                    )
                  }
                >
                  Recover
                </button>
              )}
              {!a.requests.some((r) => pending(r) && r.item === l.id) && (
                <button onClick={() => adjust(l)}>Adjust</button>
              )}
            </Info>
          )}
        />
      ) : tab === 'Payout requests' ? (
        <List
          rows={a.requests.filter(match)}
          render={(r) => (
            <Info title={r.name} sub={money(r.amount) + ' · ' + r.date} status={r.status}>
              {pending(r) && (
                <>
                  <button
                    onClick={() =>
                      form('Approve payout', [ref], (v) =>
                        commit('Payout approved · ' + r.name, () => {
                          apply(by(rows, r.item), r.amount, v.reference)
                          r.status = 'Approved'
                        }),
                      )
                    }
                  >
                    Approve payout
                  </button>
                  <button
                    onClick={() => commit('Payout rejected · ' + r.name, () => (r.status = 'Rejected'))}
                  >
                    Reject
                  </button>
                </>
              )}
            </Info>
          )}
        />
      ) : tab === 'Rules' ? (
        <Rules />
      ) : (
        <List
          rows={[...a.payouts, ...a.adjustments].sort((x, y) => y.date.localeCompare(x.date))}
          render={(r) => (
            <Info
              title={r.name + ' · ' + money(r.amount)}
              sub={r.date + ' · ' + r.reference}
              status={r.item ? (r.amount < 0 ? 'Recovery' : 'Payment') : 'Adjustment'}
            />
          )}
        />
      )}
    </>
  )
}
export function Chart({ db }) {
  const [range, set] = useState(6)
  const [index, inspect] = useState(null)
  const grad = useId()
  const series = Array.from({ length: range }, (_, i) => {
    const date = month(i - range + 1)
    return { date, ...financial(db, date) }
  })
  const max = Math.max(1, ...series.flatMap((x) => [x.booked, x.expenses]))
  const peak = Math.ceil(max / 4) * 4
  const step = 485 / (range - 1),
    x = (i) => 58 + i * step,
    y = (n) => 168 - (147 * n) / peak
  function curve(key) {
    return series
      .map((entry, i) => {
        const mid = x(i) - step / 2
        return i === 0
          ? 'M' + x(0) + ',' + y(entry[key])
          : ' C' +
              mid +
              ',' +
              y(series[i - 1][key]) +
              ' ' +
              mid +
              ',' +
              y(entry[key]) +
              ' ' +
              x(i) +
              ',' +
              y(entry[key])
      })
      .join('')
  }
  const name = (d) => new Date(d + '-01T12:00').toLocaleString('en-IN', { month: 'short' })
  const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
  const current = series[index ?? range - 1]
  return (
    <section className="acCard acChart">
      <div className="acLine">
        <h3>Sales & expenses</h3>
        <select
          aria-label="Chart history"
          value={range}
          onChange={(e) => {
            inspect(null)
            set(+e.target.value)
          }}
        >
          {[3, 6, 12].map((n) => (
            <option value={n} key={n}>
              {n} months
            </option>
          ))}
        </select>
      </div>
      <div className="acKeys">
        <span>Booked sales</span>
        <span>Approved expenses</span>
      </div>
      <svg
        viewBox="0 0 570 202"
        role="group"
        aria-label="Monthly sales and expenses"
        onPointerLeave={() => inspect(null)}
      >
        <defs>
          <linearGradient id={grad} x2="0" y2="1">
            <stop stopColor="var(--accent)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <g key={n}>
            <line
              stroke="var(--line)"
              strokeDasharray="4 4"
              x1="58"
              x2="545"
              y1={y(n * peak)}
              y2={y(n * peak)}
            />
            <text x="47" y={y(n * peak) + 4} textAnchor="end">
              {compact.format(n * peak)}
            </text>
          </g>
        ))}
        <path d={curve('booked') + ' V168 H58 Z'} fill={'url(#' + grad + ')'} />
        {['booked', 'expenses'].map((k, j) => (
          <g key={k} color={j ? 'var(--chartGreen)' : 'var(--accent)'}>
            <path d={curve(k)} stroke="currentColor" fill="none" strokeWidth="3" />
            {series.map((v, i) => (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v[k])}
                r={index === i ? 6 : 4}
                stroke="var(--surface)"
                strokeWidth="2"
                fill="currentColor"
              />
            ))}
          </g>
        ))}
        {series.map((v, i) => (
          <g key={v.date}>
            {(range < 12 || i % 2 === 1) && (
              <text x={x(i)} y="195" textAnchor="middle">
                {name(v.date)}
              </text>
            )}
            <rect
              x={Math.max(50, x(i) - step / 2)}
              y="5"
              width={i === 0 ? step / 2 + 8 : step}
              height="170"
              fill="transparent"
              tabIndex={0}
              role="img"
              aria-label={v.date + ' booked ' + money(v.booked) + ' expenses ' + money(v.expenses)}
              onPointerEnter={() => inspect(i)}
              onPointerDown={() => inspect(i)}
              onFocus={() => inspect(i)}
              onBlur={() => inspect(null)}
            />
          </g>
        ))}
      </svg>
      <div className="acChartReadout">
        <b>
          {name(current.date)} {current.date.slice(0, 4)}
        </b>
        <span>{money(current.booked)}</span>
        <span>{money(current.expenses)}</span>
      </div>
    </section>
  )
}
export function Finance() {
  const { db, page } = useAdmin()
  const [period, set] = useState('All time'),
    [date, change] = useState(month()),
    [report, select] = useState('Profit and loss')
  const prefix = period === 'All time' ? '' : period === 'Yearly' ? date.slice(0, 4) : date
  const values = financial(db, prefix)
  const groups = {
    'Profit and loss': ['booked', 'commissions', 'developers', 'gross', 'expenses', 'profit'],
    'Cash flow': ['receipts', 'expenses', 'cash'],
    'Sales performance': ['booked', 'receipts', 'outstanding'],
    Commissions: ['commissions', 'developers', 'pending', 'payable'],
    Expenses: ['expenses'],
  }
  const keys = page === 'finance' ? Object.keys(headings) : groups[report]
  const series = Array.from({ length: period === 'Yearly' ? 12 : 6 }, (_, i) => {
    const dt = new Date(date + '-01')
    dt.setUTCMonth(period === 'Yearly' ? i : dt.getUTCMonth() - 5 + i)
    const m = dt.toISOString().slice(0, 7)
    return [m, financial(db, m)]
  })
  function download() {
    const csv = [
      ['Period', ...keys.map((k) => headings[k])],
      ...[[prefix || 'All time', values], ...series].map(([m, v]) => [m, ...keys.map((k) => v[k])]),
    ]
      .map((r) => r.join(','))
      .join('\n')
    const el = document.createElement('a')
    el.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)
    el.download = 'ApplePai-' + report + '.csv'
    el.click()
  }
  return (
    <>
      <div className="acActions">
        <Tabs options={['All time', 'Monthly', 'Yearly']} value={period} set={set} />
        <input
          aria-label="Reporting month"
          type="month"
          value={date}
          onChange={(e) => e.target.value && change(e.target.value)}
        />
        <button className="acPrimary" onClick={download}>
          Export CSV
        </button>
      </div>
      {page === 'reports' && <Tabs options={Object.keys(groups)} value={report} set={select} />}
      <Stats items={keys.map((k) => [headings[k], money(values[k]), prefix || 'All time'])} />
      <p>
        Preview uses approved sales as booked revenue. Receivables follow the invoice date. Cash flow
        deducts approved expenses and payouts from verified net receipts.
      </p>
      <div className="acCard acScroll" tabIndex={0} role="region" aria-label="Monthly comparison">
        <h3>Monthly comparison</h3>
        <table>
          <thead>
            <tr>
              <th>Month</th>
              {keys.map((k) => (
                <th key={k}>{headings[k]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {series.map(([m, v]) => (
              <tr key={m}>
                <td>{m}</td>
                {keys.map((k) => (
                  <td key={k}>{money(v[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="acActions">
        <RecordLink page="invoices">Invoices & payments</RecordLink>
        <RecordLink page="commissions">Commission ledger</RecordLink>
        <RecordLink page="expenses">Expense history</RecordLink>
      </div>
    </>
  )
}
