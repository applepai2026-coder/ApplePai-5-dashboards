export const views = [
  {role:'Admin', title:'Branch performance', metric:'₹58,700', label:'Revenue today', description:'Compare daily collections across locations and see which branch needs attention.', rows:[['Bandra','18 bookings','₹24,800'],['Andheri','14 bookings','₹18,600'],['Juhu','10 bookings','₹15,300']]},
  {role:'Manager', title:'Booking calendar', metric:'18 visits', label:'Bandra · Today', description:'Check the next arrival, assigned stylist and open slots before accepting a walk-in.', rows:[['10:00 am','Haircut · Riya','Checked in'],['11:30 am','Colour · Meera','Confirmed'],['12:30 pm','Hair spa · Tara','Open']]},
  {role:'Staff', title:'My appointments', metric:'5 visits', label:'My shift · Today', description:'See your own schedule and review each service before the client arrives.',rows:[['10:00 am','Anya M.','Haircut'],['11:30 am','Maya S.','Blow dry'],['2:00 pm','Dia V.','Hair spa']]},
  {role:'Client', title:'Online booking', metric:'Hair spa', label:'Juhu · 45 minutes', description:'Let clients choose a location, service and available time from their phone.',rows:[['Morning','10:00 am','Available'],['Afternoon','2:30 pm','Available'],['Evening','5:00 pm','Booked']]},
  {role:'Staff', title:'Client history', metric:'Anya M.', label:'Visit history · All branches', description:'Review previous services and colour formulas before a returning client takes a seat.',rows:[['12 Dec','Hair colour','Shade 5.3'],['10 Oct','Hair spa','Hydration'],['21 Sep','Haircut','Long layers']]},
  {role:'Manager', title:'Checkout', metric:'₹2,200', label:'Bandra · Invoice 108', description:'Review service charges, apply a discount and confirm the payment total.', rows:[['Hair spa','45 min','₹1,500'],['Blow dry','25 min','₹900'],['Discount','Member','−₹200']]}
]

export function Preview({view, mobile=false}) {
  return <div className={'canvas '+(mobile?'phone':'desktop')}>
    <div className="mock">
      <div className="mockBar"><img src="/mark.svg" width="19" alt=""/>ApplePai <span>{view.role}</span></div>
      <div className="mockBody">
        <strong>{view.title}</strong>
        <div className="summaryBox">
          <div>{view.label}<b>{view.metric}</b></div>
          {view.role==='Admin' && <div className="bars" aria-hidden="true">{[34,54,45,64,86,72,100].map(h=><i key={h} style={{height:h+'%'}}/>)}</div>}
        </div>
        {view.rows.map(([first,second,last])=><div key={first} className="mockRow"><b>{first}</b><span>{second}</span><span>{last}</span></div>)}
      </div>
    </div>
  </div>
}

export function Choices({values,value,change,label}) {
  return <div className="choices" role="group" aria-label={label}>
    {values.map(option=><button key={option} aria-pressed={value===option} onClick={()=>change(option)}>{option}</button>)}
  </div>
}
