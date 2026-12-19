import SiteImage from './SiteImage'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, MessageCircle, ReceiptText } from 'lucide-react'
import { Button } from '../components/ui'

import { Preview, views } from './Previews'
import { Enquiry } from './Enquiry'

import Gallery from './Gallery'
import { Play, Film } from 'lucide-react'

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

// Use the 11-character YouTube ID from each approved walkthrough.
const tours = [
  { role:'Admin', id:'', topic:'Branch performance', description:'Compare sales, bookings and team activity across locations.' },
  { role:'Manager', id:'', topic:'Daily operations', description:'Manage the appointment calendar, assign stylists and close the register.' },
  { role:'Staff', id:'', topic:'Stylist schedule', description:'Review upcoming appointments and check client preferences before a service.' },
  { role:'Client', id:'', topic:'Online booking', description:'Choose a branch, service and appointment time from a phone.' }
]

function VideoCard({tour}) {
  const {role,id,topic,description} = tour
  const title = role + ' dashboard'
  return <article className="tour">
    {id ? <a className="poster" href={'https://www.youtube.com/watch?v='+id}
      target="_blank" rel="noopener noreferrer" aria-label={'Watch '+title+' on YouTube (new tab)'}>
      <img loading="lazy" src={'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'} alt=""/>
      <span className="play"><Play fill="currentColor" size={22}/></span>
    </a> : <div className="poster">
      <span className="tourLabel"><Film size={16}/>Coming soon</span>
      <span className="tourTopic">{topic}</span>
    </div>}
    <h3>{title}</h3><p>{description}</p>
  </article>
}

export function SalonCRM({embedded=false}) {
  const Heading = embedded ? 'h2' : 'h1'
  return <section className="wrap inner" id="videos">
    <div className="eyebrow">Salon CRM · Video walkthroughs</div>
    <Heading>One salon. <em>Every view.</em></Heading>
    <div className="tours">{tours.map(tour=><VideoCard key={tour.role} tour={tour}/>)}</div>
    {!embedded && <div className="gridList">
      <article><h3>Across branches</h3><p>Compare daily revenue, check capacity and follow returning clients across locations.</p></article>
      <article><h3>Inside each branch</h3><p>Plan shifts around upcoming services and review discounts before closing the register.</p></article>
      <article><h3>Public booking</h3><p>Clients choose their preferred branch, service and time. The team sees the booking in its calendar.</p></article>
    </div>}
    <div className="quote"><h2>Pricing for <em>your setup.</em></h2>
      <p>Tell us how many branches you run and what support you need for a tailored quote.</p>
      <div className="buttons"><Button asChild><Link to="/#contact">Request a demo</Link></Button><Button asChild variant="outline"><Link to="/?topic=Pricing%20quote#contact">Request a quote</Link></Button></div>
    </div>
  </section>
}

const projects = [
  {slug:'studio-bloom',name:'Studio Bloom',headline:'A familiar visit at any branch',image:'/studio.webp',alt:'Warm salon interior with a row of styling stations',screens:[4,2],
    challenge:'A returning client visits Juhu after a colour appointment in Bandra. Her new stylist needs the exact shade before mixing the colour.',
    approach:'The stylist opens the day’s appointment and checks the most recent service note, including the formula used at the previous branch.',
    outcome:'The stylist can confirm the previous shade with the client before starting, without calling the other branch.'},
  {slug:'sunday-studio',name:'Sunday Studio',headline:'A smoother Saturday schedule',image:'/salon.webp',alt:'Stylist finishing a client’s hair',screens:[3,1],
    challenge:'A walk-in arrives while the front desk is checking online bookings for the afternoon. Two stylists share a single open time slot.',
    approach:'The booking calendar pairs each time with an available stylist. The receptionist checks the next open slot while online clients browse the same schedule.',
    outcome:'The receptionist can offer a specific time and stylist while keeping existing appointments in view.'}
]

export function Portfolio({embedded=false}) {
  const Heading = embedded ? 'h2' : 'h1'
  return <section id="portfolio" className="wrap inner">
    <div className="eyebrow">Portfolio</div><Heading>Salon stories <em>in practice.</em></Heading>
    <p>Two fictional case studies show how the CRM fits into a working day.</p>
    {embedded ? <div className="tiles">{projects.map(project=>
      <article key={project.slug}>
        <SiteImage className="studio" loading="lazy" src={project.image} alt={project.alt}/>
        <h3 className="caption">{project.name}</h3>
        <p>{project.headline}</p>
        <details><summary>View case study <ArrowRight size={18}/></summary>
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
    <Link className="eyebrow" to="/#portfolio">Portfolio / Concept study</Link>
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
    ['Browser storage','ApplePai saves your light or dark theme preference in local storage. Clearing site data removes that preference. The demo uses a browser key for a monthly workspace in Supabase. Photos are uploaded to Cloudinary and accessible by link. Use fictional data only. Clearing browser data disconnects the workspace.'],
    ['Account previews','Login, invitation and verification screens simulate account actions. Use sample passwords and codes only.']
  ] : [
    ['Using this preview','Explore the public pages and sample software using fictional information. Submitting an enquiry contacts our team and does not create a booking or contract.'],
    ['Example content','Portfolio stories, testimonials and dashboard figures are illustrative. The sample screens describe proposed product workflows.'],
    ['Pricing and delivery','A tailored quote depends on branch count, features and support requirements. The preview does not accept payments or confirm a delivery date.']
  ]
  return <section className="wrap inner reading"><div className="eyebrow">Website preview</div>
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
