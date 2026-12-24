import test from 'node:test'
import assert from 'node:assert/strict'
import {phase,balance,saleKind} from '../src/features/saleStatus.js'
test('Purchase, development and handover remain distinct from payout',()=>{
 const sale={paidAt:'2026-12-01'}
 assert.equal(phase({},null,{registered_at:true}),'Owner registered')
 assert.equal(phase(sale,{status:'In progress'}),'Under development')
 assert.equal(phase({...sale,outForSetupAt:true}),'Out for setup')
 assert.equal(phase({...sale,handoverVerified:true}),'Handover complete')
 assert.equal(phase({...sale,handoverVerified:true,paymentHold:true}),'Payment under review')
 assert.equal(balance(4000,1500),2500)
 assert.equal(balance(2000,3000),0)
})
test('Sales channels respect seller and referral attribution',()=>{
 assert.equal(saleKind({partner:'p'},'Partner','p'),'Self')
 assert.equal(saleKind({partner:'p'},'Distributor','d'),'Partners')
 assert.equal(saleKind({partner:'d',marketing:'distributor'},'Admin','a'),'Distributors')
 assert.equal(saleKind({partner:'admin'},'Admin','a'),'Self')
 assert.equal(saleKind({partner:'p',referrer:'o'},'Partner','p'),'Owners')
})
