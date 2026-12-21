import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,scope,merge} from '../server/domain.js'
import {projectAction} from '../server/projects.js'
import {homeBucket,homeOrder,projectOrder,portfolio,earnings,totals,inPeriod} from '../src/features/distributor/portfolio.js'
import {businessDate} from '../src/features/projectRules.js'
import {approveSale} from '../src/features/admin/model.js'
import {managedMember} from '../server/access.js'

const today=businessDate()
const admin={role:'Admin',id:'admin',status:'Active',email:'admin@example.invalid'}
const dist={...admin,id:'d',role:'Distributor',name:'Sales'}
const rep={...dist,id:'p',role:'Partner',team:'t',phone:'9000000002'}
function fixture(){
 const db=assemble([],{})
 db.a.users=[admin,dist]
 db.s.teams=[{id:'t',distributor:'d'}, {id:'other',distributor:'x'}]
 db.s.partners=[rep]
 projectAction(db,admin,{action:'create',name:'Salon',phone:'9000000001',owner:'Test',area:'Test',branches:1,seller:'d'}, {})
 return db
}
const act=(db,me,action,data={})=>projectAction(db,me,{action,id:db.s.leads[0].id,...data},{})
const cards=db=>portfolio(scope(db,dist,{}))
test('Distributor intake, partner work, rejection and cross-team permissions',()=>{
 const db=fixture()
 assert.equal(cards(db)[0].bucket,0)
 assert.throws(()=>act(db,dist,'start'))
 act(db,dist,'assign',{seller:'p',team:'t',date:today})
 assert.equal(cards(db)[0].bucket,1)
 act(db,rep,'start')
 assert.equal(cards(db)[0].bucket,2)
 assert.throws(()=>act(db,dist,'reject',{reason:'Not mine'}))
 act(db,rep,'reject',{reason:'Closed'})
 assert.equal(cards(db)[0].bucket,6)
 assert.equal(cards(db)[0].rep.id,'p')
 assert.throws(()=>act(db,rep,'start'))
})
test('Self sales move to ready on request and cannot reject after payment activity',()=>{
 const db=fixture()
 act(db,dist,'assign',{seller:'self',team:'t'})
 assert.equal(cards(db)[0].bucket,1)
 act(db,dist,'start')
 act(db,dist,'meeting',{date:today,time:'12:30'})
 act(db,dist,'stage',{status:'Visited',notes:'Met owner'})
 act(db,dist,'stage',{status:'Interested'})
 act(db,dist,'quote',{scope:'Salon CRM'})
 assert.equal(cards(db)[0].bucket,3)
 approveSale(db,db.s.deals[0])
 const copy=structuredClone(db)
 act(copy,dist,'reject',{reason:'Owner declined'})
 assert.equal(cards(copy)[0].bucket,6)
 assert.equal(copy.a.invoices.length,0)
 db.a.receipts.push({invoice:db.s.deals[0].id,status:'Pending'})
 assert.throws(()=>act(db,dist,'reject',{reason:'Payment started'}))
})
test('Only gateway capture moves to Completed and proof is required for both shares',()=>{
 const db=fixture()
 const lead=db.s.leads[0].id
 db.s.deals.push({lead,id:'sale',status:'Approved',partner:'p',team:'t',paidAt:today})
 db.s.payments.push({id:'split',sale:'sale',lead,partner:'p',team:'t',direct:true,amount:3000,partnerAmount:7000,earnedAt:today,eligible:3000,partnerEligible:7000,paid:3000,partnerPaid:0})
 assert.equal(cards(db)[0].bucket,3)
 db.s.deals[0].captured=true
 assert.equal(cards(db)[0].bucket,4)
 assert.deepEqual(totals(earnings(cards(db),today.slice(0,7))),[10000,0,7000,3000,0,3000])
 db.s.payments[0].partnerPaid=7000
 db.a.payouts.push({item:'splitDistributor',amount:3000,mediaId:'proof1'})
 assert.equal(cards(db)[0].bucket,4)
 db.a.payouts.push({item:'splitPartner',amount:7000,mediaId:'proof2'})
 assert.equal(cards(db)[0].bucket,5)
 assert.equal(inPeriod(cards(db),'1990').length,0)
})
test('Distributor can activate and manage only a partner within their team',()=>{
 const db=fixture()
 const input=structuredClone(scope(db,dist,{}))
 input.partners.unshift({id:'new',team:'t',phone:'9000000004',status:'Active',email:'new@example.invalid',name:'Test'})
 const updated=merge(db,dist,{},input)
 assert.equal(managedMember(updated,dist,'new').role,'Partner')
 input.partners[0].team='other'
 assert.throws(()=>merge(db,dist,{},input))
})

test('Partner paid status depends only on personal payout and proof',()=>{
 const db=fixture()
 const personal=()=>portfolio(scope(db,rep,{}),true)
 assert.deepEqual(personal(),[])
 act(db,dist,'assign',{seller:'p',team:'t',date:today})
 const lead=db.s.leads[0].id
 db.s.deals.push({lead,id:'sale',status:'Approved',partner:'p',team:'t',paidAt:today,captured:true})
 db.s.payments.push({id:'split',sale:'sale',lead,partner:'p',team:'t',direct:true,amount:3000,partnerAmount:7000,earnedAt:today,eligible:3000,partnerEligible:7000,paid:0,partnerPaid:7000})
 assert.equal(personal()[0].bucket,4)
 db.a.payouts.push({item:'splitPartner',amount:7000,mediaId:'proof'})
 assert.equal(personal()[0].bucket,5)
 assert.equal(cards(db)[0].bucket,4)
 db.a.payouts.push({item:'splitDistributor',amount:3000,mediaId:'other'})
 assert.deepEqual(scope(db,rep,{}).finance.proofTotals,{splitPartner:700000})
})

test('Partner meeting decisions update both project boards once and preserve assignment boundaries',()=>{
 for(const [status,bucket] of [['Negotiation',7],['Interested',8],['Not interested',9],['Rejected',6]]){
  const db=fixture()
  act(db,dist,'assign',{seller:'p',team:'t',date:today})
  act(db,rep,'start')
  act(db,rep,'meeting',{date:today,time:'12:30'})
  const meetingId=db.s.meetings[0].id
  const action=status==='Rejected'?'reject':'stage'
  const payload={meetingId,status,reason:'Closed'}
  assert.throws(()=>act(db,dist,action,payload))
  assert.throws(()=>act(db,rep,action,{...payload,meetingId:'other'}))
  assert.throws(()=>act(db,rep,'stage',{meetingId,status:'No show'}))
  act(db,rep,action,payload)
  assert.equal(cards(db)[0].bucket,bucket)
  assert.equal(portfolio(scope(db,rep,{}),true)[0].bucket,bucket)
  assert.equal(db.s.meetings[0].status,bucket===6?'Cancelled':'Held')
  assert.throws(()=>act(db,rep,action,payload))
  if(bucket===7){
    act(db,rep,'stage',{status:'Interested'})
    assert.equal(cards(db)[0].bucket,8)
    assert.equal(db.s.visits.length,1)
  }
 }
})
test('A distributor can negotiate a visited self project before recording interest',()=>{
 const db=fixture()
 act(db,dist,'assign',{seller:'self',team:'t'})
 act(db,dist,'start')
 act(db,dist,'meeting',{date:today,time:'12:30'})
 act(db,dist,'stage',{status:'Visited',notes:'Visited salon'})
 for(const [status,bucket] of [['Negotiation',7],['Not interested',9],['Interested',8]]){
  act(db,dist,'stage',{status})
  assert.equal(cards(db)[0].bucket,bucket)
 }
 assert.equal(db.s.visits.length,1)
})

test('Home counts sales decisions as started while Projects retains the detailed tabs',()=>{
 assert.deepEqual(homeOrder,[0,1,2,3,4,5,6])
 assert.deepEqual(projectOrder,[0,1,2,7,8,9,3,4,5,6])
 assert.deepEqual(projectOrder.map(homeBucket),[0,1,2,2,2,2,3,4,5,6])
})
