// Session-local only. Never retain a second dashboard's data or trust a
// client's cached rows as input to authorization or a server-side write.
const cache=new WeakMap()
export function knownParts(snapshot){
  return [...(cache.get(snapshot)?.keys()||[])].slice(0,8192)
}

export async function assemblePages(first,base,read,current){
  if(!first.result?.delta)return first
  const prior=cache.get(base)
  const known=knownParts(base)
  let response=first,offset=0,restarts=0,revision=first.result.revision
  const owner=first.result.delta.owner
  let data={},nextCache=new Map()
  for(;;){
    if(!current())throw Error('Session changed.')
    const {delta,...meta}=response.result
    if(!delta)return response
    if(delta.owner!==owner)throw Error('Workspace changed. Refresh to continue.')
    if(meta.revision!==revision){
      if(++restarts>3||meta.revision<revision)throw Error('Workspace is busy. Refresh to load the latest changes.')
      revision=meta.revision
      offset=0;data={};nextCache=new Map()
    }
    if(delta.offset!==offset)throw Error('Incomplete refresh. Retry to continue.')
    for(const {section,key,hash,value,list} of delta.parts){
      const raw=value===undefined?prior?.get(hash):JSON.stringify(value)
      if(raw===undefined)throw Error('Missing workspace data. Refresh to continue.')
      nextCache.set(hash,raw)
      const group=section==='self'?data:(data[section]??={})
      const rows=value===undefined?JSON.parse(raw):value
      if(list)(group[key]??=[]).push(...rows)
      else group[key]=rows
      offset++
    }
    if(delta.next===null){
      const result={...meta,data}
      cache.set(result,nextCache)
      return {...response,result}
    }
    if(delta.next!==offset||!delta.parts.length)throw Error('Invalid refresh. Retry to continue.')
    response=await read({op:'load',syncFormat:1,known,pageRevision:revision,offset})
    if(response.res.status>=500)throw Error('Refresh interrupted. Check the latest status before submitting again.')
  }
}

// Compare only the business records relevant to the command. The server
// regenerates this selection from the current role's view under its write lock.
export function projectBase(data,action,id){
  if(action==='create')return {create:true}
  if(action==='convert')return {enquiry:data.a?.enquiries.find(r=>r.id===id)??null}
  if(action==='handover'){
    const project=data.d?.projects.find(p=>p.id===id)
    return {project:project??null,sale:data.s?.deals.find(s=>s.id===project?.sale)??null}
  }
  const sales=data.s||data
  const lead=sales.leads?.find(l=>l.id===id)
  if(!lead)return null
  const base={lead}
  for(const key of ['tasks','meetings','visits','deals']){
    base[key]=sales[key].filter(r=>r.lead===id).sort((a,b)=>a.id.localeCompare(b.id,'en'))
  }
  return base
}
