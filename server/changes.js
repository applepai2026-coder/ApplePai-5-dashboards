import {projectBase} from '../src/features/businessSnapshot.js'
import {isDeepStrictEqual as same} from 'node:util'
import {randomUUID} from 'node:crypto'
import {fieldsFor,preferencesFor} from '../src/features/businessChanges.js'
import {check} from './domain.js'

// Compare under the workspace write lock, then pass the reconstructed view to
// the normal permissions, commission and media checks in the same transaction.
export function checkProjectRevision(view,body,revision){
  if(body.revision===revision)return
  check(Number.isSafeInteger(body.revision)&&body.revision>=0&&body.revision<revision&&body.base,409)
  const expected=projectBase(view,body.action,body.id)
  check(expected&&same(expected,body.base),409)
}

export function applyChanges(role,view,changes){
  check(Array.isArray(changes))
  const allowed=fieldsFor(role)
  const next=structuredClone(view)
  const seen=new Set()
  const additions=new Map()
  for(const {section,key,before,after} of changes){
    check(typeof section==='string'&&typeof key==='string')
    if(section==='preferences'){
      check(preferencesFor(role).includes(key)&&after!=null)
      const prefs=role==='Admin'?next.a:next
      check(same(prefs[key]??null,before),409)
      prefs[key]=after
      continue
    }
    check(Object.hasOwn(allowed,section)&&allowed[section].includes(key))
    check(before!==null||after!==null)
    if(after===null)check(role==='Admin',403)
    if(before===null&&after&&!after.id&&['alerts','notices','logs'].includes(key))after.id=randomUUID()
    const id=before?.id??after?.id
    check(typeof id==='string'&&id&&(after===null||after.id===id))
    const label=key+':'+id
    check(!seen.has(label))
    seen.add(label)
    const rows=(section==='self'?next:next[section])[key]
    const index=rows.findIndex(row=>row.id===id)
    check(same(rows[index]??null,before),409)
    if(index<0){
      if(!additions.has(rows))additions.set(rows,[])
      additions.get(rows).push(after)
    }else if(after===null)rows.splice(index,1)
    else rows[index]=after
  }
  for(const [rows,items] of additions)rows.unshift(...items)
  return next
}
