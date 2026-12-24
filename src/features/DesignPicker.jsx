import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Check,Copy,Search,X} from 'lucide-react'
import {appUrl} from '../pwa'
import {designs,designFor,defaultCode} from './siteDesigns'
import {moneyIN} from './ownerPricing'
import './designPicker.css'

const demo=d=>'/crm-preview/app/?gallery=1&design='+d.code
const price=d=>d.fee?moneyIN(d.fee):'Free'
function MobileSample({design}){
 const box=useRef(null)
 const [visible,show]=useState(false)
 useEffect(()=>{
  const el=box.current
  const resize=new ResizeObserver(()=>el.style.setProperty('--scale',el.clientWidth/390))
  const watch=new IntersectionObserver(([entry])=>show(entry.isIntersecting),{rootMargin:'80px'})
  resize.observe(el);watch.observe(el)
  return ()=>{resize.disconnect();watch.disconnect()}
 },[])
 return <div ref={box} className="dpPhone" aria-hidden="true">
 {visible&&<iframe src={demo(design)+'&thumbnail=1'} inert tabIndex={-1} sandbox="allow-scripts allow-same-origin" title={design.name+' sample'}/>}</div>
}
export function DesignLink({design}){
 const [status,set]=useState('')
 const link=appUrl('/designs/'+design.code+'.html')
 return <div className="dpShare"><a href={link} target="_blank" rel="noreferrer">Open design brief ↗</a>
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(link);set('Copied')}catch{set(link)}}}><Copy size={14}/>Copy Codex link</button>
 <small role="status">{status}</small></div>
}
export function DesignPicker({value,onSelect,owners,locked=false,upgrade=false,blocked=false,requested}){
 const admin=!!owners
 const [search,filter]=useState(''),[preview,open]=useState(null)
 const modal=useRef(null)
 useEffect(()=>{if(preview)modal.current.showModal()},[preview])
 const selected=designFor(value)
 const list=designs.filter(d=>(admin||!locked||d===selected)&&[d.name,d.code].join(' ').toLowerCase().includes(search.toLowerCase().trim()))
 function choose(d){onSelect(d.code);if(preview)modal.current.close()}
 return <section className="dpBox">
 <div className="dpHeading"><div><h3>{admin?'Public site designs':locked?'Your public site design':'Choose public site UI design'}</h3>
 <small>{admin?'Search by name or code. Share the design brief with Codex.':'Same CRM features in every design. One-time design fee.'}</small></div>
 {!admin&&selected&&<strong>{selected.name} · {price(selected)}</strong>}</div>
 {admin&&<label className="dpFind"><Search size={17}/><input type="search" value={search} onChange={e=>filter(e.target.value)} placeholder="Search by code or name" aria-label="Search designs"/></label>}
 <div className="dpGrid">{list.map(d=>{
 const active=!admin&&selected===d
 const sold=admin?owners.filter(o=>o.paid&&(o.plan?.designCode??defaultCode)===d.code):[]
 return <article className="dpCard" key={d.code} data-selected={active}>
 <button className="dpSample" type="button" aria-label={'Preview '+d.name} onClick={()=>open(d)}><MobileSample design={d}/></button>
 <div className="dpTitle"><strong>{d.name}</strong><b>{price(d)}</b></div>
 <code>{d.code}</code>
 <div className="dpButtons">
 {!locked&&<button type="button" disabled={blocked||upgrade&&(active||requested===d.code)} aria-pressed={active} className="dpPrimary" onClick={()=>choose(d)}>{active&&<Check size={15}/>}{active?(upgrade?'Current':'Selected'):requested===d.code?'Requested':upgrade?'Upgrade':'Select'}</button>}
 <button type="button" onClick={()=>open(d)}>Preview</button></div>
 {admin&&<><DesignLink design={d}/><details><summary>{sold.length} purchases</summary>{sold.map(o=><p key={o.sale}>{o.salon}</p>)}</details></>}
 </article>})}</div>
 {!list.length&&<p>No matching design</p>}
 {preview&&createPortal(<dialog ref={modal} className={admin?"dpModal":"dpModal dpFull"} aria-label={preview.name+' mobile preview'} onClose={()=>open(null)}>
 <div className="dpPreview"><div className="dpHeading"><strong>{preview.name} · {price(preview)}<br/><code>{preview.code}</code></strong><button type="button" onClick={()=>modal.current.close()} aria-label="Close preview"><X size={18}/></button></div>
 <iframe title={preview.name+' interactive mobile preview'} src={demo(preview)} sandbox="allow-scripts allow-same-origin allow-forms allow-popups"/>
 {!locked&&!(upgrade&&(preview===selected||requested===preview.code))&&<button type="button" className="dpPrimary" disabled={blocked} onClick={()=>choose(preview)}>{upgrade?"Upgrade to":"Select"} {preview.name}</button>}
 {admin&&<DesignLink design={preview}/>}</div></dialog>,document.body)}
 </section>
}
