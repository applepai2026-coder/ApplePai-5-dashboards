import test from 'node:test'
import assert from 'node:assert/strict'
import {directoryStats,messageTargets} from '../src/features/admin/peopleDesk.js'
import {matchesProject} from '../src/features/admin/projectIndex.js'

const owner={id:'owner',role:'Distributor',status:'Active'}
const dev={id:'dev',role:'Developer',status:'Active'}
const rep={id:'rep',role:'Partner',team:'a',status:'Active'}
test('People counts team sales independently of developer work and earnings',()=>{
  const db={
    a:{users:[owner,dev],requests:[],enquiries:[]},
    s:{partners:[rep],leads:[{id:'l',team:'a',seller:'rep'}],teams:[{id:'a',distributor:'owner'}],
      deals:[{id:'sale',lead:'l',partner:'rep',team:'a',marketing:'partner',status:'Approved',paidAt:'2026-12-18'}],
      payments:[{id:'payment',team:'a',partner:'rep',lead:'l',amount:3000,partnerAmount:7000,
        direct:true,eligible:3000,partnerEligible:7000,partnerFunded:2900.33,paid:3000}],
      visits:[],meetings:[],tasks:[]},
    d:{projects:[{id:'p',sale:'sale',status:'Submitted',developer:'dev',fee:10000,bugs:[{}, {fixedAt:10}]}]}
  }
  const stats=directoryStats(db)
  assert.equal(stats.team('a').done,1)
  assert.equal(stats.person('owner').paid,3000)
  assert.equal(stats.person('rep').due,4099.67)
  assert.equal(stats.person('dev').waiting,1)
  assert.equal(stats.person('dev').issues,1)
  assert.equal(stats.person('dev').due,0)
  assert.equal(matchesProject({team:{id:'a'}},{team:'b'}),false)
})
test('In-app messaging isolates the selected audience and excludes disabled users',()=>{
  const people=[owner,dev,rep,{...rep,id:'other',team:'b'},{...rep,id:'blocked',status:'Revoked'}]
  assert.deepEqual(messageTargets(people,'Team','a'),['rep'])
  assert.deepEqual(messageTargets(people,'Role','Partner'),['rep','other'])
  assert.deepEqual(messageTargets(people,'Individual','dev'),['dev'])
  assert.equal(messageTargets(people,'Broadcast').length,4)
})
