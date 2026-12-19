import {useState} from 'react'
import {ShieldCheck} from 'lucide-react'

export default function AdminVerification({auth,mode,onVerified,onExit}){
  const [factor,setFactor]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const setup=mode==='enroll'
  async function run(action){
    if(busy)return
    setBusy(true)
    setError('')
    try{await action()}catch(e){
      setError(e.status===429?'Too many attempts. Wait before trying again.':
        'Verification failed. Check your device time and try a fresh code.')
    }finally{setBusy(false)}
  }
  async function factors(){
    const {data,error}=await auth.mfa.listFactors()
    if(error)throw error
    return data.all.filter(f=>f.factor_type==='totp')
  }
  function enroll(){
    run(async()=>{
      const existing=await factors()
      if(existing.some(f=>f.status==='verified'))return onVerified()
      for(const old of existing){
        if(old.status==='unverified'&&old.friendly_name==='ApplePai Admin'){
          const {error}=await auth.mfa.unenroll({factorId:old.id})
          if(error)throw error
        }
      }
      const {data,error}=await auth.mfa.enroll({factorType:'totp',issuer:'ApplePai',friendlyName:'ApplePai Admin'})
      if(error)throw error
      setFactor(data)
    })
  }
  function verify(event){
    event.preventDefault()
    const code=new FormData(event.currentTarget).get('code')
    run(async()=>{
      const selected=factor||(await factors()).find(f=>f.status==='verified')
      const {error}=await auth.mfa.challengeAndVerify({factorId:selected.id,code})
      if(error)throw error
      setFactor(null)
      await onVerified()
    })
  }
  return <>
    <h1>{setup?'Protect your account':'Verify your sign-in'}</h1>
    <p>{setup?'Add ApplePai to your authenticator app. Keep your setup key private.':'Enter the six-digit code from your authenticator app.'}</p>
    {factor&&<div className="apSetup">
      <img width="168" height="168" src={factor.totp.qr_code} alt="Authenticator setup QR code"/>
      <details><summary>Use a setup key instead</summary><code>{factor.totp.secret}</code></details>
    </div>}
    {setup&&!factor?<button type="button" disabled={busy} onClick={enroll}>Set up authenticator</button>:
    <form onSubmit={verify}>
      <label>Verification code<span className="apInput"><ShieldCheck size={18}/>
        <input required name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="6 digits"/>
      </span></label>
      <button className="apSubmit" disabled={busy}>{busy?'Verifying…':'Verify and continue'}</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
    <details><summary>Lost your authenticator?</summary><p>Contact the Supabase project owner for identity verification and factor recovery. A password reset alone keeps verification enabled.</p></details>
    <button type="button" disabled={busy} onClick={onExit}>Sign out</button>
  </>
}
