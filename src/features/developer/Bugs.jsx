import {useState} from 'react'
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

function Resolution({project,bug,remote,done}){
  const [open,expand]=useState(false)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  if(!remote?.bug)return null
  if(!open)return <button className="dvPrimary" onClick={()=>expand(true)}>Mark as fixed</button>
  async function submit(e){
    e.preventDefault()
    const resolution=e.currentTarget.elements.resolution.value.trim()
    if(!resolution)return fail('Describe the fix before saving.')
    if(busy)return
    wait(true)
    try{
      await remote.bug({action:'fix',id:project.id,bugId:bug.id,resolution})
      done()
    }catch(err){fail(err.message);wait(false)}
  }
  return <form onSubmit={submit}>
    <label>What did you fix?
      <textarea autoFocus name="resolution" required maxLength={1000} rows={3} placeholder="Describe the fix and how you verified it."/>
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
  return <>
    <div className="dvSticky">
      <Tabs options={['New bugs · '+fresh,'Fixed bugs · '+(reports.length-fresh)]} value={tab} onChange={pick}/>
    </div>
    {!rows.length&&<div className="dvBox dvBugEmpty"><Icon/><h3>{tab?'No fixed bugs yet':'No new bugs'}</h3>
      <p>{tab?'Resolved reports and your fix notes will appear here.':'Admin reports for your projects will appear here.'}</p></div>}
    <div className="dvGrid">
      {rows.map(({project,bug})=>{
        const stage=['Submitted','Completed'].includes(project.status)?project.status:bug.stage
        return <article className="dvBox dvBug" key={bug.id}>
          <div className="dvLine"><small>{project.id}</small><span className={'dvTag '+stage}>{stage} project</span></div>
          <h3><Link to={path(project)}>{project.name} <ChevronRight/></Link></h3>
          {stage!==project.status&&<p>Current status · {project.status}</p>}
          <div className="dvRule">
            <small>Reported by Admin · {dateText(bug.date)}</small>
            <h3>{bug.title}</h3><p>{bug.description}</p>
          </div>
          {bug.fixedAt?<div className="dvRule"><b className="dvGood">Fixed · {dateText(bug.fixedDate)}</b><p>{bug.resolution}</p></div>
            :<Resolution project={project} bug={bug} remote={remote} done={()=>pick(1)}/>}
        </article>
      })}
    </div>
  </>
}
