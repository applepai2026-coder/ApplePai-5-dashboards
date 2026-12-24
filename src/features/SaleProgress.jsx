import {createContext,useContext,useEffect,useState} from 'react'
import {moneyIN} from './ownerPricing'
import './saleProgress.css'

const Progress=createContext({byId:new Map(),owners:[]})
export const useProgress=()=>useContext(Progress)
export function SaleProgress({remote,children}){
 const [data,set]=useState({byId:new Map(),owners:[]})
 useEffect(()=>{
  if(!['Admin','Distributor','Partner'].includes(remote.me.role)||remote.practice||remote.readOnly)return
  let stop=false,timer
  async function load(){
   const result=await remote.salesIndex()
   if(stop)return
   if(result?.items)set({byId:new Map(result.items.map(item=>[item.id,item])),owners:result.owners})
   else timer=setTimeout(load,6000)
  }
  load()
  return ()=>{stop=true;clearTimeout(timer)}
 },[remote.revision,remote.me.id])
 return <Progress.Provider value={data}>{children}</Progress.Provider>
}
export function MonthTotal({month,change,label,amount,count,children}){
 return <section className="monthlyBalance">
 <div><small>{label}</small><strong>{moneyIN(amount)}</strong><span>{count} {count===1?'project':'projects'} · {month||'All months'}</span>{children}</div>
 <div><label>Purchase month<input type="month" value={month} onChange={e=>change(e.target.value)}/></label>
 {month&&<button onClick={()=>change('')}>All months</button>}</div>
 </section>
}
