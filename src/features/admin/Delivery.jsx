import {useEffect,useState} from 'react'
import {Bug, LockKeyhole, ArrowUpRight, Download, CheckCircle2, Copy} from 'lucide-react'
import {SharePayment} from '../ProjectUI'
import {Tabs} from '../ProjectUI'
import {useAdmin,List,check} from './ui'
import {day,dateText} from '../distributor/data'
import {mobile} from '../mobile'
import {supportStart} from '../ownerRules'
import {supportEnd} from './projectIndex'
import './delivery.css'

const stages=['Submitted','Completed']
const state=b=>b.closedAt?'Verified':b.fixedAt?'Review fix':'Open'
const assignee=(p,people)=>p.selfDevelopment?'Admin':people.find(x=>x.id===p.developer)?.name||'Unassigned'
const roles=['admin','manager','staff','client']
const optional={required:false}

export function ProjectTools(){
  const {db,go,page,remote,match,people}=useAdmin()
  const bugs=page==='bugs'
  const [query,search]=useState('')
  const [tab,pick]=useState(0)
  const [entries,index]=useState(null)
  const [error,fail]=useState('')
  useEffect(()=>{
    let active=true
    if(!bugs&&remote?.vaultRequests)remote.vaultRequests().then(data=>{
      if(active)index(new Map((data.entries||data.requests).map(e=>[e.project,e])))
    }).catch(e=>{if(active)fail(e.message)})
    return ()=>{active=false}
  },[bugs,remote?.revision])
  const options=bugs?['All projects','Open','Review fix','Verified']:['All projects','Reset requested','Stored','Missing']
  const records=db.d.projects.filter(p=>match(p)&&(!bugs||p.bugs?.length||stages.includes(p.status))&&
    [p.id,p.name,assignee(p,people),...(bugs?p.bugs||[]:[]).map(b=>b.title)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const groups=options.map((label,i)=>!i?records:records.filter(p=>bugs?p.bugs?.some(b=>state(b)===label):
    entries&&[false,entries.get(p.id)?.requested,entries.has(p.id),!entries.has(p.id)][i]))
  return <section className="axDesk adDelivery">
    <input type="search" placeholder="Search project or developer" aria-label="Search project or developer" value={query} onChange={e=>search(e.target.value)}/>
    <div className="axSticky"><Tabs options={options.map((o,i)=>o+' · '+groups[i].length)} value={tab} onChange={pick}/></div>
    {error&&<p role="alert">{error}</p>}
    <List rows={groups[tab]} render={p=>{
      const entry=entries?.get(p.id)
      return <article className="axCard">
        <div className="axHeading"><span>{bugs?<Bug/>:<LockKeyhole/>}</span><h3>{p.name}</h3><b>{p.status}</b></div>
        <small>{p.id} · {assignee(p,people)}</small>
        {bugs?<p>{options.slice(1).map(label=>label+' '+(p.bugs||[]).filter(b=>state(b)===label).length).join('  ·  ')}</p>:
          <p>{!entries?'Vault status unavailable':entry?.requested?'Reset requested':entry?'Updated '+dateText(entry.changed.slice(0,10)):'No credentials saved'}</p>}
        <button onClick={()=>go('projects/'+encodeURIComponent(p.id)+'?panel='+(bugs?'Bugs':'Credentials'))}>
          {bugs?'Manage bugs':'Open vault'} <ArrowUpRight/></button>
      </article>
    }}/>
  </section>
}

export function Issues({p}){
  const {remote,form,people,db}=useAdmin()
  const start=supportStart(p,db.s.deals.find(s=>s.id===p.sale))
  const developer=assignee(p,people)
  const [tab,pick]=useState(0)
  const options=['All','Open','Review fix','Verified']
  const bugs=p.bugs||[]
  function report(){
    form('Report bug · '+p.name,[
      ['title','Bug title','text','',{maxLength:120}],
      ['description','Steps and expected result','textarea','',{maxLength:2000,placeholder:'Leave out passwords and customer details.'}],
      ['priority','Priority',['Normal','High','Critical']],
      ['due','Target date','date','',{...optional,min:day()}],
      ...(remote.upload&&!remote.practice?[['image','Screenshot (up to 1.5 MB)','file','',{...optional,accept:'image/png,image/jpeg,image/webp'}]]:[])
    ],async({image,...v},data)=>{
      const mediaId=image?await remote.upload(data.get('image'),'projects'):undefined
      await remote.bug({...v,mediaId,action:'report',id:p.id,developer:p.developer})
    },p.selfDevelopment?'Record bug':'Send to '+developer)
  }
  function review(b,action){
    const verify=action==='verify',fix=action==='fix'
    form((verify?'Verify fix':fix?'Mark fixed':'Reopen bug')+' · '+b.title,
      verify?[]:[[fix?'resolution':'reason',fix?'Resolution':'What still needs work?','textarea','',{maxLength:1000}]],
      v=>remote.bug({...v,action,id:p.id,bugId:b.id,fixedAt:b.fixedAt}),verify?'Verify and close':fix?'Save fix':'Reopen')
  }
  return <div className="adDelivery">
    <div className="acLine"><h3>{developer} · {p.status}</h3>
      {remote?.bug&&stages.includes(p.status)&&<button className="acPrimary" onClick={report}><Bug/>Report bug</button>}</div>
    {start&&<p>{day()<supportEnd(start)?'Support until ':'Support ended '}{dateText(supportEnd(start))} · {bugs.filter(b=>!b.fixedAt&&b.due&&b.due<day()).length} overdue · {bugs.filter(b=>b.fixedAt&&!b.closedAt).length} awaiting verification</p>}
    {!stages.includes(p.status)&&<p>New reports are available for submitted and completed projects.</p>}
    <Tabs options={options.map((o,i)=>o+' · '+bugs.filter(b=>!i||state(b)===o).length)} value={tab} onChange={pick}/>
    <List rows={bugs.filter(b=>!tab||state(b)===options[tab])} empty="No bugs in this view." render={b=>
      <article className="adBlock">
        <div className="acLine"><strong>{b.title}</strong><b>{state(b)}</b></div>
        <small>{b.priority||'Normal'} priority · {b.stage} · {dateText(b.date)} {b.due&&' · Due '+dateText(b.due)}</small>
        {b.due&&b.due<day()&&!b.fixedAt&&<strong>Overdue · </strong>}
        {start&&b.date&&<small>{b.date<start?'Before handover':b.date<supportEnd(start)?'Reported during support':'Reported after support'}</small>}
        <p>{b.description}</p>
        {b.mediaId&&<button onClick={()=>remote.download(b.mediaId)}>View screenshot</button>}
        {b.history?.map((item,i)=><details key={i}><summary>Reopened {item.date} · {item.reason}</summary><p>{item.resolution}</p></details>)}
        {b.fixedAt&&<p>Fixed {dateText(b.fixedDate)} · {b.resolution}</p>}
        {remote?.bug&&p.status!=='Cancelled'&&<div className="axButtons">
          {!b.fixedAt&&p.selfDevelopment&&<button onClick={()=>review(b,'fix')}>Mark fixed</button>}
          {b.fixedAt&&!b.closedAt&&<button className="acPrimary" onClick={()=>review(b,'verify')}><CheckCircle2/>Verify fix</button>}
          {b.fixedAt&&<button onClick={()=>review(b,'reopen')}>Reopen</button>}
        </div>}
      </article>}/>
  </div>
}

function Code({role,link}){
  const [image,set]=useState('')
  const [message,tell]=useState('')
  useEffect(()=>{
    let active=true
    import('qrcode').then(q=>q.default.toDataURL(link,{width:1024,margin:4})).then(url=>{if(active)set(url)})
      .catch(()=>{if(active)tell('QR unavailable. Reload to retry.')})
    return ()=>{active=false}
  },[link])
  return <div className="adBlock">
    <strong>{role.toUpperCase()}</strong>
    {image&&<img width="132" height="132" src={image} alt={role+' dashboard QR'}/>}
    <a target="_blank" rel="noreferrer" href={link}>{link} <ArrowUpRight/></a>
    <div className="axButtons">
      {image&&<a href={image} download={'ApplePai-'+role+'.png'}><Download/>Save QR</a>}
      <button onClick={async()=>{try{await navigator.clipboard.writeText(link);tell('Link copied')}catch{tell('Copy the link above.')}}}><Copy/>Copy</button>
    </div>
    <small role="status">{message}</small>
  </div>
}

export function Delivery({p,sale,lead,choose}){
  const {remote,form,people}=useAdmin()
  const record=p.handover
  const start=supportStart(p,sale)
  const ready=sale?.paidAt&&!sale.paymentHold&&p.status==='Completed'
  function handover(){
    form('Confirm on-site setup',[
      ['owner','Received by','text',lead.owner,{maxLength:140}],
      ...(sale.ownerRequired?[['expiry','Domain expiry','date','',{min:day()}]]:[]),
      ...roles.map(role=>[role,role[0].toUpperCase()+role.slice(1)+' app URL','url','',{placeholder:'https://',maxLength:500}])
    ],v=>{
      for(const role of roles){
        const url=new URL(v[role])
        check(v[role].startsWith('https://')&&!url.username&&!url.password,'Use HTTPS app links without credentials.')
      }
      return remote.project({...v,id:p.id,action:'handover'})
    },'Confirm delivery & create QR codes')
  }
  return <div className="adDelivery">
    {sale?.ownerRequired&&<SharePayment sale={sale} remote={remote} number={'91'+mobile(lead.phone)}/>}
    <h3>{record?'Dashboard links delivered':'Customer handover'}</h3>
    {lead.owner&&<div className="axContact"><div><strong>{lead.owner}</strong><small>{lead.phone}</small></div>
      {mobile(lead.phone)&&<a href={'tel:+91'+mobile(lead.phone)}>Call</a>}</div>}
    <small>{assignee(p,people)} · {p.status} · {sale?.paidAt?'Customer paid':'Payment pending'}</small>
    {record?<><p>{record.owner} · {dateText(record.date)}</p>
      <strong>{start?(day()<supportEnd(start)?'Support until ':'Support ended ')+dateText(supportEnd(start)):'Waiting for owner confirmation'}</strong>
      <div className="adCodes">{record.links.map(r=><Code key={r.role} {...r}/>)}</div></>:
    <><p>Confirm full payment and approve development before recording on-site setup. One month of support starts on handover.</p>
      <div className="axButtons">
        {sale?.status==='Approved'&&!sale.paidAt&&<button onClick={()=>choose('Finance')}>Review payment</button>}
        {p.status!=='Completed'&&<button onClick={()=>choose('Development')}>Review development</button>}
        {ready&&p.setupSeal&&<p>Setup form received. Choose Ready for setup in Sales to notify the seller.</p>}
        {ready&&!p.setupSeal&&remote?.project&&<button className="acPrimary" onClick={handover}>{sale?.ownerRequired?'Save dashboard links':'Confirm handover'}</button>}
      </div></>}
    <button onClick={()=>choose('Bugs')}>Support issues · {(p.bugs||[]).filter(b=>!b.closedAt).length} unresolved</button>
  </div>
}
