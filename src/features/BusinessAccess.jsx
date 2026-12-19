import {watchBusiness} from './liveBusiness'
import {changesFor} from './businessChanges'
import {cloneElement,useEffect,useRef,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import AccessScreen from './AccessScreen'
import AdminVerification from './AdminVerification'
import {ResetAccess} from './ManageAccess'
import InspectDashboard from './InspectDashboard'
import {loginAlias} from './mobile'
const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key}=import.meta.env
const client=url&&key?createClient(url,key):null
const style={padding:18,borderRadius:18,background:'Canvas',color:'CanvasText',boxShadow:'0 4px 24px #1232',display:'grid',gap:12}
export default function Business({role,children}){
  const [snapshot,set]=useState(null), [session,login]=useState(null), [message,say]=useState(''), [busy,wait]=useState(false)
  const [change,requireChange]=useState(false),[inspection,inspect]=useState(null)
  const [mfa,verify]=useState(null)
  const active=useRef(null)
  const latest=useRef(null), sequence=useRef(0), dirty=useRef(new Set())
  const [syncNote,note]=useState(''),[deferred,defer]=useState(null)
  const editing=()=>{
    for(const form of dirty.current)if(!form.isConnected)dirty.current.delete(form)
    return dirty.current.size>0||!!document.querySelector('dialog[open],[role="dialog"] form')
  }
  useEffect(()=>{
    function mark(e){if(e.target.form)dirty.current.add(e.target.form)}
    document.addEventListener('input',mark,true)
    return ()=>document.removeEventListener('input',mark,true)
  },[])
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
      generation.current++;sequence.current++;lock.current=false;wait(false);dirty.current.clear();defer(null);note('')
      inspect(null);requireChange(false);verify(null);set(null);login(value);say('')
    })
    return ()=>{generation.current++;data.subscription.unsubscribe()}
  },[])
  async function request(body,background=false){
    if(lock.current){
      if(background)return
      throw Error('Please wait for the current operation.')
    }
    if(!background){lock.current=true;wait(true);say('');sequence.current++}
    const seq=sequence.current
    const current=generation.current
    try{
      const {data}=await client.auth.getSession()
      if(!data.session||data.session.user.id!==session.user.id)throw Error('Please sign in again.')
      const res=await fetch('/api/business',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({...body,role})})
      const result=await res.json()
      if(generation.current!==current||seq!==sequence.current){if(background)return;throw Error('Session changed.')}
      if(res.ok&&(result.changeRequired||result.mfa)){
        set(null);inspect(null);defer(null);requireChange(!!result.changeRequired);verify(result.mfa||null)
        return result
      }
      if(!res.ok){
        if([401,410].includes(res.status)||(res.status===403&&body.op==='load')){
          set(null);inspect(null);defer(null);requireChange(false);verify(null);say(result.error)
        }
        if(res.status===409)note('Newer changes available')
        throw Object.assign(Error(result.error),{status:res.status})
      }
      if(result.data&&body.inspectId)inspect(previous=>previous?.me.id===body.inspectId?result.inspection:previous)
      if(result.data){
        verify(null);requireChange(false)
        if(background&&editing()){
          defer(result);note('Updates waiting · finish editing')
        }else{
          set(result);defer(null);note('');dirty.current.clear()
        }
      }else if(result.unchanged&&!deferred)note('')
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
        if(body.op!=='changePassword'&&body.op!=='load')latest.current?.schedule?.()
      }
    }
  }
  const refresh=()=>request({op:'load'}).catch(()=>{})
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
      await request({op:'save',revision:snapshot.revision,changes})
      say('Saved')
    },
    upload:async(file,folder)=>{
      if(file.size>3000000)throw Error('Choose a file up to 3 MB.')
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=()=>reject(Error('Could not read file.'))
        reader.readAsDataURL(file)
      })
      return (await request({op:'upload',file:encoded,folder})).mediaId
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
    {cloneElement(children,{remote})}
    <details style={{...style,position:'fixed',right:10,bottom:'calc(88px + env(safe-area-inset-bottom))',padding:9,zIndex:9999,fontSize:13}}>
      <summary style={{cursor:'pointer'}}>{busy?'Saving…':message&&message!=='Saved'?message:syncNote||message||'Account'}</summary>
      <div style={style}>{snapshot.me.name}<ResetAccess user={snapshot.me} remote={remote} self/>{controls}</div>
    </details>
  </>
}
