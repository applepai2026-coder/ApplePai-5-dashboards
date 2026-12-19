import {useState} from 'react'

export default function PreviewStorage({request}){
  const [months,list]=useState([]),[selected,select]=useState(''),[confirm,type]=useState('')
  const [busy,wait]=useState(false),[message,say]=useState('')
  async function run(month){
    if(busy||month&&confirm!==month)return
    wait(true)
    try{
      let result
      do{
        say(month?'Removing demo images and records…':'Checking storage…')
        result=await request({op:month?'purgePreview':'previewUsage',month})
      }while(month&&!result.done)
      list(result.months)
      select('');type('')
      say(month?'Removed CRM Preview data for '+month+'.':result.months.length?'':'No demo sessions stored.')
    }catch{say('Unable to finish. Refresh storage and retry.')}
    finally{wait(false)}
  }
  return <details className="acCard" onToggle={e=>{if(e.currentTarget.open)run()}}>
    <summary>CRM Preview storage</summary>
    <p>Demo sessions and images by month (India time). Business records and public enquiries are separate.</p>
    {months.map(m=><div key={m.month} style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',paddingBlock:12}}>
      <strong>{m.month}</strong><span>{m.sessions} sessions · {m.images} images</span>
      <button disabled={busy} onClick={()=>{select(m.month);type('')}}>Delete month…</button>
    </div>)}
    {selected&&<div style={{display:'grid',gap:10}}>
      <label>All four demo roles will lose this month’s data, including active sessions. This cannot be undone. Type {selected} to confirm.
        <input value={confirm} onChange={e=>type(e.target.value)} disabled={busy}/>
      </label>
      <button disabled={busy||confirm!==selected} onClick={()=>run(selected)}>Permanently delete {selected}</button>
      <button disabled={busy} onClick={()=>select('')}>Cancel</button>
    </div>}
    <p role="status">{message}</p>
  </details>
}
