import {createHash} from 'node:crypto'

// Run only on data that has already passed scope(). A cursor never grants
// access to records. Each continuation is an independently authorized read.
const budget=768*1024
export function snapshotPage(result,request,limit=budget){
  if(!result.data||request.syncFormat!==1||request.inspectId||result.inspection)return result
  const {data,...meta}=result
  const owner=JSON.stringify([result.me.role,result.me.id,!!result.practice])
  const cursor=request.pageRevision===result.revision&&Number.isSafeInteger(request.offset)&&request.offset>0?request.offset:0
  const known=new Set(Array.isArray(request.known)?request.known.slice(0,8192):[])
  const parts=[]
  let bytes=0,index=0
  function add(section,key,rows,list){
    const slot=index++
    if(slot<cursor)return true
    const content=JSON.stringify(rows)
    const hash=createHash('sha256').update(owner).update(content).digest('base64url')
    const part={section,key,list,hash}
    if(!known.has(hash))part.value=rows
    const size=160+(part.value===undefined?0:Buffer.byteLength(content))
    if(parts.length&&bytes+size>limit)return false
    bytes+=size
    parts.push(part)
    return true
  }
  const sections=result.me.role==='Admin'?Object.entries(data):[['self',data]]
  function page(next){
    return {...meta,delta:{owner,offset:cursor,next,parts}}
  }
  for(const [section,group] of sections)for(const [key,value] of Object.entries(group)){
    if(value===undefined)continue
    if(!Array.isArray(value)){
      if(!add(section,key,value,false))return page(index-1)
      continue
    }
    // Pack backwards so inserting at the front keeps older pages reusable.
    let end=value.length
    const batches=[]
    do{
      let start=Math.max(0,end-128)
      while(end-start>1&&Buffer.byteLength(JSON.stringify(value.slice(start,end)))>limit/2)
        start+=Math.ceil((end-start)/2)
      batches.push(value.slice(start,end))
      end=start
    }while(end)
    for(const batch of batches.reverse())if(!add(section,key,batch,true))return page(index-1)
  }
  return page(null)
}
