import {Link} from 'react-router-dom'
import {ArrowUpRight} from 'lucide-react'
import type {ReactNode} from 'react'
import '../../adl/site-designs.css'

const covers = {
 SG1002: ['Sage House','A moment for you.'],
 RS1503: ['Rose Edit','Find your signature.'],
 BL2004: ['Cobalt Studio','Fresh cut. New energy.'],
 TR3005: ['Terra Muse','Made for you.'],
 NO4006: ['Noir Reserve','The art of detail.']
}
const code=new URLSearchParams(location.search).get('design') || ''
const active=Object.prototype.hasOwnProperty.call(covers,code) ? covers[code as keyof typeof covers] : undefined
if(active) document.documentElement.dataset.design=code

export function DesignHero({children}:{children:ReactNode}){
 if(!active)return <>{children}</>
 return <div className="dsCover">
   {children}
   <div className="dsTitle">
     <span>{active[0]}</span>
     <h1>{active[1]}</h1>
     <Link to="/services">Book a service <ArrowUpRight size={16}/></Link>
   </div>
 </div>
}
