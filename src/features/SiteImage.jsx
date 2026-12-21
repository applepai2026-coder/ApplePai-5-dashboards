import {useEffect,useState} from 'react'
let request
export default function SiteImage({src,...props}){
  const [url,set]=useState('')
  useEffect(()=>{
    if(!['/salon.webp','/studio.webp'].includes(src))return
    request??=fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'images'})})
      .then(r=>r.json()).catch(()=>({}))
    let current=true
    request.then(images=>{if(current)set(images[src]||'')})
    return ()=>{current=false}
  },[src])
  return <img decoding="async" {...props} src={url||src} onError={()=>set('')}/>
}
