import {cloneElement,useEffect,useRef,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import AccessScreen from './AccessScreen'
import InspectDashboard from './InspectDashboard'
import {loginAlias} from './mobile'
const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key}=import.meta.env
const client=url&&key?createClient(url,key):null
const style={padding:18,borderRadius:18,background:'Canvas',color:'CanvasText',boxShadow:'0 4px 24px #1232',display:'grid',gap:12}
export default function Business({role,children}){
  const [snapshot,set]=useState(null), [session,login]=useState(null), [message,say]=useState(''), [busy,wait]=useState(false)
  const [change,requireChange]=useState(false),[inspection,inspect]=useState(null)
  const active=useRef(null)
  const lock=useRef(false), generation=useRef(0)
  useEffect(()=>{
    if(!client)return
    const {data}=client.auth.onAuthStateChange((event,value)=>{
      if(event==='TOKEN_REFRESHED')return
      if(event==='SIGNED_IN'&&value?.user.id===active.current)return
      active.current=value?.user.id
      generation.current++
      inspect(null);requireChange(false);set(null);login(value);say('')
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
      if(result.changeRequired)requireChange(true)
      if(result.data)set(result)
      else if(result.revision)set(prev=>prev&&({...prev,revision:result.revision}))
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
    const {phone,password,confirm}=Object.fromEntries(new FormData(e.currentTarget))
    if(change){
      if(password!==confirm)return say('Passwords do not match.')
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
    reset:target=>request({op:'reset',target,revision:snapshot.revision}),
    inspect:async target=>{
      try{const result=await request({op:'inspect',target});inspect(result.inspection)}catch{}
    },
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
  if(!snapshot)return <AccessScreen key={String(change)} {...{change,role,submit,busy,message,session,controls}} configured={!!client}/>
  if(inspection)return <InspectDashboard inspection={inspection} exit={()=>{inspect(null);refresh()}}/>
  return <>
    {cloneElement(children,{remote})}
    <details style={{...style,position:'fixed',right:10,bottom:'calc(88px + env(safe-area-inset-bottom))',padding:9,zIndex:9999,fontSize:13}}>
      <summary style={{cursor:'pointer'}}>{busy?'Saving…':message||'Account'}</summary>
      <div style={style}>{snapshot.me.name}{controls}</div>
    </details>
  </>
}
