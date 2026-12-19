import { CRM, markPaid, fullyPaid, settleDistributor } from '../business'
import { useId, useState } from 'react'
import { day, money } from '../distributor/data'
import { month } from '../developer/model'
import { financial, ledger, logProject, by, uid, paid, pending } from './model'
import { Stats, Info, List, Tabs, Attachment, useAdmin, amount, check, note } from './ui'
const ref = ['reference', 'Payment reference']
const headings = {
  booked: 'Booked sales',
  settled: 'Sales marked paid',
  receipts: 'Net customer receipts',
  outstanding: 'Receivables',
  commissions: 'Commissions',
  developers: 'Developer fees',
  expenses: 'Operating expenses',
  gross: 'Gross profit',
  profit: 'Operating profit',
  pending: 'Pending payouts',
  recovery: 'Paid amounts requiring review',
  cash: 'Net cash flow',
}
export function Invoices() {
  const {
    db,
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
    const max = refund ? balance : Math.round((i.amount - balance) * 100) / 100
    form(
      refund ? 'Record refund' : 'Record payment',
      [['amount', 'Amount (₹)', 'number', undefined, { min: 0.01, step: 0.01, max }], ref, ...(refund ? [note] : [])],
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
    const n = Math.round((paid(a, i.id) + r.amount) * 100) / 100
    commit('Payment verified · ' + r.reference, () => {
      check(n >= 0 && n <= i.amount, 'Reconcile this payment before verification.')
      check(pending(r), 'This receipt has already been reviewed.')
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
          rows={a.receipts.filter(r => match(r, title(by(a.invoices, r.invoice))) || r.invoice === focus)}
          render={line}
        />
      ) : (
        <List
          rows={a.invoices.filter(i => match(i, title(i)) || i.id === by(a.receipts, focus)?.invoice)
            .sort((a, b) => Number(!!a.paidAt) - Number(!!b.paidAt))}
          render={(i) => {
            const received = paid(a, i.id),
              balance = Math.round((i.amount - received) * 100) / 100
            return (
              <>
                <Info
                  title={title(i) + ' · ' + money(i.amount)}
                  sub={'INV-' + i.id.slice(0, 8) + ' · ' + i.date + ' · Received ' + money(received)}
                  status={i.paidAt ? 'Project paid · ' + i.paidAt : balance ? money(balance) + ' due' : 'Awaiting Admin confirmation'}
                >
                  {!i.paidAt && fullyPaid(a, i) && (
                    <button className="acPrimary" onClick={() =>
                      commit('Project marked paid · ' + title(i), () => markPaid(db, i, day()))
                    }>Mark project paid</button>
                  )}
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
                {a.receipts.filter(r => r.invoice === i.id && pending(r)).map(line)}
                {a.receipts.some(r => r.invoice === i.id && !pending(r)) && (
                  <details>
                    <summary>Reviewed payments</summary>
                    {a.receipts.filter(r => r.invoice === i.id && !pending(r)).map(line)}
                  </details>
                )}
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
    files, remote,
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
      async (v, data) => {
        const id = uid()
        if(remote&&v.proof)v.mediaId=await remote.upload(data.get('proof'),'expenses')
        if (v.proof) files.current.set(id, data.get('proof'))
        return commit('Expense submitted · ' + v.vendor, () =>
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
      <p>Attach an image or PDF up to 1.5 MB.</p>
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
            {remote&&e.mediaId?<button onClick={()=>remote.download(e.mediaId)}>Download proof</button>:<Attachment id={e.id} />}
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
  return (
    <>
      <h2>Salon CRM · {money(CRM.price)}</h2>
      <p>Distributor {money(CRM.distributor)} · Partner {money(CRM.partner)} · Developer {money(CRM.developer)}</p>
      <p>Verify the full invoice and mark the project paid to release both sales shares.
        Pay the partner directly on new sales. Distributor self-sales retain ₹10,000. Admin self-sales have no marketing fee.</p>
      <p>Developer fees become eligible when Admin approves delivery.</p>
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
  function combinedAmount(line) {
    if(line.direct)return 0
    if (line.role !== 'Distributor' || !line.available) return 0
    const partner = by(rows, line.source + 'Partner')
    if (!partner?.available || line.available !== line.eligible - line.received ||
        partner.available !== partner.eligible - partner.received) return 0
    return line.available + partner.available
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
  function apply(l,n,reference){return recordTransfer(db,l,n,reference)}
  return (
    <>
      <div className="acActions">
        <select aria-label="Payout view" value={tab} onChange={e => set(e.target.value)}>
          <option>Ledger</option>
          <option>Payout requests</option>
          <option>History</option>
        </select>
      </div>
      {tab === 'Ledger' ? (
        <List
          rows={rows.filter(l => match(l, by(people, l.user)?.name))
            .sort((a, b) => Number(b.available > 0) - Number(a.available > 0) || b.date.localeCompare(a.date))}
          render={(l) => (
            <Info
              title={l.name + ' · ' + money(l.amount)}
              sub={[
                by(people, l.user)?.name,
                'Eligible ' + money(l.eligible),
                (l.role === 'Partner'&&!l.direct ? 'Sent to distributor ' : 'Paid ') + money(l.received),
                l.role === 'Partner' && 'Partner received ' + money(l.confirmed),
                l.lockReason,
                l.received > l.eligible && 'Review prior payment ' + money(l.received - l.eligible),
              ].filter(Boolean).join(' · ')}
              status={money(l.available) + ' available'}
            >
              {combinedAmount(l) > 0 && (
                <button onClick={() => form('Record both shares paid to distributor · ' + money(combinedAmount(l)), [ref],
                  v => commit('Distributor transfer · ' + l.name, () => settleDistributor(db, l.source, v.reference, day()))
                )}>Record distributor transfer · {money(combinedAmount(l))}</button>
              )}
              {l.available > 0 && <button onClick={() => request(l)}>Request payout</button>}
              {l.received > (l.direct?0:l.confirmed || 0) && (
                <button
                  onClick={() =>
                    form('Record recovery', [amount(l.received - (l.direct?0:l.confirmed || 0)), ref], (v) =>
                      commit('Recovery · ' + l.name, () => apply(l, -v.amount, v.reference)),
                    )
                  }
                >
                  Recover
                </button>
              )}

            </Info>
          )}
        />
      ) : tab === 'Payout requests' ? (
        <List
          rows={a.requests.filter(match).sort((a,b) => Number(pending(b)) - Number(pending(a)))}
          render={(r) => (
            <Info title={r.name} sub={money(r.amount) + ' · ' + r.date} status={r.status}>
              {pending(r) && (
                <>
                  <button
                    onClick={() =>
                      form('Approve payout', [ref], (v) =>
                        commit('Payout approved · ' + r.name, () => {
                          check(pending(r), 'This payout has already been reviewed.')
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
  const max = Math.max(1, ...series.flatMap((x) => [x.settled, x.expenses]))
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
        <h3>Paid sales & expenses</h3>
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
        <span>Paid sales</span>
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
        <path d={curve('settled') + ' V168 H58 Z'} fill={'url(#' + grad + ')'} />
        {['settled', 'expenses'].map((k, j) => (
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
              aria-label={v.date + ' settled ' + money(v.settled) + ' expenses ' + money(v.expenses)}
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
        <span>{money(current.settled)}</span>
        <span>{money(current.expenses)}</span>
      </div>
    </section>
  )
}
export function Finance() {
  const { db } = useAdmin()
  const [period, set] = useState('All time'),
    [date, change] = useState(month()),
    [report, select] = useState('Summary')
  const prefix = period === 'All time' ? '' : period === 'Yearly' ? date.slice(0, 4) : date
  const values = financial(db, prefix)
  const groups = {
    Summary: ['settled', 'outstanding', 'pending', 'profit'],
    'Profit and loss': ['settled', 'commissions', 'developers', 'gross', 'expenses', 'profit'],
    'Cash flow': ['receipts', 'expenses', 'cash'],
    'Sales performance': ['booked', 'settled', 'receipts', 'outstanding'],
    Commissions: ['commissions', 'developers', 'pending', 'recovery'],
    Expenses: ['expenses'],
  }
  const keys = groups[report]
  const series = Array.from({ length: period === 'Yearly' ? 12 : 6 }, (_, i) => {
    const dt = new Date((period === 'All time' ? month() : date) + '-01')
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
        <select aria-label="Report" value={report} onChange={e => select(e.target.value)}>
          {Object.keys(groups).map(key => <option key={key}>{key}</option>)}
        </select>
        <select aria-label="Report period" value={period} onChange={e => set(e.target.value)}>
          {['All time', 'Monthly', 'Yearly'].map(key => <option key={key}>{key}</option>)}
        </select>
        {period !== 'All time' && <input aria-label="Reporting month" type="month" value={date}
          onChange={e => e.target.value && change(e.target.value)} />}
        <button className="acPrimary" onClick={download}>
          Export CSV
        </button>
      </div>
      <Stats items={keys.map((k) => [headings[k], money(values[k]), prefix || 'All time'])} />
      <p>
        Booked sales include approved quotes. Paid sales require full verified payment and Admin confirmation.
      </p>
      <div className="acCard acScroll acComparison" tabIndex={0} role="region" aria-label="Monthly comparison">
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
                  <td key={k} data-label={headings[k]}>{money(v[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function recordTransfer(db,l,n,reference){
    const {a,s,d}=db
    reference=reference.trim()
    check(reference&&n!==0,'Enter a valid bank reference.')
    if(n>0&&(l.role!=='Partner'||l.direct)){
      const text=money(n)+' paid · '+l.name+' · '+reference
      if(l.role==='Developer')d.notices.unshift({id:uid(),date:day(),developer:l.user,text})
      else s.alerts.unshift({id:uid(),recipient:l.user,text,page:'Earnings'})
    }

    check(
      l && l.received + n >= 0 && (n < 0 || l.received + n <= l.eligible),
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
      if (l.role === 'Partner') {
        check(p.direct||received >= p.partnerPaid + (p.transfer?.amount || 0), 'Reconcile transferred funds before recovery.')
        if(p.direct){p.partnerPaid=received;p.partnerPaidAt=day();p.partnerReference=reference}
        p.partnerFunded = received
        p.fundingReference = reference
        p.fundedAt = day()
      } else {
        p.paid = received
        p.partnerReference ??= p.reference
        p.partnerPaidAt ??= p.paidAt
        p.reference = reference
        p.paidAt = day()
      }
    }
    a.payouts.unshift({ item: l.id, id: uid(), name: l.name, date: day(), amount: n, reference })
  }

export function ProjectPay({sale,project}){
 const {db,form,commit}=useAdmin()
 const invoice=by(db.a.invoices,sale.id)
 const lines=ledger(db).filter(l=>l.source===project?.id||l.source===db.s.payments.find(r=>r.sale===sale.id)?.id)
 return <div className="pjPay">
 {!invoice?.paidAt&&(fullyPaid(db.a,invoice)?<button className="pjBtn" onClick={()=>commit('Project marked paid · '+sale.id,()=>markPaid(db,invoice,day()))}>Mark project paid</button>:<RecordLinkForInvoice id={sale.id}/>)}
 {lines.map(l=><div className="pjLine" key={l.id}><span>{l.role} · {money(l.amount)}</span>
 {l.available>0?<button className="pjBtn" onClick={()=>form('Record '+l.role+' transfer · '+money(l.available),[ref,['confirm','Type PAID after completing the bank or UPI transfer']],v=>{
 check(v.confirm==='PAID','Complete the transfer in your bank first.')
 return commit('Recorded payment · '+l.name,()=>recordTransfer(db,l,l.available,v.reference))
 },'Record completed transfer')}>Pay · {money(l.available)} · Record transfer</button>:<small>{l.received>=l.amount?'Paid':l.lockReason||'Pending approval'}</small>}</div>)}
 </div>
}
function RecordLinkForInvoice({id}){
 const {go}=useAdmin()
 return <button className="pjBtn" onClick={()=>go('invoices',id)}>Review invoice</button>
}
