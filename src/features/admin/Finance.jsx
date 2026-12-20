import { CRM, markPaid, fullyPaid, settleDistributor } from '../business'
import { useId, useState } from 'react'
import { day, money } from '../distributor/data'
import { month } from '../developer/model'
import { expenseSummary,expenseState,approvalDue,exportRows,methods,categories,referenceUsed,validMoney } from '../financeRules'
import { MoneyCard,Period } from '../ProjectUI'
import { financial, projectAccounts, ledger, recordTransfer, by, uid, paid, pending } from './model'
import { Stats, Info, List, Tabs, Attachment, useAdmin, amount, check, note } from './ui'
const ref = ['reference', 'Payment reference','text',undefined,{maxLength:120}]
const method=['method','Payment method',methods]
const entryDate=()=>['date','Transfer date','date',day(),{max:day()}]
const confirm=['confirm','Type PAID after completing the transfer externally']
const checkTransfer=(a,v)=>{
  check(v.confirm==='PAID','Record the transfer only after payment.')
  check(!referenceUsed(a,v.reference),'This transfer reference is already recorded.')
}
function manualTransfer({form,db,commit,remote},line,request){
 const max=request?.amount??line.available
 const name=[...db.a.users,...db.s.partners].find(u=>u.id===line.user)?.name
 form('Record transfer · '+(name||line.role)+' · '+money(max),[
   ['amount','Amount (₹)','number',max,{min:0.01,max,step:0.01,readOnly:!!request}],
   method,entryDate(),ref,...(remote&&line.role!=='Developer'?[['proof','Transfer screenshot','file',undefined,{accept:'image/png,image/jpeg,image/webp'}]]:[]),confirm
 ],async(v,data)=>{
   checkTransfer(db.a,v)
   check(validMoney(v.amount)&&v.amount>0&&v.amount<=max,'Check the available balance.')
   check(!request||pending(request)&&request.amount===v.amount,'Review the payout request.')
   const proof=v.proof?{mediaId:await remote.upload(data.get('proof'),'payouts')}:{}
   return commit('Transfer recorded · '+line.name+' · '+v.reference,()=>{
     recordTransfer(db,line,v.amount,v.reference,{...proof,method:v.method,date:v.date,...(request?{request:request.id}:{})})
     if(request)request.status='Approved'
   })
 },'Record completed transfer')
}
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
  cash: 'Net cash flow', payouts:'Net transfers', reimbursements:'Reimbursements paid',
  dueExpenses:'Reimbursements pending',paidExpenses:'Company-paid expenses',
  projectCosts:'Project expenses',overhead:'Company overhead',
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
  const [history,set]=useState(!!by(a.receipts,focus))
  const [date,setDate]=useState(day().slice(0,7))
  const [all,setAll]=useState(true)
  const [state,setState]=useState('All')
  const outstanding=i=>Math.round((i.amount-paid(a,i.id))*100)/100
  const visible=i=>(all||i.date.startsWith(date))
  const invoices=a.invoices.filter(i=>visible(i)&&(match(i,title(i))||i.id===by(a.receipts,focus)?.invoice)&&
    (state==='All'||(state==='Paid'?i.paidAt:state==='Outstanding'?outstanding(i)>0:!i.paidAt&&!outstanding(i))))
  const receipts=a.receipts.filter(r=>visible(r)&&(state==='All'||r.status===state)&&(match(r,title(by(a.invoices,r.invoice)))||r.invoice===focus))
  function exportInvoices(){
    if(history)exportRows('Receipts',[['Date','Invoice','Salon','Method','Reference','Amount INR','Status','Reason'],...receipts.map(r=>[r.date,r.invoice,title(by(a.invoices,r.invoice)),r.method||r.provider,r.reference,r.amount,r.status,r.reason])])
    else exportRows('Invoices',[['Date','Invoice','Salon','Amount INR','Verified INR','Balance INR','Marked paid'],...invoices.map(i=>[i.date,i.id,title(i),i.amount,paid(a,i.id),outstanding(i),i.paidAt])])
  }
  function title(i){return by(s.leads,i?.lead)?.name||'Salon'}
  function record(i, refund) {
    const balance = paid(a, i.id)
    const reserved=a.receipts.filter(r=>r.invoice===i.id&&pending(r)&&(refund?r.amount<0:r.amount>0)).reduce((n,r)=>n+Math.abs(r.amount),0)
    const max=Math.round(((refund?balance:i.amount-balance)-reserved)*100)/100
    if(max<=0)return form('Verify or reject the pending entries first',[],()=>{},'Close')
    form(
      refund ? 'Record refund' : 'Record payment',
      [['amount', 'Amount (₹)', 'number', undefined, { min: 0.01, step: 0.01, max }], method,entryDate(),ref, ...(refund ? [note] : [])],
      (v) => {
        check(
          !referenceUsed(a,v.reference),
          'Reference already recorded.',
        )
        commit((refund ? 'Refund' : 'Payment') + ' recorded · ' + title(i), () =>
          a.receipts.unshift({
            ...v,
            id: uid(),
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
        sub={[title(i),r.date,r.method||r.provider,r.reason].filter(Boolean).join(' · ')}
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
        set={t=>{set(t==='Payment history');setState('All')}}
      />
      <div className="acActions">
        <select aria-label="Filter financial records" value={state} onChange={e=>setState(e.target.value)}>
          {(history?['All','Pending','Verified','Rejected']:['All','Outstanding','Awaiting confirmation','Paid']).map(x=><option key={x} value={x}>{x==='All'?'All statuses':x}</option>)}
        </select>
        <button onClick={()=>setAll(!all)}>{all?'Filter by date':'All dates'}</button>
        {!all&&<Period value={date} change={setDate}/>}
        <button onClick={exportInvoices}>Export CSV</button>
      </div>
      {history ? (
        <List
          rows={receipts}
          render={line}
        />
      ) : (
        <List
          rows={invoices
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
    db: { a, d, s:sales },
    form,
    commit,
    match,
    files, remote,
  } = useAdmin()
  const [period,setPeriod]=useState(day().slice(0,7))
  const [status,setStatus]=useState('All')
  const [category,setCategory]=useState('All')
  const [allTime,setAll]=useState(true)
  const [project,pickProject]=useState('')
  const records=a.expenses.filter(e=>(allTime||e.date.startsWith(period))&&(category==='All'||e.category===category)&&
    (!project||(e.project||'overhead')===project)&&(status==='All'||expenseState(e)===status)&&match(e))
  const totals=expenseSummary(records)
  const projectName=e=>e.projectName||by(d.projects,e.project)?.name||by(sales.leads,e.project)?.name||'Company overhead'
  const claimant=e=>by([...a.users,...sales.partners],e.claimant)?.name||'Company'
  function add() {
    form(
      'Add expense',
      [
        ['amount','Amount (₹)','number',undefined,{min:0.01,step:0.01}],
        ['category', 'Expense category',categories],
        ['project', 'Project', [['overhead', 'Company overhead'], ...opts(d.projects), ...opts(sales.leads.filter(l=>!d.projects.some(p=>p.lead===l.id)))]],
        ['vendor', 'Vendor','text',undefined,{maxLength:140}],
        ['notes','Notes (optional)','textarea',undefined,{required:false,maxLength:600}],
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
      <MoneyCard labels={['Approved costs','Pending approval','To reimburse','Reimbursed']} values={[totals.approved,totals.submitted,totals.due,totals.reimbursed]}/>
      <div className="acActions">
      <button onClick={()=>setAll(!allTime)}>{allTime?'Filter by date':'All dates'}</button>
      <select aria-label="Expense status" value={status} onChange={e=>setStatus(e.target.value)}>{['All','Pending','Approved','Awaiting reimbursement','Reimbursed','Rejected'].map(t=><option value={t} key={t}>{t==='All'?'All statuses':t}</option>)}</select>
      <select aria-label="Expense category" value={category} onChange={e=>setCategory(e.target.value)}><option value="All">All categories</option>{[...new Set(a.expenses.map(e=>e.category))].map(t=><option key={t}>{t}</option>)}</select>
      <select aria-label="Expense project" value={project} onChange={e=>pickProject(e.target.value)}><option value="">All projects</option>{[...new Map(a.expenses.map(e=>[e.project||'overhead',projectName(e)]))].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
      <button onClick={()=>exportRows('Expenses',[['Date','Category','Vendor','Project','Paid by','INR','Status','Reimbursement reference'],...records.map(e=>[e.date,e.category,e.vendor,projectName(e),claimant(e),e.amount,expenseState(e),e.reimbursement?.reference])])}>Export CSV</button>
      <button className="acPrimary" onClick={add}>
        Add expense
      </button>
      </div>
      {!allTime&&<Period value={period} change={setPeriod}/>}
      <p>By expense date · Attach an image or PDF up to 1.5 MB.</p>
      <List
        rows={records}
        render={(e) => (
          <Info
            title={e.category + ' · ' + money(e.amount)}
            sub={[e.date,e.vendor,projectName(e),claimant(e),e.notes,e.proof,e.reason,e.reimbursement?.date,e.reimbursement?.reference]
              .filter(Boolean)
              .join(' · ')}
            status={expenseState(e)}
          >
            {approvalDue(e)&&<button onClick={()=>form('Reimburse '+claimant(e)+' · '+money(e.amount),[method,entryDate(),ref,confirm],v=>{
              checkTransfer(a,v)
              check(v.date>=e.date,'Transfer date must follow the expense date.')
              return commit('Reimbursement recorded · '+v.reference,()=>{e.reimbursement={method:v.method,date:v.date,reference:v.reference}})
            },'Record completed reimbursement')}>Record reimbursement · {money(e.amount)}</button>}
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
  const {remote,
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
  const [role,chooseRole]=useState('All')
  const [state,chooseState]=useState('All')
  const items=rows.filter(l=>(role==='All'||role===l.role)&&match(l,by(people,l.user)?.name)&&
    (state==='All'||(state==='Recovery'?l.received>l.eligible:state==='Locked'?l.lockReason:state==='Pending'?l.eligible>l.received:l.eligible&&l.received===l.eligible)))
  const summary=financial(db)
  const [historyDate,setHistoryDate]=useState(day().slice(0,7)),[allDates,showAll]=useState(true)
  const history=[...a.payouts,...a.adjustments].filter(r=>(allDates||r.date.startsWith(historyDate))&&match(r,by(people,r.payee)?.name)&&(role==='All'||by(rows,r.item)?.role===role)).sort((x,y)=>y.date.localeCompare(x.date))
  return (
    <>
      <MoneyCard labels={['Pending payouts','Net paid','Recovery due']} values={[summary.pending,summary.payouts,summary.recovery]}/>
      <div className="acActions">
        <select aria-label="Payout view" value={tab} onChange={e => set(e.target.value)}>
          <option>Ledger</option>
          <option>Payout requests</option>
          <option>History</option>
        </select>
        {tab!=='Payout requests'&&<select aria-label="Recipient role" value={role} onChange={e=>chooseRole(e.target.value)}>{['All','Distributor','Partner','Developer'].map(t=><option value={t} key={t}>{t==='All'?'All roles':t}</option>)}</select>}
        {tab==='Ledger'&&<select aria-label="Commission status" value={state} onChange={e=>chooseState(e.target.value)}>{['All','Pending','Paid','Locked','Recovery'].map(t=><option value={t} key={t}>{t==='All'?'All statuses':t}</option>)}</select>}
        {tab==='History'&&<><button onClick={()=>showAll(!allDates)}>{allDates?'Filter by date':'All dates'}</button>{!allDates&&<Period value={historyDate} change={setHistoryDate}/>}</>}
        {tab==='History'&&<button onClick={()=>exportRows('Transfers',[['Date','Recipient','Item','Method','INR','Reference','Reason'],...history.map(r=>[r.date,by(people,r.payee||by(rows,r.item)?.user)?.name,r.name,r.method,r.amount,r.reference,r.reason])])}>Export CSV</button>}
      </div>
      <p>Complete transfers externally, then record the amount and reference here. Pending requests reserve funds.</p>
      {tab === 'Ledger' ? (
        <List
          rows={items
            .sort((a, b) => Number(b.available > 0) - Number(a.available > 0) || b.date.localeCompare(a.date))}
          render={(l) => (
            <Info
              title={l.name + ' · ' + money(l.amount)}
              sub={[
                by(people, l.user)?.name,
                'Eligible ' + money(l.eligible),
                (l.role === 'Partner'&&!l.direct ? 'Sent to distributor ' : 'Paid ') + money(l.received),
                l.role === 'Partner' && !l.direct && 'Partner received ' + money(l.confirmed),
                l.lockReason,
                l.received > l.eligible && 'Review prior payment ' + money(l.received - l.eligible),
              ].filter(Boolean).join(' · ')}
              status={money(l.available) + ' available'}
            >
              {combinedAmount(l) > 0 && (
                <button onClick={() => form('Record both shares paid to distributor · ' + money(combinedAmount(l)), [ref,...(remote?[['proof','Transfer screenshot','file',undefined,{accept:'image/png,image/jpeg,image/webp'}]]:[])],
                  async (v,data) => {
                    const proof=remote&&await remote.upload(data.get('proof'),'payouts')
                    return commit('Distributor transfer · ' + l.name, () => {
                      settleDistributor(db, l.source, v.reference, day())
                      if(proof)for(const transfer of db.a.payouts.filter(t=>t.reference===v.reference.trim()))transfer.mediaId=proof
                    })
                  }
                )}>Record distributor transfer · {money(combinedAmount(l))}</button>
              )}
              {l.available>0&&<><button className="acPrimary" onClick={()=>manualTransfer({db,form,commit,remote},l)}>Record transfer</button><button onClick={()=>request(l)}>Request payout</button></>}
              {l.received > (l.direct?0:l.confirmed || 0) && (
                <button
                  onClick={() =>
                    form('Record recovery', [['amount','Recovered (₹)','number',undefined,{min:0.01,max:l.received,step:0.01}],method,entryDate(),ref,note,['confirm','Type RECOVERED after receiving the money']], (v) =>
                      commit('Recovery · ' + l.name, ()=>{check(v.confirm==='RECOVERED','Confirm the recovery first.');recordTransfer(db,l,-v.amount,v.reference,{date:v.date,reason:v.reason,method:v.method})}),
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
            <Info title={r.name} sub={[money(r.amount), r.date, r.reason].filter(Boolean).join(' · ')} status={r.status}>
              {pending(r) && (
                <>
                  <button
                    onClick={() =>
                      manualTransfer({db,form,commit,remote},by(rows,r.item),r)
                    }
                  >
                    Approve payout
                  </button>
                  <button
                    onClick={()=>form('Reject payout',[note],v=>commit('Payout rejected · '+r.name,()=>Object.assign(r,{status:'Rejected',reason:v.reason})))}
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
          rows={history}
          render={(r) => (
            <Info
              title={r.name + ' · ' + money(r.amount)}
              sub={[by(people,r.payee||by(rows,r.item)?.user)?.name,r.date,r.method,r.reference,r.reason].filter(Boolean).join(' · ')}
              status={r.item ? (r.amount < 0 ? 'Recovery' : 'Payment') : 'Adjustment'}
            >{remote&&r.mediaId&&<button onClick={()=>remote.download(r.mediaId)}>View transfer proof</button>}</Info>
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
    'Cash flow': ['receipts','payouts','paidExpenses','reimbursements','cash'],
    'Sales performance': ['booked', 'settled', 'receipts', 'outstanding'],
    Commissions: ['commissions','developers','payouts','pending','recovery'],
    Expenses: ['projectCosts','overhead','expenses','dueExpenses','reimbursements'],
  }
  const accounts=projectAccounts(db,prefix)
  const fields=['received','balance','marketing','development','cost','due','profit']
  const labels=['Received','Balance','Marketing','Development','Project costs','Payouts due','Profit']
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
      <div className="fpStats"><Stats items={keys.map((k) => [headings[k], money(values[k]), prefix || 'All time'])} /></div>
      <p>
        Booked sales include approved quotes. Paid sales require full verified payment and Admin confirmation.
      </p>
      <details className="acCard">
        <summary>Project profitability · {accounts.length} {accounts.length===1?'invoice':'invoices'}</summary>
        <p>By invoice date, including all activity to date. Profit uses confirmed sales less earned fees and approved project costs. Overhead is separate.</p>
        <button onClick={()=>exportRows('Project-accounts',[['Salon','Invoice',...labels],...accounts.map(r=>[r.name,r.id,...fields.map(f=>r[f])])])}>Export project accounts</button>
        <div className="acScroll acComparison" tabIndex={0} role="region" aria-label="Project balances">
          <table><thead><tr><th>Salon</th>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
          <tbody>{accounts.map(r=><tr key={r.id}><td>{r.name}</td>{fields.map((f,i)=><td key={f} data-label={labels[i]}>{money(r[f])}</td>)}</tr>)}</tbody></table>
        </div>
      </details>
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

export function ProjectPay({sale,project}){
 const {db,form,commit,remote}=useAdmin()
 const invoice=by(db.a.invoices,sale.id)
 const lines=ledger(db).filter(l=>l.source===project?.id||l.source===db.s.payments.find(r=>r.sale===sale.id)?.id)
 return <div className="pjPay">
 {!invoice?.paidAt&&(fullyPaid(db.a,invoice)?<button className="pjBtn" onClick={()=>commit('Project marked paid · '+sale.id,()=>markPaid(db,invoice,day()))}>Mark project paid</button>:<RecordLinkForInvoice id={sale.id}/>)}
 {lines.map(l=><div className="pjLine" key={l.id}><span>{l.role} · {money(l.amount)}{l.received>0&&<small> · Paid {money(l.received)}</small>}</span>
 {l.available>0?<button className="pjBtn" onClick={()=>manualTransfer({form,commit,db,remote},l)}>Record transfer · {money(l.available)}</button>:<small>{l.received>=l.amount?'Paid':l.lockReason||'Pending approval'}</small>}</div>)}
 </div>
}
function RecordLinkForInvoice({id}){
 const {go}=useAdmin()
 return <button className="pjBtn" onClick={()=>go('invoices',id)}>Review invoice</button>
}
