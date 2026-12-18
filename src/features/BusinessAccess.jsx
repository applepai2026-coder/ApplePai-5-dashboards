import {cloneElement,useEffect,useRef,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key}=import.meta.env
const client=url&&key?createClient(url,key):null
const style={padding:18,borderRadius:18,background:'Canvas',color:'CanvasText',boxShadow:'0 4px 24px #1232',display:'grid',gap:12}
export default function Business({role,children}){
  const [snapshot,set]=useState(null), [session,login]=useState(null), [message,say]=useState(''), [busy,wait]=useState(false)
  const active=useRef(null)
  const lock=useRef(false), generation=useRef(0)
  useEffect(()=>{
    if(!client)return
    const {data}=client.auth.onAuthStateChange((event,value)=>{
      if(event==='TOKEN_REFRESHED')return
      if(event==='SIGNED_IN'&&value?.user.id===active.current)return
      active.current=value?.user.id
      generation.current++
      set(null);login(value);say('')
    })
    return ()=>{generation.current++;data.subscription.unsubscribe()}
  },[])
  async function request(body){
    if(lock.current)throw Error('Please wait for the current operation.')
    lock.current=true;wait(true);say('')
    const current=generation.current
    try{
      const {data}=await client.auth.getSession()
      if(!data.session||data.session.user.id!==session.user.id)throw Error('Please sign in again.')
      const res=await fetch('/api/business',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({...body,role})})
      const result=await res.json()
      if(generation.current!==current)throw Error('Session changed.')
      if(!res.ok){
        if([401,403].includes(res.status))set(null)
        throw Error(result.error)
      }
      if(result.data)set(result)
      return result
    }catch(e){
      say(e.message||'Unable to save. Please retry.')
      throw e
    }finally{lock.current=false;wait(false)}
  }
  const refresh=()=>request({op:'load'}).catch(()=>{})
  useEffect(()=>{if(session)refresh()},[session,role])
  async function submit(e){
    e.preventDefault()
    const create=e.nativeEvent.submitter.value==='create'
    const form=Object.fromEntries(new FormData(e.currentTarget))
    wait(true)
    try{
      const {error,data}=await client.auth[create?'signUp':'signInWithPassword'](form)
      say(error?.message||(data.session?'':'Check your email to confirm your account, then sign in here.'))
    }catch{say('Could not reach Supabase. Try again.')}finally{wait(false)}
  }
  const remote={...snapshot,refresh,
    save:async(data)=>{await request({op:'save',revision:snapshot.revision,data});say('Saved')},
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
  if(!snapshot)return <main className="adl wrap inner" style={{maxWidth:460,margin:'8vh auto'}}>
    <h1>ApplePai · {role}</h1>
    {!client?<p>Business sign-in is awaiting server configuration.</p>:session?controls:
    <form onSubmit={submit} style={style}>
      <label>Email <input type="email" autoComplete="email" name="email" required/></label>
      <label>Password <input type="password" name="password" autoComplete="current-password" required/></label>
      <button disabled={busy} style={{background:'#154cdb',color:'white',borderRadius:14,padding:14}}>Sign in</button>
      <button disabled={busy} value="create">First visit · Create account</button>
      <small>Use your assigned email. Dashboard access requires an active membership.</small>
    </form>}
    <p role="status">{busy?'Connecting…':message}</p>
  </main>
  return <>
    {cloneElement(children,{remote})}
    <details style={{...style,position:'fixed',right:10,bottom:'calc(88px + env(safe-area-inset-bottom))',padding:9,zIndex:9999,fontSize:13}}>
      <summary style={{cursor:'pointer'}}>{busy?'Saving…':message||'Account'}</summary>
      <div style={style}>{session.user.email}{controls}</div>
    </details>
  </>
}
