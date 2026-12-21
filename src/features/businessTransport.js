// Retry only reads or writes protected by a server-side receipt. Never
// replay a password, access change or destructive maintenance request.
export async function sendBusiness(body,token,current,transport=fetch,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  const safe=body.op==='load'||(['upload','save','project','expense','bug'].includes(body.op)&&!!body.requestId)
  const payload=JSON.stringify(body)
  for(let attempt=0;;attempt++){
    if(!current())throw Error('Session changed.')
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),body.op==='upload'?35000:25000)
    let res,result
    try{
      res=await transport('/api/business',{method:'POST',signal:controller.signal,
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:payload})
      result=await res.json()
      if(res.status<500)return {res,result}
    }catch{
      if(res&&res.status>=400&&res.status<500)return {res,result:{error:'Request declined. Check access and try again.'}}
    }finally{clearTimeout(timeout)}
    if(!safe||attempt>=1){
      if(res&&!res.ok&&result&&(!safe||body.op==='load'))return {res,result}
      throw Object.assign(Error(body.op==='load'?'Connection interrupted. Refresh to try again.':
        'Confirmation unavailable. Check the latest status before submitting again.'),{uncertain:true})
    }
    await delay(450+Math.random()*400)
  }
}
