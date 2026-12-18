import {lazy,Suspense,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter,Routes,Route} from 'react-router-dom'
const screens={
  Distributor:lazy(()=>import('./distributor/Distributor')),
  Partner:lazy(()=>import('./partner/Partner')),
  Developer:lazy(()=>import('./developer/Developer')),
  Admin:lazy(()=>import('./admin/Admin')),
}
export default function InspectDashboard({inspection,exit}){
  const root=useRef(null)
  const {me,data}=inspection
  useEffect(()=>{
    const Screen=screens[me.role]
    const path='/'+me.role.toLowerCase()
    const routes={Admin:'/:page?/:focus?',Developer:'/:section?/:id?/:tab?'}
    const app=createRoot(root.current)
    // Isolate navigation from the real account. Never pass the operator's write methods.
    const denied=async()=>{throw Error('Read-only dashboard')}
    const remote={me,data,save:denied,upload:denied,reset:denied,inspect:()=>{},refresh:()=>{},download:()=>{},readOnly:true}
    app.render(<MemoryRouter initialEntries={[path]}><Suspense fallback={<p>Opening dashboard…</p>}><Routes>
      <Route path={path+(routes[me.role]||'/:section?')} element={<Screen remote={remote} preview={data}/>}/>
    </Routes></Suspense></MemoryRouter>)
    return ()=>queueMicrotask(()=>app.unmount())
  },[me,data])
  return <><div className="apViewing" role="region" aria-label="Read-only access">Viewing {me.name} · Read only <button onClick={exit}>Exit preview</button></div>
    <div ref={root} className="apInspect" onSubmitCapture={e=>{e.preventDefault();e.stopPropagation()}}/></>
}
