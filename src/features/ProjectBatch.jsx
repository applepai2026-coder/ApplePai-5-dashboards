import {useState} from 'react'

// Keep totals, status tabs and search on the complete authorized collection.
// Only mount visible cards so long project lists stay responsive.
export default function ProjectBatch({rows,className,children}){
  const [limit,more]=useState(24)
  return <>
    <div className={className}>{rows.slice(0,limit).map(children)}</div>
    {rows.length>limit&&<button type="button" className="pjBtn" onClick={()=>more(n=>n+24)}>
      Show more projects ({rows.length-limit})
    </button>}
  </>
}
