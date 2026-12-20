// Money enters and leaves the UI in INR. Compare and aggregate in whole paise.
export const paise = n => Math.round(n * 100)
export const validMoney = n => Number.isFinite(n) && n !== 0 &&
  Number.isSafeInteger(paise(n)) && paise(n) / 100 === n
export const sumMoney = (rows, get = row => row.amount) =>
  rows.reduce((n, row) => n + paise(get(row) || 0), 0) / 100
export const referenceKey = value => typeof value === 'string'
  ? value.normalize('NFKC').toUpperCase().replace(/\s/g,'') : ''
export const methods = ['Bank transfer','UPI','Cash','Cheque']
export const categories = ['Travel','Domain & hosting','Software subscriptions','Marketing','Equipment','Office','Other']
export const approvalDue = e => e.claimant && e.status === 'Approved' && !e.reimbursement
export const expenseState = e => e.reimbursement ? 'Reimbursed' : approvalDue(e) ? 'Awaiting reimbursement' : e.status
export function expenseSummary(rows, period='') {
  const selected=rows.filter(e=>e.date.startsWith(period))
  const approved=selected.filter(e=>e.status==='Approved')
  return {
    submitted:sumMoney(selected.filter(e=>e.status==='Pending')),
    approved:sumMoney(approved),
    projects:sumMoney(approved.filter(e=>e.project && e.project!=='overhead')),
    overhead:sumMoney(approved.filter(e=>!e.project || e.project==='overhead')),
    due:sumMoney(approved.filter(approvalDue)),
    reimbursed:sumMoney(rows.filter(e=>e.reimbursement?.date.startsWith(period))),
    paid:sumMoney(approved.filter(e=>!e.claimant))
  }
}
export function csvText(rows){
  return '\ufeff'+rows.map(row=>row.map(value=>{
    const text=String(value??'')
    const safe=typeof value==='string' && /^\s*[=+@-]/.test(text)?"'"+text:text
    return '"'+safe.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
}
export function exportRows(name,rows){
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([csvText(rows)],{type:'text/csv;charset=utf-8'}))
  link.href=url
  link.download='ApplePai-'+name+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
export function referenceUsed(a,ref){
  const key=referenceKey(ref)
  return a.payouts.some(r=>referenceKey(r.reference)===key) ||
    a.receipts.some(r=>r.status!=='Rejected' && referenceKey(r.reference)===key) ||
    a.expenses.some(e=>e.reimbursement && referenceKey(e.reimbursement.reference)===key)
}
