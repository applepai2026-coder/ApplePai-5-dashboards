// Only send rows changed since the render that started the action.
// Group names follow the scoped business API, not arbitrary JSON paths.
export const collections = {
  a:'users enquiries invoices receipts requests payouts adjustments expenses messages logs'.split(' '),
  s:'teams partners leads tasks meetings visits deals payments history alerts'.split(' '),
  d:['projects','notices']
}

export function fieldsFor(role){
  if(role==='Admin')return {a:collections.a,s:collections.s,d:collections.d}
  return {self:collections[role==='Developer'?'d':'s']}
}
export function preferencesFor(role){
  if(role==='Admin')return ['settings']
  if(role==='Developer')return ['profiles','read']
  return ['profile','reminderRead']
}
export function changesFor(role,base,next){
  const result=[]
  const different=(a,b)=>JSON.stringify(a)!==JSON.stringify(b)
  for(const [section,keys] of Object.entries(fieldsFor(role))){
    const before=section==='self'?base:base[section]
    const after=section==='self'?next:next[section]
    for(const key of keys){
      const previous=new Map(before[key].map(row=>[row.id,row]))
      for(const row of after[key]){
        const old=previous.get(row.id)
        previous.delete(row.id)
        if(different(old,row))result.push({section,key,before:old??null,after:row})
      }
      if(role==='Admin')for(const old of previous.values())result.push({section,key,before:old,after:null})
    }
  }
  for(const key of preferencesFor(role)){
    const a=role==='Admin'?base.a:base,b=role==='Admin'?next.a:next
    if(different(a[key],b[key]))result.push({section:'preferences',key,before:a[key]??null,after:b[key]??null})
  }
  return result
}
