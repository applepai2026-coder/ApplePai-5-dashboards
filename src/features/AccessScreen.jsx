import {useState} from 'react'
import {ArrowRight,Eye,EyeOff,ShieldCheck,Users,ChartNoAxesCombined,MapPin,CodeXml,CalendarDays,Layers,Wallet,Network,BriefcaseBusiness,LockKeyhole,GitBranch,Phone} from 'lucide-react'
import './access.css'

const roles={
  Admin:['Admin','Business overview','People, approvals and finances in one place.',ShieldCheck,Users,ChartNoAxesCombined],
  Distributor:['Distributor','Team operations','Organize salon leads and track team progress.',Network,BriefcaseBusiness,Users],
  Partner:['Marketing partner','Field sales','Find your next visit and follow up with salons.',MapPin,CalendarDays,Wallet],
  Developer:['Developer','Project delivery','Track milestones, feedback and handovers.',CodeXml,GitBranch,Layers]
}

export default function AccessScreen({role,change,submit,busy,message,session,controls,configured,children}){
  const [visible,toggle]=useState(false)
  const [title,area,description,Icon,Left,Right]=roles[role]
  return <main className="apAccess" data-role={role}>
    <section className="apPane">
      <div className="apScene">
        <div className="apBrand"><img src="/mark.svg" alt=""/>ApplePai</div>
        <div className="apOrbit" aria-hidden="true">
          <i/><i/><i/><b><Icon/></b><span><Left/></span><span><Right/></span>
        </div>
        <div className="apCaption"><strong>{area}</strong><p>{description}</p></div>
      </div>
      <div className="apLogin">
        <div className="apRole"><Icon size={16}/>{title}</div>
        {children||<>
        <h1>{change?'Set a new password':session?'Workspace access':'Welcome back'}</h1>
        <p>{change?'Choose at least 12 characters. For a voluntary change, sign in within the last 15 minutes.':session?'Refresh your access or sign out to switch accounts.':'Sign in to your '+title.toLowerCase()+' dashboard.'}</p>
        {!configured?<p role="alert">Sign-in needs server configuration.</p>:session&&!change?controls:
          <form onSubmit={submit}>
            {!change&&<label>Mobile number
              <span className="apInput"><Phone size={17}/><span>+91</span><input required autoComplete="username" name="phone" type="tel" inputMode="tel" placeholder="10-digit number" maxLength={18}/></span>
            </label>}
            <label>{change?'New password':'Password'}
              <span className="apInput"><LockKeyhole size={17}/>
                <input type={visible?'text':'password'} name="password" required minLength={change?12:1} autoComplete={change?'new-password':'current-password'} placeholder={change?'At least 12 characters':'Enter your password'}/>
                <button type="button" onClick={()=>toggle(v=>!v)} aria-label={visible?'Hide password':'Show password'}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button>
              </span>
            </label>
            {change&&<label>Confirm password<span className="apInput"><LockKeyhole size={17}/><input required name="confirm" type="password" autoComplete="new-password"/></span></label>}
            <button className="apSubmit" disabled={busy}>{busy?'Please wait…':change?'Save password':'Sign in'}<ArrowRight size={18}/></button>
          </form>}
        </>}
        <div role="status">{message}</div>
        {change?controls:!session&&<details><summary>Forgot your password?</summary><p>{role==='Partner'?'Ask your distributor or admin for a temporary password.':role==='Admin'?'Contact your Supabase project owner for account recovery.':'Ask your ApplePai admin for a temporary password.'}</p></details>}
      </div>
    </section>
  </main>
}
