import {useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {MessageCircle,Phone,UsersRound,ArrowUpRight,ChevronRight,ShieldCheck} from 'lucide-react'
import {Tabs} from '../ProjectUI'
import {mobile} from '../mobile'
import {money} from '../distributor/data'
import {ResetAccess} from '../ManageAccess'
import {useAdmin,List} from './ui'
import {directoryStats} from './peopleDesk'
import {by,roles} from './model'
import './people.css'

function Contact({user}){
  const number=mobile(user.phone)
  return <div className="apdIdentity">
    <span aria-hidden="true">{user.name?.split(/\s+/).map(x=>x[0]).slice(0,2).join('')}</span>
    <div><h3>{user.name}</h3><small>{user.role} · {number||'No mobile'}</small></div>
    {number&&<>
      <a aria-label={'Call '+user.name} href={'tel:+91'+number}><Phone/></a>
      <a aria-label={'WhatsApp '+user.name} href={'https://wa.me/91'+number} target="_blank" rel="noreferrer"><MessageCircle/></a>
    </>}
  </div>
}

function Metrics({stats,dev}){
  return <dl className="apdCounts">
    {[[dev?'In progress':'Open sales',stats.active],[dev?'Submitted':'Awaiting payment',stats.waiting],
      [dev?'Completed':'Paid sales',stats.done]].map(([label,n])=>
      <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}
  </dl>
}

export function Accounts({initial,edit,status}){
  const {db,people,go,match,view,remote}=useAdmin()
  const [params]=useSearchParams()
  const [team,pickTeam]=useState(params.get('team')||'')
  const [role,pick]=useState(team?'Partner':initial||'')
  const [filter,select]=useState(params.get('status')||'')
  const [query,search]=useState('')
  const stats=directoryStats(db)
  const choices=['',...roles]
  const visible=people.filter(u=>{
    const group=by(db.s.teams,u.team)
    const text=[u.name,u.phone,u.area,u.email,group?.name,by(people,group?.distributor)?.name].join(' ')
    return match(u,text)&&text.toLowerCase().includes(query.toLowerCase().trim())&&(!filter||filter===u.status)&&(!team||team===u.team)
  })
  const rows=visible.filter(u=>!role||u.role===role).sort((a,b)=>Number(b.status==='Pending')-Number(a.status==='Pending')||a.name.localeCompare(b.name))
  return <section className="apd">
    <div className="apdBanner"><div><small>People</small><h2>{people.filter(x=>x.status==='Active').length} active accounts</h2></div>
      <button aria-pressed={filter==='Pending'} onClick={()=>{select(filter==='Pending'?'':'Pending');pick('');pickTeam('');search('')}}>
        {people.filter(x=>x.status==='Pending').length} pending <ChevronRight/></button></div>
    <Tabs options={choices.map(r=>(r||'All')+' · '+visible.filter(u=>!r||r===u.role).length)} value={choices.indexOf(role)} onChange={i=>{pick(choices[i]);pickTeam('')}}/>
    <div className="apdBar">
      <input type="search" placeholder="Name, phone or territory" aria-label="Search people" value={query} onChange={e=>search(e.target.value)}/>
      <select value={filter} aria-label="Account status" onChange={e=>select(e.target.value)}>
        <option value="">All statuses</option>{['Active','Pending','Suspended','Inactive','Revoked'].map(x=><option key={x}>{x}</option>)}
      </select>
      {role==='Partner'&&<select aria-label="Filter team" value={team} onChange={e=>pickTeam(e.target.value)}>
        <option value="">All teams</option>{db.s.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}
      <button className="acPrimary" onClick={()=>edit(null,false,role,team)}>Create user</button>
      <button onClick={()=>edit(null,true,role,team)}>Add pending user</button>
    </div>
    <small>Approve pending accounts, then use Manage access to issue a one-time password. Share it privately.</small>
    <List key={role+team+filter+query} rows={rows} empty="No accounts match these filters." render={u=>{
      const t=by(db.s.teams,u.team),dev=u.role==='Developer',admin=u.role==='Admin'
      const owner=by(people,t?.distributor)
      const totals=stats.person(u.id)
      const editable=u.id!=='admin'&&u.id!==remote?.me.id
      return <article className="apdCard">
        <Contact user={u}/>
        <div className="apdLine"><span className="acTag" data-status={u.status}>{u.status}</span>
          <small>{[t?.name,owner?.name,u.area||t?.area].filter(Boolean).join(' · ')}</small></div>
        {!admin&&<>
          <Metrics stats={totals} dev={dev}/>
          <div className="apdLine"><small>Pending <b>{money(totals.due)}</b></small><small>Paid <b>{money(totals.paid)}</b></small>
            {dev&&<small>Open bugs <b>{totals.issues}</b></small>}</div>
        </>}
        <div className="apdBar">
          {u.status==='Pending'&&editable&&<button className="acPrimary" onClick={()=>status(u,'Active')}>Approve account</button>}
          {!admin&&<button onClick={()=>go('projects?group='+(dev?'Development':'Sales')+'&'+u.role.toLowerCase()+'='+encodeURIComponent(u.id))}>Projects <ArrowUpRight/></button>}
          {!admin&&u.status==='Active'&&<button onClick={()=>view(u.id)}>View as</button>}
          <ResetAccess remote={remote} user={u} self={remote?.me.id===u.id}/>
        </div>
        <details><summary><ShieldCheck/> Account & access</summary>
          <p>{u.email&&!/@contact\.invalid$/i.test(u.email)?u.email:'No contact email'}</p>
          <div className="apdBar">
            <button onClick={()=>edit(u)}>Edit account</button>
            {u.status==='Active'&&<button onClick={()=>go('notifications?to='+encodeURIComponent(u.id))}>Message</button>}
            {editable&&<>
              {u.status==='Active'?<button onClick={()=>status(u,'Suspended')}>Suspend</button>:
                u.status!=='Pending'&&<button onClick={()=>status(u,'Active')}>Reactivate</button>}
              {u.status!=='Revoked'&&<button onClick={()=>status(u,'Revoked')}>Revoke</button>}
            </>}
          </div>
        </details>
      </article>
    }}/>
  </section>
}

export function TeamDirectory({edit}){
  const {db,people,go,match}=useAdmin()
  const stats=directoryStats(db)
  const [owner,select]=useState('')
  const rows=db.s.teams.filter(t=>(!owner||owner===t.distributor)&&match(t,by(people,t.distributor)?.name))
  return <section className="apd">
    <div className="apdBar">
      <select aria-label="Distributor" value={owner} onChange={e=>select(e.target.value)}>
        <option value="">All distributors</option>{people.filter(u=>u.role==='Distributor').map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      <button className="acPrimary" onClick={()=>edit(null,owner)}>Create team</button>
    </div>
    <List rows={rows} render={t=>{
      const members=db.s.partners.filter(p=>p.team===t.id)
      return <article className="apdCard">
        <div className="apdLine"><h3><UsersRound/> {t.name}</h3><b>{t.area}</b></div>
        <small>{by(people,t.distributor)?.name} · {members.length} partners</small>
        <Metrics stats={stats.team(t.id)}/>
        <div className="apdBar">
          <button onClick={()=>go('partners?team='+encodeURIComponent(t.id))}>Manage partners</button>
          <button onClick={()=>go('projects?team='+encodeURIComponent(t.id))}>Projects</button>
          <button onClick={()=>edit(t)}>Edit territory</button>
        </div>
        <details><summary>Members · {members.length}</summary>
          {members.map(m=><button key={m.id} onClick={()=>go('users',m.id)}>{m.name} · {m.status}</button>)}
          {!members.length&&<p>Use Manage partners to add the first member.</p>}
        </details>
      </article>
    }}/>
  </section>
}
