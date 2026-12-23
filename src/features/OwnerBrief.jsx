import {useState,useRef} from 'react'
import {createPortal} from 'react-dom'
import './ownerDesk.css'

export function Contact({phone,text=''}) {
 const n=String(phone||'').replace(/\D/g,'').slice(-10)
 if(n.length!==10)return null
 return <div className="odRow"><a href={'tel:+91'+n}>Call {n}</a><a target="_blank" rel="noreferrer" href={'https://wa.me/91'+n+'?text='+encodeURIComponent(text)}>WhatsApp ↗</a></div>
}
export function Brief({remote,sale,admin=false,received=false}){
 const ref=useRef(),[data,set]=useState(),[text,type]=useState(''),[note,tell]=useState(''),[busy,wait]=useState(false)
 async function run(action){
  wait(true);tell('')
  try{
   const r=await remote.owner(sale,action,{text})
   if(r.legacy)return tell('No owner account linked.')
   if(action==='brief')set(r)
   else {type('');tell('Notification sent')}
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 async function download(url,i){
  try{
   const res=await fetch(url)
   if(!res.ok)throw Error()
   const a=document.createElement('a')
   a.href=URL.createObjectURL(await res.blob());a.download='salon-'+(i+1);a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch{tell('Open the photo to save it, or refresh for a new download link.')}
 }
 const content=Object.entries(data?.requirements||{}).filter(([,v])=>v).map(([k,v])=>k+'\n'+v).join('\n\n')
 return <><button type="button" className="dvBtn" onClick={()=>{set(null);ref.current.showModal();run('brief')}}>{admin?'Request requirements':'Send requirement request'}</button>
 {received&&<button onClick={()=>{set(null);ref.current.showModal();run('brief')}}>View requirements</button>}
 {createPortal(<dialog ref={ref} aria-label="Salon requirements" className="odDialog"><div className="odCard">
 <div className="odRow"><strong>Salon requirements</strong><button onClick={()=>ref.current.close()}>Close</button></div>
 {data&&<><textarea maxLength={2000} value={text} onChange={e=>type(e.target.value)} aria-label="Message" placeholder="What do you need from the salon?"/>
 <Contact phone={data.phone} text={text}/>
 <div className="odRow"><button className="odMain" disabled={!text.trim()||busy} onClick={()=>run('request')}>Send notification</button>
 {admin&&<button disabled={!text.trim()||busy} onClick={()=>run('message')}>Send as general update</button>}</div>
 <strong>Owner’s response</strong><p style={{whiteSpace:'pre-wrap'}}>{content||'No written requirements yet'}</p>
 <div className="odRow"><button disabled={!content} onClick={async()=>{try{await navigator.clipboard.writeText(content);tell('Copied')}catch{tell('Select the text to copy it manually.')}}}>Copy requirements</button><button disabled={busy} onClick={()=>run('brief')}>Refresh</button></div>
 {data.images.map((url,i)=><div key={i} className="odRow"><a href={url} target="_blank" rel="noreferrer">Photo {i+1}</a><button onClick={()=>download(url,i)}>Download</button></div>)}</>}
 <span role="status">{busy?'Working…':note}</span></div></dialog>,document.body)}</>
}
