import {useRef,useState} from 'react'

export function ResetAccess({remote,user}){
  const dialog=useRef(null)
  const [temporary,set]=useState('')
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  if(!remote||user.status!=='Active'||remote.me.id===user.id)return null
  async function reset(){
    wait(true)
    try{
      const result=await remote.reset(user.id)
      if(dialog.current?.open)set(result.temporary)
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  return <>
    <button type="button" onClick={()=>{fail('');set('');dialog.current.showModal()}}>Set or reset password</button>
    <dialog className="apDialog" ref={dialog} onClose={()=>set('')} onCancel={e=>{if(busy)e.preventDefault()}} aria-label="Manage password">
      <strong>{user.name} · {user.phone||'Mobile number required'}</strong>
      {temporary?<><p>Share this temporary password privately. It is shown only here. A new password is required at sign-in.</p><code>{temporary}</code></>:<>
        <p>Issue a temporary password? This replaces the previous password and ends dashboard access for earlier sessions.</p>
        <button type="button" disabled={busy||!user.phone} onClick={reset}>{busy?'Working…':'Issue password'}</button>
      </>}
      <button type="button" disabled={busy} onClick={()=>dialog.current.close()}>{temporary?'Done':'Cancel'}</button>
      <p role="alert">{error}</p>
    </dialog>
  </>
}
