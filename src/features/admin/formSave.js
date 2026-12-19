// Form callbacks close over rows and lists in a private editable snapshot.
// Restore those same references on a rejected save so retrying does not
// duplicate receipts, activity entries or approvals from the first attempt.
export function checkpoint(root){
  const originals=new Map()
  function remember(value){
    if(!value||typeof value!=='object'||originals.has(value))return
    const copy=Array.isArray(value)?value.slice():{...value}
    originals.set(value,copy)
    for(const child of Object.values(copy))remember(child)
  }
  remember(root)
  return ()=>{
    for(const [object,copy] of originals){
      if(Array.isArray(object))object.length=copy.length
      else for(const key of Object.keys(object))if(!Object.hasOwn(copy,key))delete object[key]
      Object.assign(object,copy)
    }
  }
}
