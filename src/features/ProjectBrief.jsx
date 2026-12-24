import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Phone,MessageCircle,Plus,FileJson,Copy,RefreshCw} from 'lucide-react'
import {sections,roles,roleNames,mediaKinds,activeBuild} from './briefFields'

import './projectBrief.css'

const Index=createContext({})
export function BriefProvider({remote,children}){
 const [index,set]=useState({})
 const id=new URLSearchParams(location.search).get('prd')
 const enabled=['Developer','Admin'].includes(remote.me.role)&&!remote.practice&&!remote.readOnly
 useEffect(()=>{
  if(!enabled||id)return
  let stale=false,timer
  async function reload(){
   const response=await remote.briefIndex()
   if(stale)return
   if(response?.items)set(Object.fromEntries(response.items.map(i=>[i.sale,i])))
   else timer=setTimeout(reload,5000)
  }
  reload()
  return ()=>{stale=true;clearTimeout(timer)}
 },[enabled,id,remote.revision,remote.me.id])
 if(id&&enabled)return <main className="prdPage"><a href={'/'+remote.me.role.toLowerCase()}>← Dashboard</a><DocumentView remote={remote} sale={id} standalone/></main>
 return <Index.Provider value={index}>{children}</Index.Provider>
}
function Fields({data,preview=false}){
 return sections.map(([title,fields],i)=><fieldset key={title}><legend><b>0{i+1}</b> {title}</legend>
 {fields.map(([key,name,example,required])=><label key={key}>{name}{required?' *':''}
 {preview?<small>{example}</small>:<textarea rows={key==='services'?5:2} name={key} required={required} maxLength={10000} defaultValue={data.requirements[key]||(key==='brand'?data.profile?.salon:'')} placeholder={example}/>}</label>)}
 </fieldset>)
}
export function Requirements({d,save,busy,submit,message}){
 const version=useRef(d.submitted||'')
 const [changed,dirty]=useState(false)
 const sent=useRef(false)
 useEffect(()=>{
  if(sent.current&&!busy){
   sent.current=false
   if(message==='Saved successfully'){dirty(false);version.current=d.submitted||''}
  }
  if(!changed)version.current=d.submitted||''
 },[busy,changed,d.submitted,message])

 return <section className="owPanel prdStack">
 <h2>Project requirements</h2>
 {d.requested&&<p className="owNote">{d.requested}</p>}
 <p>Complete the starred fields for your four apps. Use only approved photos. Omit passwords, keys and customer records.</p>
 <form onSubmit={submit('image')} className="prdStack">
 <strong>Brand & gallery · {d.images.length}/20</strong>
 <div className="prdPairs"><label>Image type<select name="category">{mediaKinds.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Caption<input name="caption" maxLength={120} placeholder="Branch, service or staff name"/></label></div>
 <label>PNG, JPEG or WebP · 2 MB each<input type="file" name="file" accept="image/jpeg,image/webp,image/png" required/></label>
 <button disabled={busy||d.images.length>=20}>Upload image</button>
 <div className="prdMedia">{d.images.map((url,i)=><figure key={i}><img src={url} alt={d.imageLabels[i]||'Salon photo'}/><figcaption>{d.imageLabels[i]}</figcaption></figure>)}</div>
 </form>
 <form className="prdStack" onChange={()=>dirty(true)} onSubmit={e=>{
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.currentTarget))
  sent.current=true;save('requirements',{...fields,previous:version.current})
 }}>
 <Fields key={changed?'editing-'+version.current:'editing-'+(d.submitted||'')} data={d}/>
 {d.submitted&&!changed&&<strong role="status">Sent to your project team · {new Date(d.submitted).toLocaleString('en-IN')}</strong>}
 {changed&&version.current!==(d.submitted||'')&&<p role="alert">A newer form was submitted elsewhere. Copy your edits, then reopen Requirements.</p>}
 <button className="owPrimary" disabled={busy||(!changed&&!!d.submitted)}>{d.submitted?'Send updated requirements':'Send requirements'}</button>
 </form></section>
}
const intro='Please open Requirements in your ApplePai owner dashboard, fill in the project form, upload your salon images and send it to us.'
export function BuildActions({p,remote}){
 const row=useContext(Index)[p?.sale],ref=useRef()
 const [text,type]=useState(row?.request||intro),[busy,wait]=useState(false),[note,tell]=useState(''),[open,show]=useState(false)
 if(!row||!activeBuild(p)||!remote?.owner||remote.readOnly||remote.practice||p.workLock)return null
 const phone=String(row.phone||'').replace(/\D/g,'').slice(-10)
 const submitted=!!row.submitted
 async function send(){
  wait(true);tell('')
  try{await remote.owner(p.sale,'request',{text});tell('Requirement request sent');ref.current.close()}
  catch(e){tell(e.message)}finally{wait(false)}
 }
 return <div className="prdTools">
 <button type="button" className="dvBtn" onClick={()=>{tell('');show(true);ref.current.showModal()}}>{submitted?<><FileJson size={16}/> PRD</>:row.request?'Request sent · View form':'Request requirements'}</button>
 {phone.length===10&&<><a aria-label="Call salon owner" href={'tel:+91'+phone}><Phone size={17}/></a>
 <a aria-label="WhatsApp salon owner" href={'https://wa.me/91'+phone+'?text='+encodeURIComponent(submitted?'Hello, I’m following up on your ApplePai project.':text)} target="_blank" rel="noreferrer"><MessageCircle size={18}/></a></>}
 {note&&!open&&<small role="status">{note}</small>}
 {createPortal(<dialog className="odDialog prdWindow" ref={ref} onClose={()=>show(false)}>
 <div className="odCard"><div className="odRow"><strong>{p.name}</strong><button onClick={()=>ref.current.close()}>Close</button></div>
 {open&&(submitted?<DocumentView remote={remote} sale={p.sale}/>:<>
 <h2>Request requirements</h2><label>Message to owner<textarea maxLength={2000} value={text} onChange={e=>type(e.target.value)}/></label>
 <div className="odRow"><button className="odMain" disabled={busy||!text.trim()} onClick={send}>Send notification</button>
 {phone.length===10&&<a target="_blank" rel="noreferrer" href={'https://wa.me/91'+phone+'?text='+encodeURIComponent(text)}>WhatsApp</a>}</div>
 <span role="status">{note}</span><strong>Owner form preview</strong><small>Images · {mediaKinds.join(', ')}</small>
 <Fields preview/></>)}</div></dialog>,document.body)}
 </div>
}
async function png(file){
 if(file.type!=='image/png'||file.size>3000000)throw Error('Use a PNG up to 3 MB.')
 const image=await createImageBitmap(file)
 const valid=image.width===image.height&&image.width>=512
 image.close()
 if(!valid)throw Error('Use a square icon of at least 512 × 512 pixels.')
}
function DocumentView({remote,sale,standalone=false}){
 const [doc,set]=useState(),[edit,toggle]=useState(false),[busy,wait]=useState(false),[note,tell]=useState('')
 const link=location.origin+'/'+remote.me.role.toLowerCase()+'?prd='+encodeURIComponent(sale)
 async function load(){
  wait(true);tell('')
  try{const result=await remote.owner(sale,'prd');if(!result.schema)throw Error('No project brief available.');set(result)}
  catch(e){set(null);tell(e.message)}finally{wait(false)}
 }
 useEffect(()=>{load()},[sale])
 async function configure(e){
  e.preventDefault()
  const values=new FormData(e.currentTarget),hosts={},icons={}
  wait(true);tell('')
  try{
   for(const role of roles){
    hosts[role]=values.get(role)
    const file=values.get(role+'Icon')
    if(file?.size)await png(file)
   }
   for(const role of roles){
    const file=values.get(role+'Icon')
    if(file?.size)icons[role]=await remote.upload(file,'projects')
   }
   set(await remote.owner(sale,'configure',{hosts,icons,submittedAt:doc.submittedAt,updatedAt:doc.configuredAt}))
   toggle(false);tell('Project configuration saved.')
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 return <section className="prdStack">
 <div className="odRow"><h2>Codex PRD</h2><button disabled={busy} onClick={load} aria-label="Refresh private links"><RefreshCw size={16}/></button>
 {doc&&!standalone&&<button onClick={()=>toggle(!edit)}><Plus size={16}/> Domains & icons</button>}</div>
 {doc&&<>
 <small>{doc.projectId} · {doc.ready?'Ready to share':'Add four domains and icons to finish'} · Private media links last 5 minutes. Refresh to renew.</small>
 {edit&&<form className="prdStack" onSubmit={configure}>
 <p>Use four distinct hostnames. Upload square PNG icons, 512 × 512 or larger, up to 3 MB each.</p>
 {roles.map((role,i)=><fieldset key={role}><legend>{roleNames[i]}</legend>
 <label>Domain<input name={role} required placeholder={(i===3?'':role+'.')+'salon.example'} defaultValue={doc.apps[i].domain}/></label>
 <label>App icon<input name={role+'Icon'} required={!doc.apps[i].icon} type="file" accept="image/png"/></label></fieldset>)}
 <button className="odMain" disabled={busy}>Save domains & icons</button></form>}
 <div className="prdPairs">{doc.apps.map(a=><div key={a.role}>{a.icon&&<img width="44" height="44" src={a.icon} alt=""/>}<strong>{a.role}</strong><small>{a.domain}</small></div>)}</div>
 <a href={doc.purchase.design.reference} target="_blank" rel="noreferrer">{doc.purchase.design.name} · {doc.purchase.design.code} ↗</a>
 <div className="odRow"><button className="odMain" disabled={!doc.ready||busy} onClick={async()=>{try{await navigator.clipboard.writeText(link);tell('Copied. Open with Codex in the signed-in browser.')}catch{tell(link)}}}><Copy size={16}/> Copy Codex link</button>
 <button disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(doc,null,2));tell('Private JSON copied')}catch{tell('Select the JSON below to copy.')}}}>Copy JSON</button></div>
 </>}
 <span role="status">{busy?'Working…':note}</span>
 {doc&&<><div className="prdMedia">{doc.ownerInput.images.map((x,i)=><a key={i} href={x.url} target="_blank" rel="noreferrer"><img src={x.url} alt={x.category}/>{x.category} · {x.caption}</a>)}</div>
 <pre>{JSON.stringify(doc,null,2)}</pre></>}
 </section>
}
