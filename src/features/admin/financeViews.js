import {sumMoney,paise,approvalDue} from '../financeRules.js'
import {paid,pending,financial} from './model.js'

export function financeInbox({a}){
  return [
    ['Verify receipts','invoices?view=history&state=Pending',a.receipts.filter(pending)],
    ['Confirm full payment','invoices?state=Awaiting+confirmation',a.invoices.filter(i=>!i.paidAt&&paise(i.amount)===paise(paid(a,i.id)))],
    ['Payout requests','commissions?view=requests&state=Pending',a.requests.filter(pending)],
    ['Review expenses','expenses?state=Pending',a.expenses.filter(pending)],
    ['Reimburse claims','expenses?state=Awaiting+reimbursement',a.expenses.filter(approvalDue)]
  ].map(([label,path,rows])=>({label,path,count:rows.length,total:sumMoney(rows)}))
}

export function ledgerState(row){
  if(paise(row.received)>paise(row.eligible))return 'Recovery'
  if(row.lockReason||!row.eligible)return 'Locked'
  return paise(row.received)===paise(row.eligible)?'Paid':'Pending'
}

export function payoutTotals(rows){
  return {
    pending:sumMoney(rows,l=>Math.max(0,l.eligible-l.received)),
    paid:sumMoney(rows,l=>l.received),
    recovery:sumMoney(rows,l=>Math.max(0,l.received-l.eligible)),
    available:sumMoney(rows,l=>l.available)
  }
}

// A reporting day uses the previous six dates. A year uses its twelve months.
export function comparison(db,prefix,today){
  const daily=prefix.length===10, yearly=prefix.length===4
  const length=yearly?12:daily?7:6
  const anchor=daily?prefix:yearly?prefix+'-01-01':(prefix||today.slice(0,7))+'-01'
  return Array.from({length},(_,i)=>{
    const d=new Date(anchor+'T00:00:00Z')
    if(daily)d.setUTCDate(d.getUTCDate()-6+i)
    else d.setUTCMonth(yearly?i:d.getUTCMonth()-5+i)
    const key=d.toISOString().slice(0,daily?10:7)
    return [key,financial(db,key)]
  })
}

export function invoiceReview(a,id){
  const rows=a.receipts.filter(r=>r.invoice===id)
  const pendingRows=rows.filter(pending)
  const receipts=rows.filter(r=>r.status==='Verified')
  const gross=sumMoney(receipts.filter(r=>r.amount>0))
  const reversed=-sumMoney(receipts.filter(r=>r.amount<0))
  return {gross,reversed,
    pending:sumMoney(pendingRows.filter(r=>r.amount>0)),
    reversing:-sumMoney(pendingRows.filter(r=>r.amount<0)),
    net:(paise(gross)-paise(reversed))/100}
}
