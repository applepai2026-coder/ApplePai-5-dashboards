import { mobile } from '../mobile'
import { CRM } from '../business'
import { day, money } from '../distributor/data'
import { SharePayment } from '../ProjectUI'
import { approveSale } from './model'
import { check, note, opts, useAdmin } from './ui'

const optional = { required:false }
const choice = [['','Select marketing owner'],['self','Myself · no marketing fee']]

export function useAssignment(){
  const {form,db,remote,tell}=useAdmin()
  return function assign(row,after){
    const create=!row
    const distributors=db.a.users.filter(u=>u.role==='Distributor'&&u.status==='Active')
    const fields=create?[
      ['name','Salon'],['owner','Owner'],['phone','Mobile number','tel'],
      ['city','City','text','',optional],['area','Area'],
      ['map','Google Maps link','url','',optional],['branches','Branches','number',1,{min:1,max:9999}]
    ]:[]
    fields.push(['seller','Marketing owner',[...choice,...opts(distributors)]])
    form(create?'New salon project':'Assign · '+row.lead.name,fields,async v=>{
      if(create)check(mobile(v.phone),'Enter a valid 10-digit Indian mobile number.')
      await remote.project({...v,id:row?.lead.id,action:create?'create':row.enquiry?'convert':'assign'})
      tell(create?'Salon project created':'Marketing assigned')
      after?.()
    },create?'Create and assign':'Confirm assignment')
  }
}

export default function SaleActions({row,openAssigned}){
  const {remote,form,commit,db,go,tell}=useAdmin()
  const assign=useAssignment()
  const {lead:l,sale,project,task,meeting,visit,enquiry,status}=row
  const id=l.id
  if(!remote?.project||row.standalone)return null
  const mine=l.seller===remote.me.id&&l.adminSeller===remote.me.id&&!task
  function confirm(title,action,fields=[],data={}){
    form(title+' · '+l.name,fields,async v=>{
      await remote.project({...v,...data,id,action})
      tell(l.name+' · '+(data.status||({meeting:'Meeting saved',reject:'Project rejected',start:'Sale started',quote:'Awaiting approval',reopen:'Project reopened'})[action]))
    },title)
  }
  if(enquiry)return enquiry.status==='New'?<>
    <button className="acPrimary" onClick={()=>assign(row,openAssigned)}>Accept and assign</button>
    <button onClick={()=>form('Close enquiry · '+l.name,[note],({reason})=>commit('Enquiry closed · '+l.name,()=>{
      Object.assign(enquiry,{status:'Closed',reason})
    }),'Close enquiry')}>Close enquiry</button>
  </>:null
  if(l.rejectedAt)return mine&&!db.s.deals.some(d=>d.lead===id)&&!db.s.tasks.some(t=>t.lead===id)?
    <button onClick={()=>confirm('Reopen project','reopen',[note])}>Reopen project</button>:null
  if(sale?.status==='Rejected')return null
  const canReject=mine&&!project&&!sale?.paidAt&&!sale?.captured&&(!sale||!db.a.receipts.some(r=>r.invoice===sale.id))&&(l.saleStarted||meeting||visit||sale)
  const decision=value=><button onClick={()=>confirm(value==='Negotiation'?'Negotiating':value,'stage',[],{status:value})}>{value==='Negotiation'?'Negotiating':value}</button>
  return <>
    {!sale&&!task&&!meeting&&!visit&&!l.saleStarted&&<button className={mine?'':'acPrimary'} onClick={()=>assign(row)}>{l.seller?'Reassign':'Assign marketing'}</button>}
    {!sale&&mine&&<>
      {status==='Assigned'&&<button className="acPrimary" onClick={()=>confirm('Start sale','start')}>Start sale</button>}
      {meeting&&<button className="acPrimary" onClick={()=>confirm('Mark visited','stage',[['notes','Visit notes','textarea','',{maxLength:1500}]],{status:'Visited'})}>Mark visited</button>}
      {(status==='Started'||meeting)&&<button className={meeting?'':'acPrimary'} onClick={()=>confirm(meeting?'Reschedule':'Schedule meeting','meeting',[
        ['date','Meeting date','date',meeting?.date>=day()?meeting.date:day(),{min:day()}],
        ['time','Time (IST)','time',meeting?.time]
      ])}>{meeting?'Reschedule':'Schedule meeting'}</button>}
      {visit&&!meeting&&<>
        {status!=='Negotiating'&&decision('Negotiation')}
        {status!=='Interested'&&decision('Interested')}
        {status!=='Not interested'&&decision('Not interested')}
        {['Negotiating','Interested'].includes(status)&&<button className="acPrimary" onClick={()=>confirm('Ready for payment','quote',[
          ['scope','Agreed scope','textarea','Salon CRM · Admin, Manager, Staff and public website',{maxLength:1500}],
          ['confirm','Owner agreed to branch pricing of ₹38,000 / ₹60,000 / ₹70,000 plus a required domain and selected add-ons','checkbox']
        ])}>Ready for payment</button>}
      </>}
    </>}
    {sale?.status==='Pending'&&<>
      <button className="acPrimary" onClick={()=>form('Approve conversion · '+l.name,[
        ['scope','Scope','textarea',sale.scope||CRM.name,{readOnly:true}],
        ['price','Provisional 2–5 branch rate (₹) · Final price by owner plan','number',CRM.price,{readOnly:true}]
      ],()=>commit('Approved conversion · '+l.name,()=>approveSale(db,sale)),'Approve owner registration')}>Approve conversion</button>
      <button onClick={()=>form('Reject conversion · '+l.name,[note],({reason})=>commit('Rejected conversion · '+l.name,()=>{
        Object.assign(sale,{status:'Rejected',reason})
      }),'Reject conversion')}>Reject conversion</button>
    </>}
    {sale?.status==='Approved'&&sale.paidAt&&sale.ownerRequired&&<SharePayment sale={sale} remote={remote} number={'91'+mobile(l.phone)}/>}
    {sale?.status==='Approved'&&!sale.paidAt&&<>
      {!sale.ownerRequired&&!remote.checkoutEnabled&&!sale.captured&&<small>Manual transfer only · Verify the customer receipt before confirming payment.</small>}
      <SharePayment key={sale.id} remote={remote} sale={sale} number={mobile(l.phone)?'91'+mobile(l.phone):''}/>
      <button onClick={()=>go('invoices',sale.id)}>Review invoice</button>
    </>}
    {canReject&&<button className="axDanger" onClick={()=>confirm('Reject project','reject',[note])}>Reject project</button>}
  </>
}
