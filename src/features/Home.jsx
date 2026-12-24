import SiteImage from './SiteImage'
import { motion } from 'motion/react'
import { useState, useEffect, useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import {
  CircleUserRound,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  TrendingUp,
  Check,
  LayoutGrid,
  Menu,
  Plus,
  Store,
  Users,
  Wallet,
  X,
  HeartHandshake,
} from 'lucide-react'
import { InstallButton } from '../components/Install'
import { Brand, Button, ThemeSwitch } from '../components/ui'

import { About, Portfolio, SalonCRM } from './Public'
import Gallery from './Gallery'
import { Enquiry } from './Enquiry'
import { useScrollEffects } from './useScrollEffects'

const links = [
  ['Products', '/#products'],
  ['UI gallery', '/#gallery'],
  ['About us', '/#about'],
  ['Portfolio', '/#portfolio'],
  ['Contact', '/#contact'],
]
const features = [
  [
    CalendarDays,
    'Appointments',
    'Find open slots without calling each branch. See bookings and stylist availability together.',
  ],
  [
    Users,
    'Client profiles',
    'Keep service history, preferences and visit notes together when a client changes location.',
  ],
  [
    HeartHandshake,
    'Team management',
    'Coordinate shifts and match appointments to the right stylist across branches.',
  ],
  [Wallet, 'Billing', 'Track service charges, discounts and payments from checkout to daily close.'],
  [
    ChartNoAxesCombined,
    'Reports',
    'Compare bookings and revenue across branches without combining spreadsheets.',
  ],
]
const faqs = [
  [
    'Can I manage multiple salons with one account?',
    'Yes. Owners can switch between individual branches and a combined view for the entire business.',
  ],
  [
    'What can my staff see?',
    'The owner view covers all branches. Managers work with their branch and stylists see their own schedule and assigned services.',
  ],
  [
    'Can clients book online?',
    'The public booking flow lets clients choose a branch, service and available appointment time.',
  ],
  [
    'How much does ApplePai cost?',
    'The branch-based (₹38,000 for one, ₹60,000 for 2–5, ₹70,000 for 6–10) base price excludes the required domain, database fees for 6–10 branches and optional paid designs. It includes four web apps, four QR codes, on-site setup and one month of bug fixes.',
  ],
]

function DemoButton({ children = 'Request a demo' }) {
  return (
    <Button asChild>
      <Link to="/#contact">
        {children}
        <ArrowUpRight size={18} />
      </Link>
    </Button>
  )
}

function Header() {
  const menuButton = useRef(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!e.target.closest('header')) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  const [active, setActive] = useState('')
  const location = useLocation()
  useEffect(() => setOpen(false), [location])
  useEffect(() => {
    const sections = links.map(([, url]) => document.getElementById(url.slice(2))).filter(Boolean)
    if (!sections.length) return
    function update() {
      const current = sections
        .filter((section) => section.getBoundingClientRect().top <= window.innerHeight * 0.35)
        .at(-1)
      setActive(current?.id)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  return (
    <header
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          setOpen(false)
          menuButton.current.focus()
        }
      }}
    >
      <div className="wrap top">
        <div className="ownerEntry"><Link aria-label="Salon owner login" to="/owner" style={{display:'grid',placeItems:'center',width:36,height:44}}><CircleUserRound size={23}/></Link><Brand /></div>
        <motion.nav
          initial={false}
          animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }}
          aria-label="Main navigation"
          className={open ? 'expanded' : ''}
          onClick={() => setOpen(false)}
        >
          {links.map(([name, url]) => (
            <Link key={url} to={url} aria-current={active === url.slice(2) ? 'location' : undefined}>
              {name}
            </Link>
          ))}
        </motion.nav>
        <div className="actions">
          <ThemeSwitch />
          <DemoButton />
          <button
            ref={menuButton}
            className="mobile icon"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}

const published = () =>
  JSON.parse(sessionStorage.getItem('applepai-admin-v1') || '{}').content?.filter((r) => r.live) || []
function Hero() {
  const hero = published().find((r) => r.section === 'Homepage')?.live
  return (
    <div className="heroStage">
      <svg className="silk" viewBox="0 0 1600 460" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 42 }, (_, i) => (
          <path
            key={i}
            d={
              'M-20 ' +
              (125 + i * 5) +
              ' C420 ' +
              (550 - i * 4) +
              ' 580 ' +
              (80 + i * 6) +
              ' 1010 ' +
              (290 - i * 3) +
              ' S1520 ' +
              (140 + i * 4) +
              ' 1640 ' +
              (60 + i * 3)
            }
          />
        ))}
      </svg>
      <section className="wrap hero">
        <div className="intro">
          <div className="eyebrow">
            <span className="dot" />
            Salon management software
          </div>
          {hero ? (
            <>
              <h1>{hero.title}</h1>
              <p>{hero.body}</p>
            </>
          ) : (
            <>
              <h1>
                Your salon,
                <br />
                <em>beautifully run.</em>
              </h1>
              <p>
                Manage appointments, clients, staff and revenue across every branch from one simple
                workspace.
              </p>
            </>
          )}
          <div className="buttons">
            <DemoButton />
            <Button asChild variant="outline">
              <Link to="/#gallery">
                <LayoutGrid size={18} />
                Explore UI gallery
              </Link>
            </Button>
          </div>
        </div>
        <div className="photo">
          <SiteImage
            src={hero?.url || '/salon.webp'}
            fetchPriority="high"
            alt="A stylist arranging a client's hair in a sunlit salon"
          />
          <div className="float appointment">
            <span className="check">
              <Check size={19} />
            </span>
            <div>
              <strong>Booking confirmed</strong>
              <small>Hair spa · Today, 2:30 pm</small>
            </div>
          </div>
          <div className="float earnings" aria-label="Sample revenue">
            <div className="sparkLabel">
              Today’s revenue <TrendingUp size={17} />
            </div>
            <strong>₹58,700</strong>
            <svg viewBox="0 0 174 48" aria-hidden="true">
              <defs>
                <linearGradient id="revenue" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".32" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M1 38 C14 40 18 22 28 26 S44 40 57 24 S77 26 91 17 S105 5 121 17 S148 3 170 4 V48H1Z"
                fill="url(#revenue)"
              />
              <path
                d="M1 38 C14 40 18 22 28 26 S44 40 57 24 S77 26 91 17 S105 5 121 17 S148 3 170 4"
                stroke="currentColor"
                strokeWidth="2.6"
                fill="none"
              />
              <circle cx="170" cy="4" r="3.8" fill="currentColor" />
            </svg>
          </div>
        </div>
      </section>
    </div>
  )
}

function Product() {
  return (
    <>
      <div className="strip">
        <div className="wrap">
          {features.map(([Icon, name]) => (
            <a key={name} href="#features">
              <Icon />
              {name}
            </a>
          ))}
        </div>
      </div>
      <section className="wrap why" id="products" aria-labelledby="why-title">
        <div>
          <div className="eyebrow">Why us</div>
          <h2 id="why-title">
            Why <em>ApplePai?</em>
          </h2>
          <p>
            We build CRM software for independent salon owners. Whether you run two branches or ten, you
            can see how each one is doing without calling every manager.
          </p>
          <a className="textLink" href="#contact">
            Request a demo <ArrowRight size={17} />
          </a>
        </div>
        <ul>
          <li>
            <CalendarDays />
            <div>
              <strong>Fill gaps in the day</strong>
              <p>Find an available stylist and offer a walk-in a time that works.</p>
            </div>
          </li>
          <li>
            <HeartHandshake />
            <div>
              <strong>Make regulars feel known at every branch</strong>
              <p>See a client’s last service and preferred colour, even at a new location.</p>
            </div>
          </li>
          <li>
            <ChartNoAxesCombined />
            <div>
              <strong>Know where to focus</strong>
              <p>Compare bookings and sales by branch before the day ends.</p>
            </div>
          </li>
        </ul>
      </section>
      <Gallery embedded />
      <SalonCRM embedded />
      <section className="wash" id="features">
        <div className="wrap section">
          <div className="eyebrow">Features</div>
          <h2>
            Less coordination. <em>More care.</em>
          </h2>
          <p>
            When calendars, client notes and daily sales live in different places, even a simple booking
            can take three phone calls. ApplePai gives each branch a shared view of the day.
          </p>
          <div className="gridList">
            {[
              ...features,
              [
                Store,
                'Branch controls',
                'Give each manager a local view while keeping a single overview for the owner.',
              ],
            ].map(([Icon, name, desc]) => (
              <article key={name}>
                <Icon />
                <h3>{name}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

function Details() {
  return (
    <>
      <section className="wrap section" id="how">
        <div className="eyebrow">How it works</div>
        <h2>
          From setup to <em>first booking.</em>
        </h2>
        <div className="gridList">
          {[
            ['Set up your branches', 'Add locations, opening hours, services and prices.'],
            [
              'Invite your team',
              'Assign managers and stylists to their branches and set working hours.',
            ],
            [
              'Open your calendar',
              'Take online and walk-in bookings, then track each visit through checkout.',
            ],
          ].map(([title, desc], i) => (
            <article key={title}>
              <span className="step">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
      </section>
      <About embedded />
      <Portfolio embedded />

      {published()
        .filter((r) => r.section !== 'Homepage')
        .map(({ id, live, section }) => (
          <section className="wrap section" key={id}>
            <div className="eyebrow">{section}</div>
            <h2>{live.title}</h2>
            <p>{live.body}</p>
            {live.url && (
              <img loading="lazy" style={{ maxHeight: 440 }} src={live.url} alt={live.title} />
            )}
          </section>
        ))}
      <section className="wrap section split" id="faq">
        <h2>
          Frequently asked <em>questions.</em>
        </h2>
        <div>
          {faqs.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="wash" id="contact">
        <Enquiry embedded />
      </div>
    </>
  )
}

export default function Home() {
  useScrollEffects()
  return (
    <div className="landing">
      <Hero />
      <Product />
      <Details />
    </div>
  )
}

export function PublicLayout() {
  const { pathname } = useLocation()
  return (
    <>
      <a href="#content" className="adlSkip">
        Skip to content
      </a>
      <Header key={pathname} />
      <main id="content">
        <Outlet />
      </main>
      <footer className="wrap">
        <Brand />
        <InstallButton />
        {links.map(([name, url]) => (
          <Link key={url} to={url}>
            {name}
          </Link>
        ))}

        <div className="footLinks">
          <small>© 2026 ApplePai</small>
          <Link to="/#features">Features</Link>
          <Link to="/#how">How it works</Link>
          <Link to="/#faq">FAQs</Link>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms and Conditions</Link>
          <Link to="/refunds">Cancellation and Refund Policy</Link>
          <Link to="/products/salon-crm">Pricing</Link>
          <a href="/owner?tab=purchase">Owner login</a>
        </div>
      </footer>
    </>
  )
}
