import {useState,useRef} from 'react'
import {Link} from 'react-router-dom'
import {Bug, CircleCheck, ChevronRight} from 'lucide-react'
import {Tabs} from '../ProjectUI'
import {dateText} from '../distributor/data'
import {path} from './model'

export function BugLink({count}) {
  return <Link className="dvBugLink" to="/developer/bugs" aria-label={'Bugs · '+count+' new'} title="New bugs">
    <Bug aria-hidden="true"/><b>{count}</b>
  </Link>
}

function Resolution({project,bug,remote}){
  const [open,expand]=useState(false)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  if(!remote?.bug)return null
  if(!open)return <button className="dvPrimary" onClick={()=>expand(true)}>Submit fix to Admin</button>
  async function submit(e){
    e.preventDefault()
    const resolution=e.currentTarget.elements.resolution.value.trim()
    if(busy)return
    wait(true)
    try{
      await remote.bug({action:'fix',id:project.id,bugId:bug.id,resolution:resolution||'Marked as fixed by developer'})
    }catch(err){fail(err.message);wait(false)}
  }
  return <form onSubmit={submit}>
    <label>Fix notes (optional)
      <textarea autoFocus name="resolution" maxLength={1000} rows={3} placeholder="Describe the fix and how you verified it."/>
    </label>
    {error&&<p role="alert">{error}</p>}
    <div className="dvLine">
      <button type="button" className="dvBtn" disabled={busy} onClick={()=>expand(false)}>Cancel</button>
      <button className="dvPrimary" disabled={busy}>{busy?'Saving…':'Confirm fix'}</button>
    </div>
  </form>
}

export function Bugs({reports,remote}){
  const [tab,pick]=useState(0)
  const rows=reports.filter(({bug})=>Boolean(bug.fixedAt)===Boolean(tab))
  const order=tab?'fixedAt':'reportedAt'
  rows.sort((a,b)=>b.bug[order]-a.bug[order])
  const fresh=tab?reports.length-rows.length:rows.length
  const Icon=tab?CircleCheck:Bug
  const [selected,show]=useState(null)
  const dialog=useRef(null)
  const project=reports.find(r=>r.project.id===selected)?.project
  const groups=[...new Map(rows.map(r=>[r.project.id,r.project])).values()]
  function open(p){
    show(p.id)
    dialog.current.showModal()
    dialog.current.scrollTop=0
  }
  return <>
    <div className="dvSticky">
      <Tabs options={['New bugs · '+fresh,'Fixed bugs · '+(reports.length-fresh)]} value={tab} onChange={pick}/>
    </div>
    {!rows.length&&<div className="dvBox dvBugEmpty"><Icon/><h3>{tab?'No fixed bugs yet':'No new bugs'}</h3>
      <p>{tab?'Resolved reports and your fix notes will appear here.':'Admin reports for your projects will appear here.'}</p></div>}
    <div className="dvGrid">
      {groups.map(p=>{
        const stage=['Submitted','Completed'].includes(p.status)?p.status:p.bugs[0].stage
        const count=p.bugs.filter(b=>Boolean(b.fixedAt)===Boolean(tab)).length
        return <article className="dvBox dvBug" key={p.id}>
          <div className="dvLine"><small>{p.id}</small><span className={'dvTag '+stage}>{stage} project</span></div>
          <h3><Link to={path(p)}>{p.name} <ChevronRight/></Link></h3>
          {stage!==p.status&&<p>Current status · {p.status}</p>}
          <div className="dvLine dvRule">
            <b>{count} {tab?'fixed':'new'} {count===1?'bug':'bugs'}</b>
            <button className="dvPrimary" onClick={()=>open(p)}>{tab||!remote?.bug?'View bugs':'Fix bug'}</button>
          </div>
        </article>
      })}
    </div>
    <dialog className="dvIssues" ref={dialog} aria-label="Project bugs" onClose={()=>show(null)}>
      <div className="dvLine">
        <h2>{project?.name||'Project bugs'}</h2>
        <button className="dvBtn" onClick={()=>dialog.current.close()}>Close</button>
      </div>
      {project&&[...project.bugs].reverse().map((bug,i)=>
        <section key={bug.id} className="dvRule dvBug">
          <div className="dvLine">
            <small>Bug #{i+1} · {dateText(bug.date)}</small>
            <span className={'dvTag '+(bug.fixedAt?'Completed':'Submitted')}>{bug.fixedAt?'Fixed':'New'}</span>
          </div>
          <small>{bug.priority||'Normal'} priority {bug.due&&' · Due '+dateText(bug.due)}</small>
          <h3>{bug.title}</h3><p>{bug.description}</p>
          {bug.history?.length>0&&<p>Reopened · {bug.history.at(-1).reason}</p>}
          {bug.mediaId&&remote?.download&&<button className="dvBtn" onClick={()=>remote.download(bug.mediaId)}>View screenshot</button>}
          {bug.closedAt&&<strong>Verified by Admin</strong>}
          {bug.fixedAt?<div role="status"><b>Fixed · {dateText(bug.fixedDate)}</b><p>{bug.resolution}</p></div>
            :<Resolution project={project} bug={bug} remote={remote}/>}
        </section>)}
    </dialog>
  </>
}
