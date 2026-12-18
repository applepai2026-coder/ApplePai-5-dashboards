import test from 'node:test'
import assert from 'node:assert/strict'
import {initialAccounts} from './provision-business.js'
import {managedMember} from '../server/access.js'
import {mobile,loginAlias} from '../src/features/mobile.js'
import {members,scope} from '../server/domain.js'
const fixture={APPLEPAI_ADMIN_NAME:'Test Admin',APPLEPAI_ADMIN_PHONE:'9000000001',APPLEPAI_PARTNER_PHONE:'9000000002',APPLEPAI_DEVELOPER_PHONE:'9000000003',APPLEPAI_DISTRIBUTOR_PHONE:'9000000004'}
test('username normalization preserves Indian mobile numbers and rejects non-numbers',()=>{
 assert.equal(mobile('+91 90000-00001'),'9000000001')
 assert.equal(loginAlias('919000000001'),loginAlias('9000000001'))
 assert.equal(loginAlias('12345'),'')
 assert.throws(()=>initialAccounts({...fixture,APPLEPAI_PARTNER_PHONE:'+91 9000000001'}))
 assert.throws(()=>initialAccounts({}))
})
test('provisioning maps one active partner to one distributor, with separate admin and developer',()=>{
 const db=initialAccounts(fixture)
 const [admin,dist,dev,partner]=members(db)
 assert.equal(admin.name,'Test Admin')
 assert.equal(scope(db,dist,{}).partners[0].id,partner.id)
 assert.equal(managedMember(db,dist,partner.id).role,'Partner')
 for(const m of [dist,dev,partner])assert.equal(managedMember(db,admin,m.id).id,m.id)
 assert.ok(!JSON.stringify(db).includes('password'))
})
test('view and reset limits exclude unrelated, suspended and privileged accounts',()=>{
 const db=initialAccounts(fixture)
 const [admin,dist,dev,partner]=members(db)
 for(const actor of [partner,dev])for(const target of members(db))assert.throws(()=>managedMember(db,actor,target.id))
 for(const target of [admin,dev,dist])assert.throws(()=>managedMember(db,dist,target.id))
 db.s.teams[0].distributor='elsewhere'
 assert.throws(()=>managedMember(db,dist,partner.id))
 db.s.partners[0].status='Suspended'
 assert.throws(()=>managedMember(db,admin,partner.id))
})
