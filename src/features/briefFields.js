export const roles=['admin','manager','staff','client']
export const roleNames=['Admin','Manager','Staff','Public site']
export const sections=[
 ['Salon & brand',[
  ['brand','Salon display name','As it should appear across the apps',true],
  ['locations','Branches & contact details','One per line • name, address, phone, WhatsApp, map link and hours',true],
  ['branding','Visual identity','Logo, colours, tagline, language and style preferences']]],
 ['Admin',[
  ['billing','Invoices & business settings','Legal name, GST if applicable, tax rates, payment methods and receipt footer'],
  ['catalog','Products & inventory','Product, SKU, price, stock, category and branch'],
  ['rules','Policies & reporting','Offers, memberships, loyalty, cancellations, refunds and reporting needs']]],
 ['Manager',[
  ['services','Services & prices','One per line • category, service, ₹ price, minutes, available branches',true],
  ['booking','Booking rules','Slot length, booking window, breaks, closures, walk-ins and reminders',true],
  ['managers','Manager responsibilities','Names, assigned branches, approval rules and permissions']]],
 ['Staff',[
  ['staff','Team & schedules','Names, roles, branch, services, shifts, days off and commission rules. Enter “Owner only” if applicable.',true],
  ['attendance','Attendance & leave','Check-in, late policy, leave and staff notifications']]],
 ['Public site',[
  ['website','Homepage content','Headline, about, highlights, offers and calls to action',true],
  ['social','Customer contact','Social links, email, directions, booking number and FAQs'],
  ['notes','Additional requirements','Anything to verify before development or handover']]]
]
export const mediaKinds=['Logo','Homepage banner','Salon interior','Service','Team','Product','Gallery','Other']
export const activeBuild=p=>['New assignment','In progress','Revision requested','Revision required'].includes(p?.status)
