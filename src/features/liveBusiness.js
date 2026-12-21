// The channel carries no business data. All reads still go through the API.
export function watchBusiness(client,userId,refresh,environment=window){
  const doc=environment.document
  let stopped=false,running=false,pending=false,timer,interval
  const schedule=()=>{
    if(stopped)return
    pending=true
    if(running||timer||doc.hidden||environment.navigator.onLine===false)return
    timer=environment.setTimeout(async()=>{
      timer=null
      if(stopped||doc.hidden||environment.navigator.onLine===false)return
      running=true
      pending=false
      try{await refresh()}finally{
        running=false
        if(pending)schedule()
      }
    },180)
  }
  const cadence=ms=>{
    environment.clearInterval(interval)
    interval=environment.setInterval(schedule,ms)
  }
  cadence(12000)
  const channel=client.channel('business-'+userId+'-'+crypto.randomUUID(),{config:{postgres_changes_options:{wait:true}}})
    .on('postgres_changes',{event:'*',schema:'public',table:'applepai_sync',filter:'recipient=eq.'+userId},schedule)
    .subscribe(status=>{
      if(stopped)return
      const connected=status==='SUBSCRIBED'
      cadence(connected?60000:12000)
      schedule() // close the subscription gap and check once on disconnect
    })
  environment.addEventListener('online',schedule)
  environment.addEventListener('focus',schedule)
  doc.addEventListener('visibilitychange',schedule)
  const stop=()=>{
    stopped=true
    environment.clearInterval(interval)
    environment.clearTimeout(timer)
    environment.removeEventListener('online',schedule)
    environment.removeEventListener('focus',schedule)
    doc.removeEventListener('visibilitychange',schedule)
    void client.removeChannel(channel)
  }
  return Object.assign(stop,{refresh:schedule})
}
