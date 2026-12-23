import {seal,reveal} from './vault.js'
import {check} from './domain.js'
import {businessDate} from '../src/features/projectRules.js'

function vaultKey(){
 const key=Buffer.from(process.env.APPLEPAI_VAULT_KEY||'','base64')
 check(key.length===32,503)
 return key
}
function url(value,privateLink=false){
 check(typeof value==='string'&&value.length<=(privateLink?2048:500)&&value.startsWith('https://'))
 let u
 try{u=new URL(value)}catch{check(false)}
 check(!u.username&&!u.password&&u.hostname.includes('.')&&(privateLink||!u.search&&!u.hash))
 return u
}
export function setupDetails(form){
 check(form&&typeof form==='object')
 const roles=['admin','manager','staff','client']
 const links=roles.map(role=>({role,link:url(form[role]).href}))
 check(new Set(links.map(x=>x.link)).size===4)
 const expiry=form.expiry
 check(typeof expiry==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(expiry)&&expiry>businessDate()&&Number.isFinite(Date.parse(expiry))&&new Date(expiry).toISOString().slice(0,10)===expiry)
 return {links,expiry}
}
export function protectSetup(form,id){
 const {links}=setupDetails(form)
 const reset=url(form.activation,true)
 check(reset.origin===new URL(links[0].link).origin&&!links.some(x=>x.link===reset.href))
 return seal(reset.href,'owner-setup:'+id,vaultKey())
}
export function prepareSetup(project,previous,sale){
 check(project.setupSeal===previous?.setupSeal,403)
 if(!sale?.ownerRequired){if(project.deliveries?.[0])delete project.deliveries[0].activation;return }
 const form=project.deliveries?.[0]
 if(project.status==='Submitted'&&previous?.status!=='Submitted'){
  project.setupSeal=protectSetup(form,project.id)
  delete form.activation
 }else if(previous?.setupSeal&&previous.deliveries?.[0]?.admin){
  check(['admin','manager','staff','client','expiry'].every(k=>form?.[k]===previous.deliveries[0][k]),409)
 }
}
export function activation(project){
 check(project.setupSeal,409)
 const link=reveal(project.setupSeal,'owner-setup:'+project.id,vaultKey())
 check(url(link,true).origin===new URL(project.handover.links.find(x=>x.role==='admin').link).origin,409)
 return link
}
