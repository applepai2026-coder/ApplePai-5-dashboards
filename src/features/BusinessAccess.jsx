import {SaleProgress} from './SaleProgress'
import {BriefProvider} from './ProjectBrief'
import './ownerDesk.css'
import {assemblePages,knownParts,projectBase} from './businessSnapshot'

import {ShieldCheck,X} from 'lucide-react'
import {watchBusiness} from './liveBusiness'
import {changesFor} from './businessChanges'
import {sendBusiness} from './businessTransport'
import {cloneElement,useEffect,useRef,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import AccessScreen from './AccessScreen'
import AdminVerification from './AdminVerification'
import {ResetAccess} from './ManageAccess'
import InspectDashboard from './InspectDashboard'
import {loginAlias} from './mobile'
const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key}=import.meta.env
const client=url&&key?createClient(url,key):null
export default function Business({role,children}){
  const [snapshot,set]=useState(null), [session,login]=useState(null), [message,say]=useState(''), [busy,wait]=useState(false)
  const [change,requireChange]=useState(false),[inspection,inspect]=useState(null)
  const [mfa,verify]=useState(null)
  const active=useRef(null)
  const account=useRef(null)
  useEffect(()=>{
    if(message!=='Saved')return
    const timeout=setTimeout(()=>say(''),2300)
    return ()=>clearTimeout(timeout)
  },[message])
  const latest=useRef(null), sequence=useRef(0), dirty=useRef(new Set())
  const [syncNote,note]=useState(''),[deferred,defer]=useState(null)
  const [offline,disconnected]=useState(()=>!navigator.onLine)
  const uploads=useRef(new WeakMap())
  const retryDialog=useRef(null),decision=useRef(null)
  useEffect(()=>{
    const update=()=>disconnected(!navigator.onLine)
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return ()=>{
      window.removeEventListener('online',update)
      window.removeEventListener('offline',update)
      decision.current?.(false)
    }
  },[])
  function finishRetry(again){
    decision.current?.(again)
    decision.current=null
    retryDialog.current?.close()
  }
  const editing=()=>{
    for(const form of dirty.current)if(!form.isConnected)dirty.current.delete(form)
    return dirty.current.size>0||!!document.querySelector('dialog[open],[role="dialog"] form')
  }
  useEffect(()=>{
    function mark(e){
      const form=e.target.form
      if(form&&snapshot&&!e.target.matches('input[type=search]'))dirty.current.add(form)
    }
    function protect(event){
      if([...dirty.current].some(form=>form.isConnected)){
        event.preventDefault()
        event.returnValue=''
      }
    }
    window.addEventListener('beforeunload',protect)
    document.addEventListener('input',mark,true)
    return ()=>{
      document.removeEventListener('input',mark,true)
      window.removeEventListener('beforeunload',protect)
    }
  },[!!snapshot])
  useEffect(()=>{
    if(!deferred)return
    const tick=setInterval(()=>{
      if(!lock.current&&!editing()){
        set(old=>old&&old.revision<deferred.revision?deferred:old)
        defer(null);note('')
      }
    },500)
    return ()=>clearInterval(tick)
  },[deferred])
  const lock=useRef(false), generation=useRef(0)
  useEffect(()=>{
    if(!client)return
    const {data}=client.auth.onAuthStateChange((event,value)=>{
      if(event==='TOKEN_REFRESHED'||event==='MFA_CHALLENGE_VERIFIED')return
      if(event==='SIGNED_IN'&&value?.user.id===active.current)return
      active.current=value?.user.id
      finishRetry(false);uploads.current=new WeakMap()
      generation.current++;sequence.current++;lock.current=false;wait(false);dirty.current.clear();defer(null);note('')
      inspect(null);requireChange(false);verify(null);set(null);login(value);say('')
    })
    return ()=>{generation.current++;data.subscription.unsubscribe()}
  },[])
  async function request(body,background=false){
    if(lock.current){
      if(background){if(latest.current)latest.current.missed=true;return}
      throw Error('Please wait for the current operation.')
    }
    if(!background&&navigator.onLine===false&&body.op!=='load'){
      throw Error('You are offline. Reconnect and submit again.')
    }
    if(!background){lock.current=true;wait(true);say('');sequence.current++}
    const seq=sequence.current
    const current=generation.current
    try{
      const {data}=await client.auth.getSession()
      if(!data.session||data.session.user.id!==session.user.id)throw Error('Please sign in again.')
      const valid=()=>generation.current===current&&seq===sequence.current
      const expires=Date.now()+600000
      const base=background?(deferred||snapshot):snapshot
      const paged=!body.inspectId&&['load','project','save','expense','bug'].includes(body.op)
      const send=payload=>sendBusiness({...payload,role},data.session.access_token,valid)
      const payload=paged?{...body,syncFormat:1,known:knownParts(base)}:body
      let response
      while(!response){
        try{
          const first=await send(payload)
          try{
            response=await assemblePages(first,base,send,valid)
          }catch(error){
            // A later page may have failed after a protected write committed.
            // Reuse its receipt rather than submitting a second mutation.
            if(body.requestId&&first.res.ok)error.uncertain=true
            throw error
          }
        }catch(e){
          if(!valid()||!e.uncertain||!body.requestId||!retryDialog.current||Date.now()>expires)throw e
          retryDialog.current.showModal()
          const again=await new Promise(resolve=>{decision.current=resolve})
          if(!again||Date.now()>expires)throw e
        }
      }
      const {res,result}=response
      if(generation.current!==current||seq!==sequence.current){if(background)return;throw Error('Session changed.')}
      if(res.ok&&(result.changeRequired||result.mfa)){
        set(null);inspect(null);defer(null);requireChange(!!result.changeRequired);verify(result.mfa||null)
        return result
      }
      if(!res.ok){
        if([401,410].includes(res.status)||(res.status===403&&body.op==='load')){
          set(null);inspect(null);defer(null);requireChange(false);verify(null);say(result.error)
        }
        if(res.status===409)note('Newer changes available · review before retrying')
        throw Object.assign(Error(result.error),{status:res.status})
      }
      if(result.data&&body.inspectId)inspect(previous=>previous?.me.id===body.inspectId?result.inspection:previous)
      if(result.data){
        verify(null);requireChange(false)
        const lostAccess=role==='Developer'&&snapshot?.data.projects.some(old=>
          old.status==='Submitted'&&!result.data.projects.some(p=>p.id===old.id&&p.status==='Submitted'))
        const reassigned=role==='Partner'&&snapshot?.me.team!==result.me.team
        if(background&&editing()&&!lostAccess&&!reassigned){
          defer(result);note('Updates waiting · finish editing')
        }else{
          set(result);defer(null);note('');dirty.current.clear()
        }
      }else if(result.unchanged)note(deferred?'Updates waiting · finish editing':'')
      // Audit acknowledgements are never a new base for a stale data snapshot.
      return result
    }catch(e){
      if(generation.current!==current||seq!==sequence.current){if(background)return;throw e}
      if(background){note('Sync interrupted · retrying');return}
      say(e.message||'Unable to save. Please retry.')
      throw e
    }finally{
      if(!background&&generation.current===current){
        lock.current=false;wait(false)
        if(latest.current&&body.op!=='changePassword'&&(body.op!=='load'||latest.current.missed)){
          latest.current.missed=false
          latest.current.schedule?.()
        }
      }
    }
  }
  const refresh=()=>{
    if(snapshot&&editing()&&!window.confirm('Refresh and replace the current dashboard data? Finish editing first to keep unsaved changes.'))return
    return request({op:'load'}).catch(()=>{})
  }
  const start=()=>request({op:'load',start:true}).catch(()=>{})
  useEffect(()=>{if(session)start()},[session,role])
  useEffect(()=>{
    latest.current={...latest.current,read:()=>request({op:'load',inspectId:inspection?.me.id,revision:deferred?.revision??snapshot?.revision},true)}
  })
  const enabled=Boolean(session&&snapshot&&!change)
  useEffect(()=>{
    if(!enabled)return
    const cleanup=watchBusiness(client,session.user.id,()=>latest.current?.read())
    // The same queue handles local acknowledgements and remote invalidations.
    latest.current.schedule=cleanup.refresh
    return ()=>{latest.current.schedule=null;cleanup()}
  },[enabled,session,role])
  async function submit(e){
    e.preventDefault()
    const {phone,password,confirm}=Object.fromEntries(new FormData(e.currentTarget))
    if(change){
      if(password!==confirm)return say('Passwords do not match.')
      if(password.trim().length<12||new TextEncoder().encode(password).length>72||/^Ap!7[A-Za-z0-9_-]{24}$/.test(password))
        return say('Choose a new password with at least 12 characters and at most 72 bytes. Do not reuse the temporary password.')
      try{
        await request({op:'changePassword',password})
        await client.auth.signOut({scope:'local'})
        say('Password saved. Sign in again.')
      }catch(e){say(e.message)}
      return
    }
    const email=loginAlias(phone)
    if(!email)return say('Enter your 10-digit Indian mobile number.')
    wait(true)
    try{
      const {error}=await client.auth.signInWithPassword({email,password})
      if(error)say(error.status===429?'Too many attempts. Please wait before trying again.':'Check your mobile number and password.')
    }catch{say('Could not reach Supabase. Try again.')}finally{wait(false)}
  }
  const remote={...snapshot,refresh,previewStorage:request,
    account:<button className="pjBtn" type="button" onClick={()=>account.current.showModal()}><ShieldCheck aria-hidden="true"/>Account & security</button>,
    bug:args=>request({...args,op:'bug',revision:snapshot.revision,requestId:crypto.randomUUID()}),
    expense:args=>request({...args,op:'expense'}),
    project:args=>request({...args,base:projectBase(snapshot.data,args.action,args.id),op:'project',revision:snapshot.revision,requestId:crypto.randomUUID()}),
    salesIndex:()=>request({op:'owner',id:'directory',action:'salesIndex'},true),
    briefIndex:()=>request({op:'owner',id:'directory',action:'briefIndex'},true),
    network:()=>request({op:'owner',action:'network',id:'network'},true),
    deliveries:()=>request({op:'owner',id:'directory',action:'deliveries'},true),
    directory:()=>request({op:'owner',id:'directory',action:'directory'},true),
    owner:(id,action,args)=>request({...args,op:'owner',id,action}),
    link:id=>request({op:'link',id}),
    vault:(id,action,value,version)=>request({op:'vault',id,action,value,version}),
    proof:async mediaId=>(await request({op:'download',mediaId,preview:true})).url,
    vaultRequests:()=>request({op:'vaultRequests'}),
    accessHistory:before=>request({op:'accessHistory',before}),
    operations:()=>request({op:'operations'}),
    accountInfo:target=>request({op:'accountInfo',target}),
    endSessions:async target=>{
      await request({op:'endSessions',target})
      if(target===snapshot.me.id){
        set(null);inspect(null);defer(null)
        await client.auth.signOut({scope:'local'})
      }
    },
    reset:target=>request({op:'reset',target,revision:snapshot.revision}),
    inspect:async target=>{
      try{const result=await request({op:'inspect',target});inspect(result.inspection)}catch{}
    },
    save:async(data)=>{
      const changes=changesFor(role,snapshot.data,data)
      if(!changes.length){dirty.current.clear();return}
      await request({op:'save',revision:snapshot.revision,changes,requestId:crypto.randomUUID()})
      if(role!=='Admin')say('Saved')
    },
    upload:async(file,folder)=>{
      if(file.size>3000000)throw Error('Choose a file up to 3 MB.')
      const owner=generation.current
      let ticket=uploads.current.get(file)
      if(!ticket||ticket.folder!==folder){
        ticket={folder,requestId:crypto.randomUUID()}
        uploads.current.set(file,ticket)
      }
      if(ticket.id)return ticket.id
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=()=>reject(Error('Could not read file.'))
        reader.readAsDataURL(file)
      })
      if(owner!==generation.current)throw Error('Session changed.')
      ticket.id=(await request({op:'upload',file:encoded,folder,requestId:ticket.requestId})).mediaId
      return ticket.id
    },
    download:async mediaId=>{
      try{const result=await request({op:'download',mediaId});window.location.assign(result.url)}catch{}
    }
  }
  const controls=session&&<><button disabled={busy} onClick={refresh}>Refresh</button><button onClick={()=>client.auth.signOut({scope:'local'})}>Sign out</button></>
  if(!snapshot)return <AccessScreen key={String(change)} {...{change,role,submit,busy,message,session,controls}} configured={!!client}>
    {mfa&&<AdminVerification key={mfa} auth={client.auth} mode={mfa} onVerified={start} onExit={()=>client.auth.signOut({scope:'local'})}/>}
  </AccessScreen>
  if(inspection)return <InspectDashboard inspection={inspection} exit={()=>{inspect(null);refresh()}}/>
  return <>
    <SaleProgress key={snapshot.me.id} remote={remote}><BriefProvider remote={remote}>{cloneElement(children,{remote})}</BriefProvider></SaleProgress>
    {['Partner','Distributor','Developer'].includes(role)&&<PayoutWelcome key={snapshot.me.id} remote={remote}/>}
    <dialog ref={retryDialog} className="apDialog" aria-label="Connection interrupted" onCancel={e=>{e.preventDefault();finishRetry(false)}}>
      <strong>Waiting for confirmation</strong>
      <p>The connection dropped before we could confirm this change. Retry the same request safely, or check the latest records before submitting again.</p>
      <button type="button" onClick={()=>finishRetry(true)} disabled={offline}>{offline?'Waiting for connection…':'Retry'}</button>
      <button type="button" className="apQuiet" onClick={()=>finishRetry(false)}>Keep editing</button>
    </dialog>
    <dialog ref={account} className="apDialog pjAccount" aria-label="Account and security">
      <strong>{snapshot.me.name}</strong>
      <ResetAccess user={snapshot.me} remote={remote} self/>
      <button onClick={()=>{account.current.close();set(null);requireChange(true)}}>Change password</button>
      {controls}
      <button className="apQuiet" onClick={()=>account.current.close()}>Close</button>
    </dialog>
    {(offline||syncNote||message||busy)&&<div className="pjSync" role="status">
      {offline?'Offline · Changes need a connection':busy?'Syncing…':message||syncNote}
      {!offline&&!busy&&<button aria-label="Dismiss status" onClick={()=>{say('');note('')}}><X size={16}/></button>}
    </div>}
  </>
}

function PayoutWelcome({remote}){
 const box=useRef(),[error,tell]=useState(''),[busy,set]=useState(false)
 const key='applepai-bank-'+remote.me.id
 useEffect(()=>{
  let active=true
  if(!localStorage.getItem(key))remote.network().then(r=>{
   if(!active||!r)return
   if(r.bank)localStorage.setItem(key,'saved')
   else box.current?.showModal()
  }).catch(()=>{})
  return ()=>{active=false}
 },[key])
 async function save(e){
  e.preventDefault();set(true)
  try{
   await remote.owner('network','bank',{details:Object.fromEntries(new FormData(e.currentTarget))})
   localStorage.setItem(key,'saved')
   box.current.close()
  }catch(e){tell(e.message)}finally{set(false)}
 }
 return <dialog ref={box} className="odDialog" aria-label="Payout details">
 <form className="odCard" onSubmit={save}><strong>Where should we send your earnings?</strong>
 <label>Bank account name<input required name="name" maxLength={90} defaultValue={remote.me.name}/></label>
 <label>UPI ID<input required name="upi" placeholder="name@bank"/></label>
 <label>GPay / PhonePe mobile<input required name="phone" pattern="[6-9][0-9]{9}" defaultValue={String(remote.me.phone||'').slice(-10)}/></label>
 <small role="alert">{error}</small>
 <button className="odMain" disabled={busy}>Save payout details</button>
 <button type="button" onClick={()=>box.current.close()}>Set up later</button></form></dialog>
}
