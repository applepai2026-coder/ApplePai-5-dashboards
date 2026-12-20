import {useRef,useState} from 'react'
import {ArrowDownToLine,ReceiptText,Plus,Paperclip,CheckCircle2,Clock3} from 'lucide-react'
import {Period,Tabs} from './ProjectUI'
import {categories,expenseState,expenseSummary,exportRows,sumMoney,validMoney} from './financeRules'
import {day,money,dateText} from './distributor/data'
import './finance.css'

function Claim({remote,projects,onSaved}){
  const dialog=useRef(null),ticket=useRef(''),lock=useRef(false)
  const [busy,setBusy]=useState(false),[error,fail]=useState('')
  async function submit(e){
    e.preventDefault()
    if(lock.current)return
    lock.current=true
    const form=e.currentTarget
    const {file,...values}=Object.fromEntries(new FormData(form))
    setBusy(true)
    fail('')
    try{
      const amount=Number(values.amount)
      if(!validMoney(amount)||amount<=0||!values.vendor.trim())throw Error('Enter a vendor and a positive amount with up to two decimal places.')
      if(file?.size){
        if(file.size>1500000||!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type))
          throw Error('Use a PNG, JPEG, WebP or PDF up to 1.5 MB.')
        values.mediaId=await remote.upload(file,'expenses')
        values.proof=file.name
      }
      ticket.current ||= crypto.randomUUID()
      await remote.expense({...values,amount,requestId:ticket.current})
      ticket.current=''
      onSaved(values.date)
      form.reset()
      dialog.current.close()
    }catch(err){fail(err.message)}
    finally{lock.current=false;setBusy(false)}
  }
  return <>
    <button type="button" className="pjBtn pjPrimary" onClick={()=>dialog.current.showModal()}><Plus/>Submit expense</button>
    <dialog ref={dialog} className="apDialog" aria-label="Submit expense" onCancel={e=>{if(busy)e.preventDefault()}}>
      <form className="pjForm" onSubmit={submit} onChange={()=>{ticket.current='';fail('')}}>
        <strong>Expense reimbursement</strong>
        <small>Submit costs you paid for business work. Admin reviews each claim before reimbursement.</small>
        <fieldset disabled={busy}>
          <label>Amount (₹)<input name="amount" inputMode="decimal" type="number" min="0.01" step="0.01" required/></label>
          <label>Expense date<input type="date" name="date" defaultValue={day()} max={day()} required/></label>
          <label>Category<select name="category">{categories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Project<select name="project" required defaultValue=""><option value="" disabled>Choose a project</option>
            {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}<option value="overhead">Company overhead</option>
          </select></label>
          <label>Vendor<input name="vendor" autoComplete="off" required maxLength={140}/></label>
          <label>Notes (optional)<textarea name="notes" maxLength={600}/></label>
          <label>Receipt (optional, up to 1.5 MB)<input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"/></label>
        </fieldset>
        {error&&<p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy?'Submitting…':'Submit for review'}</button>
        <button className="apQuiet" type="button" disabled={busy} onClick={()=>dialog.current.close()}>Close</button>
      </form>
    </dialog>
  </>
}
export function PersonalFinance({remote}){
  const [tab,setTab]=useState(0),[period,setPeriod]=useState(day().slice(0,7))
  const [all,showAll]=useState(true),[message,note]=useState('')
  if(!remote?.data?.finance)return null
  const {finance,leads,projects}=remote.data
  const filter=rows=>rows.filter(r=>all||r.date.startsWith(period)).sort((a,b)=>b.date.localeCompare(a.date))
  const costs=filter(finance.expenses)
  const transfers=filter([...finance.transfers,...finance.expenses.filter(e=>e.reimbursement).map(e=>({
    ...e.reimbursement,name:'Reimbursement · '+e.vendor,id:e.id,amount:e.amount
  }))])
  const amounts=expenseSummary(costs)
  const entries=tab?costs:transfers
  function download(){
    const lines=tab?[['Expense date','Project','Vendor','Category','INR','Status','Reason','Reference'],
      ...costs.map(e=>[e.date,e.projectName,e.vendor,e.category,e.amount,expenseState(e),e.reason,e.reimbursement?.reference])]:
      [['Transfer date','Details','Method','Reference','INR','Reason'],...transfers.map(r=>[r.date,r.name,r.method,r.reference,r.amount,r.reason])]
    exportRows((tab?'Claims-':'Transactions-')+(all?'All':period),lines)
  }
  return <section className="fpPanel" aria-label="My finance records">
    <div className="fpBetween"><h3><ReceiptText size={19}/>My transactions</h3>
      <button className="pjBtn" onClick={download} disabled={!entries.length}><ArrowDownToLine/>CSV</button>
    </div>
    <Tabs options={['Transfer history','My expenses']} value={tab} onChange={i=>{setTab(i);note('')}}/>
    <div className="fpBetween">
      <button className="pjBtn" onClick={()=>showAll(!all)}>{all?'Filter by date':'Show all dates'}</button>
      {tab===1&&remote.expense&&<Claim remote={remote} projects={projects||leads||[]} onSaved={date=>{
        if(!date.startsWith(period))showAll(true)
        note('Expense submitted for Admin review.')
      }}/>}
    </div>
    {!all&&<Period value={period} change={setPeriod}/>}
    <small role="status">{message||((all?'All dates':'Selected period')+' · '+(tab?'By expense date':'By transfer date, including reimbursements'))}</small>
    <div className="fpTotals">
      {tab?<><span>Under review<b>{money(amounts.submitted)}</b></span><span>Approved, unpaid<b>{money(amounts.due)}</b></span></>:
        <><span>Transfers in<b>{money(sumMoney(transfers.filter(t=>t.amount>0)))}</b></span><span>Recoveries<b>{money(-sumMoney(transfers.filter(t=>t.amount<0))||0)}</b></span></>}
    </div>
    {!entries.length&&<p>{tab?'No expenses for this period.':'No recorded transfers for this period.'}</p>}
    {entries.map(e=><article className="fpEntry" key={e.id}>
      <div className="fpBetween"><b>{tab?e.category+' · '+e.vendor:e.name}</b><strong>{money(e.amount)}</strong></div>
      <small>{[dateText(e.date),tab?e.projectName:e.method,e.reason].filter(Boolean).join(' · ')}</small>
      {tab===1&&<span className="fpFlag">{e.reimbursement?<CheckCircle2 size={14}/>:<Clock3 size={14}/>}{expenseState(e)}</span>}
      {(e.reference||e.reimbursement)&&<small>Reference · {e.reference||e.reimbursement.reference}</small>}
      {tab===1&&e.mediaId&&!remote.readOnly&&remote.download&&<button className="pjBtn" onClick={()=>remote.download(e.mediaId)}><Paperclip/>View proof</button>}
    </article>)}
  </section>
}
