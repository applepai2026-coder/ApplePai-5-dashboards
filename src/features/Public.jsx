import SiteImage from './SiteImage'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, MessageCircle, ReceiptText } from 'lucide-react'
import { Button } from '../components/ui'

import { Preview, views } from './Previews'
import { Enquiry } from './Enquiry'

import Gallery from './Gallery'


function More({to,children}) {
  return <Link className="textLink" to={to}>{children}<ArrowRight size={17}/></Link>
}

export function About({embedded=false}) {
  const Heading = embedded ? 'h2' : 'h1'
  return <section id="about" className="wrap inner">
    <div className="pair">
      <div><div className="eyebrow">About ApplePai</div>
        <Heading>Built for the <em>salon floor.</em></Heading>
        <p>ApplePai builds software for independent salon owners. We start with the moments that connect a business across locations, from a receptionist finding a slot to a stylist remembering a favourite colour.</p>
        <More to="/#contact">Get in touch</More>
      </div>
      <SiteImage className="studio" src="/studio.webp" alt="Sunlit salon with arched mirrors and leather chairs"/>
    </div>
    <div className="gridList">
      <article><h3>Our mission</h3><p>Give salon teams a single place to coordinate appointments, client care and the daily close.</p></article>
      <article><h3>Our vision</h3><p>Help independent salons open their next branch while keeping every visit personal.</p></article>
      <article><h3>Company enquiries</h3><p>Reach our team for questions about ApplePai, our product or a potential partnership.</p><More to="/?topic=General%20enquiry#contact">Contact our team</More></article>
    </div>
  </section>
}

function Products() {
  return <section className="wrap inner">
    <div className="eyebrow">Products</div><h1>Software for <em>salons.</em></h1>
    <div className="pair productCard">
      <Preview view={views[0]}/>
      <div><h2>Salon CRM</h2><p>Manage bookings, client histories, shifts and billing across locations. Give owners, managers, stylists and clients their own view of the same schedule.</p>
        <div className="buttons"><Button asChild><Link to="/products/salon-crm">Explore Salon CRM <ArrowRight size={17}/></Link></Button></div>
      </div>
    </div>
  </section>
}

const recordings = {
  "admin": {
    "poster": "https://res.cloudinary.com/edrhskoy/image/upload/v1797867816/applepai/public/tours/v3/admin.jpg",
    "video": "https://res.cloudinary.com/edrhskoy/video/upload/v1797867818/applepai/public/tours/v3/admin.mp4"
  },
  "manager": {
    "poster": "https://res.cloudinary.com/edrhskoy/image/upload/v1797867819/applepai/public/tours/v3/manager.jpg",
    "video": "https://res.cloudinary.com/edrhskoy/video/upload/v1797867820/applepai/public/tours/v3/manager.mp4"
  },
  "staff": {
    "poster": "https://res.cloudinary.com/edrhskoy/image/upload/v1797867822/applepai/public/tours/v3/staff.jpg",
    "video": "https://res.cloudinary.com/edrhskoy/video/upload/v1797867823/applepai/public/tours/v3/staff.mp4"
  },
  "client": {
    "poster": "https://res.cloudinary.com/edrhskoy/image/upload/v1797867825/applepai/public/tours/v3/client.jpg",
    "video": "https://res.cloudinary.com/edrhskoy/video/upload/v1797867826/applepai/public/tours/v3/client.mp4"
  }
}
const tours = [
  ['Admin','Review branch performance and open the appointment book.'],
  ['Manager','Check daily operations and browse services for a booking.'],
  ['Staff','Explore the stylist workspace and service durations.'],
  ['Client','Browse the salon homepage and service menu.']
]
function VideoCard({tour:[role,description]}) {
  const {poster,video}=recordings[role.toLowerCase()]
  return <article className="tour">
    <video controls playsInline preload="none" width="1280" height="800" style={{width:'100%',height:'auto',borderRadius:16}} poster={poster} aria-label={role+' dashboard recording'} aria-describedby={'tour-'+role}>
      <source src={video} type="video/mp4"/>
      <a href={video}>Open recording</a>
    </video>
    <h3>{role} dashboard</h3><p id={'tour-'+role}>{description}</p>
    <More to={'/crm-preview/'+role.toLowerCase()}>Try the {role} demo</More>
  </article>
}

export function SalonCRM({embedded=false}) {
  const Heading = embedded ? 'h2' : 'h1'
  return <section className="wrap inner" id="videos">
    <div className="eyebrow">Salon CRM · Video walkthroughs</div>
    <Heading>One salon. <em>Every view.</em></Heading>
    <p>Silent screen recordings from our working CRM with sample salon data.</p>
    <div className="tours">{tours.map(tour=><VideoCard key={tour[0]} tour={tour}/>)}</div>
    {!embedded && <div className="gridList">
      <article><h3>Across branches</h3><p>Compare daily revenue, check capacity and follow returning clients across locations.</p></article>
      <article><h3>Inside each branch</h3><p>Plan shifts around upcoming services and review discounts before closing the register.</p></article>
      <article><h3>Public booking</h3><p>Clients choose their preferred branch, service and time. The team sees the booking in its calendar.</p></article>
    </div>}
    <div className="quote"><h2>Salon CRM from <em>₹38,000</em></h2>
      <p>Single branch ₹38,000 · 2–5 branches ₹60,000 · 6–10 branches ₹70,000. A domain is required and charged separately. Database fees apply for 6–10 branches. Paid designs are optional. The base price includes the Admin, Manager, Staff and Client web apps, four QR codes and on-site setup within three working days of full payment. We include one month of bug fixes from handover. Purchases are non-refundable.</p>
      <div className="buttons"><Button asChild><Link to="/#contact">Request a demo</Link></Button><Button asChild variant="outline"><Link to="/?topic=Pricing%20quote#contact">Request a quote</Link></Button></div>
    </div>
  </section>
}

const projects = [
  {slug:'studio-bloom',name:'Multi-branch operations',headline:'Compare appointment revenue by branch',image:recordings.admin.poster,alt:'ApplePai Admin branch dashboard',screens:[4,2],
    challenge:'A salon owner needs to compare appointment income across branches.',
    approach:'Choose a location and date in Admin, then compare appointment revenue with the weekly and monthly figures.',
    outcome:'Open the transaction list to check the bookings behind the totals.'},
  {slug:'sunday-studio',name:'Salon appointments',headline:'A smoother Saturday schedule',image:recordings.staff.poster,alt:'Appointment services in the Staff workspace',screens:[3,1],
    challenge:'A walk-in arrives while the front desk is checking online bookings for the afternoon. Two stylists share a single open time slot.',
    approach:'The booking calendar pairs each time with an available stylist. The receptionist checks the next open slot while online clients browse the same schedule.',
    outcome:'The receptionist can offer a specific time and stylist while keeping existing appointments in view.'}
]

export function Portfolio({embedded=false}) {
  const Heading = embedded ? 'h2' : 'h1'
  return <section id="portfolio" className="wrap inner">
    <div className="eyebrow">Portfolio</div><Heading>Our CRM <em>in action.</em></Heading>
    <p>Explore two workflows in ApplePai Salon CRM using sample data.</p>
    {embedded ? <div className="tiles">{projects.map(project=>
      <article key={project.slug}>
        <SiteImage className="studio" loading="lazy" src={project.image} alt={project.alt}/>
        <h3 className="caption">{project.name}</h3>
        <p>{project.headline}</p>
        <details><summary>Explore workflow <ArrowRight size={18}/></summary>
          <p>{project.challenge}</p><p>{project.approach}</p><p>{project.outcome}</p>
        </details>
      </article>)}</div> : <div className="tiles">{projects.map(project=><Link key={project.slug} to={'/portfolio/'+project.slug}>
      <SiteImage className="studio" src={project.image} alt={project.alt}/>
      <div className="caption">{project.name}<ArrowUpRight/></div><p>{project.headline}</p>
    </Link>)}</div>}
  </section>
}

function CaseStudy({project}) {
  return <section className="wrap inner">
    <Link className="eyebrow" to="/#portfolio">Portfolio / CRM workflow</Link>
    <h1>{project.name}</h1>
    <div className="pair">
      <SiteImage className="studio" src={project.image} alt={project.alt}/>
      <div><h3>{project.headline}</h3><p>{project.challenge}</p>
        <h3>The workflow</h3><p>{project.approach}</p>
        <h3>Expected outcome</h3><p>{project.outcome}</p>
      </div>
    </div>
    <div className="tiles">{project.screens.map(i=><Preview key={i} view={views[i]}/>)}</div>
    <More to="/#gallery">Browse the UI gallery</More>
    <More to="/#portfolio">Back to all projects</More>
  </section>
}

function Contact() {
  const channels = [
    [CalendarDays,'Product demo','Walk through bookings, teams and branch reporting.'],
    [ReceiptText,'Pricing quote','Share your branch count and setup requirements.'],
    [MessageCircle,'General enquiry','Ask about ApplePai, support or partnerships.']
  ]
  return <section className="wrap inner">
    <div className="eyebrow">Contact us</div><h1>How can we <em>help?</em></h1>
    <p>Choose a topic to contact our team.</p>
    <div className="gridList">{channels.map(([Icon,name,text])=><article key={name}>
      <Icon/><h3>{name}</h3><p>{text}</p><More to={'/enquiry?topic='+encodeURIComponent(name)}>Start enquiry</More>
    </article>)}</div>
  </section>
}

function Notice({privacy}) {
  const sections = privacy ? [
    ['Enquiry details','Your contact details, salon information and preferred time are stored in Supabase for our team to respond to your enquiry.'],
    ['Browser storage','ApplePai saves your light or dark theme preference in local storage. Clearing site data removes that preference. The demo uses a browser key for a monthly workspace in Supabase. Photos are uploaded to Cloudinary and accessible by link. Use fictional data only. Clearing browser data disconnects the workspace. We schedule removal of demo records and images after the following calendar month.'],
    ['CRM demo','The demo is separate from ApplePai business accounts. Never enter real passwords or client information.']
  ] : [
    ['Using this preview','Explore the public pages and sample software using fictional information. Submitting an enquiry contacts our team and does not create a booking or contract.'],
    ['Example content','The portfolio and recordings show ApplePai software using sample salons, customers and figures.'],
    ['Pricing and delivery','The branch-based (₹38,000 for one, ₹60,000 for 2–5, ₹70,000 for 6–10) base covers four web apps and four QR codes. Add a required domain, database fees for 6–10 branches and any optional paid design. We deliver and set up the apps on site within three working days of full payment. Bug fixes are included for one month from handover. Purchases are non-refundable. The demo is free.']
  ]
  return <section className="wrap inner reading"><div className="eyebrow">ApplePai</div>
    <h1>{privacy?'Privacy notice':'Terms of use'}</h1>
    {sections.map(([heading,body])=><article key={heading}><h3>{heading}</h3><p>{body}</p></article>)}
    <More to="/contact">Contact ApplePai</More>
  </section>
}

export function NotFound() {
  return <section className="wrap inner"><div className="eyebrow">404</div>
    <h1>Page <em>not found.</em></h1><p>Check the address or return to the homepage.</p><More to="/">Back home</More></section>
}

export const pages = {
  '/about':['About us',About],
  '/products':['Products',Products],
  '/products/salon-crm':['Salon CRM',SalonCRM],
  '/portfolio':['Portfolio',Portfolio],
  ...Object.fromEntries(projects.map(project=>['/portfolio/'+project.slug,[project.name,()=> <CaseStudy project={project}/>]])),
  '/gallery':['UI gallery',Gallery],
  '/contact':['Contact',Contact],
  '/enquiry':['Enquiry',Enquiry],
  '/privacy':['Privacy notice',()=> <Notice privacy/>],
  '/terms':['Terms of use',Notice]
}
