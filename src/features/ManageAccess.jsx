import {useEffect,useRef,useState} from 'react'
import {ShieldCheck} from 'lucide-react'

export function ResetAccess({remote,user,self=false}){
  const dialog=useRef(null)
  const [temporary,set]=useState('')
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [info,show]=useState(null)
  const [action,confirm]=useState('')
  async function run(task){
    if(busy)return
    wait(true);fail('')
    try{await task()}catch(e){fail(e.message)}finally{wait(false)}
  }
  function open(){
    show(null);confirm('');set('')
    dialog.current.showModal()
    run(async()=>show(await remote.accountInfo(user.id)))
  }
  function apply(){
    run(async()=>{
      if(action==='reset'){
        const result=await remote.reset(user.id)
        if(dialog.current?.open)set(result.temporary)
      }else{
        await remote.endSessions(user.id)
        if(!self)show(await remote.accountInfo(user.id))
      }
      confirm('')
    })
  }
  useEffect(()=>{
    if(!temporary)return
    const clear=()=>{if(document.hidden)dialog.current?.close()}
    const timer=setTimeout(()=>dialog.current?.close(),60000)
    document.addEventListener('visibilitychange',clear)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',clear)}
  },[temporary])
  if(!remote||remote.readOnly||user.status!=='Active'||(remote.me.id===user.id)!==self||(!self&&user.role==='Admin'))return null
  const first=info?.status==='Awaiting first password'
  return <>
    <button type="button" onClick={open}>{self?'Security & sessions':remote.me.role==='Distributor'?'Generate or reset password':'Manage access'}</button>
    <dialog className="apDialog" ref={dialog} onClose={()=>{set('');show(null)}} onCancel={e=>{if(busy)e.preventDefault()}} aria-label="Account security">
      <div className="apSecurityTitle"><ShieldCheck size={21}/><strong>{user.name}</strong></div>
      <p>{user.phone||'Mobile number required'} · {user.role||'Partner'}</p>
      {temporary?<><p>Share privately after verifying identity. This password expires in 24 hours and must be changed at first sign-in. This view closes after 60 seconds or when you leave the tab.</p><code>{temporary}</code></>:
        action?<><p>{action==='reset'?'Issue a new temporary password? This replaces the previous password and ends earlier dashboard sessions.':'End dashboard access on every device? Unsaved work may be lost. A fresh sign-in will be required.'}</p>
          <button type="button" disabled={busy} onClick={apply}>{busy?'Working…':action==='reset'?'Issue password':'Sign out all devices'}</button>
          <button className="apQuiet" type="button" disabled={busy} onClick={()=>{confirm('');fail('')}}>Cancel</button></>:
        info?<><p role="status">{info.status} · {info.sessions} session{info.sessions===1?'':'s'} on record</p>
          {!self&&<button type="button" disabled={busy||!user.phone} onClick={()=>confirm('reset')}>{first?'Set up first sign-in':'Reset password'}</button>}
          {!first&&<button className="apQuiet" type="button" disabled={busy} onClick={()=>confirm('end')}>End all sessions</button>}
          {!!info.events.length&&<details><summary>Recent access history</summary>
            {info.events.map((e,i)=><p key={i}>{e.action}<small>{e.by} · {new Date(e.at).toLocaleString('en-IN')}</small></p>)}
          </details>}
        </>:busy&&<p role="status">Checking access…</p>}
      {!action&&<button className="apQuiet" type="button" disabled={busy} onClick={()=>dialog.current.close()}>Done</button>}
      {error&&<p role="alert">{error}</p>}
    </dialog>
  </>
}
