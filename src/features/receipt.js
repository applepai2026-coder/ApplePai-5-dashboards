import {moneyIN} from './ownerPricing'
import {designFor} from './siteDesigns'

export function downloadReceipt(r){
 const canvas=document.createElement('canvas')
 canvas.width=1200;canvas.height=1610
 const ctx=canvas.getContext('2d')
 ctx.scale(2,2)
 function box(x,y,w,h,color,radius=0){
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,radius);ctx.fill()
 }
 function text(value,x,y,size=16,weight=500,color='#211f3e',align='left',max=504){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px "DM Sans Variable", sans-serif'
  ctx.textAlign=align;ctx.fillText(String(value??''),x,y,max)
 }
 const violet='#5134d6',muted='#64647b'
 box(0,0,600,805,'#efeeff')
 box(16,16,568,773,'white',24)
 const glow=ctx.createLinearGradient(0,0,570,210)
 glow.addColorStop(0,'#30168c');glow.addColorStop(1,'#8056ff')
 box(30,30,540,170,glow,20)
 text('ApplePai',51,72,24,800,'white')
 text(r.test?'TEST RECEIPT':'PAYMENT RECEIPT',546,70,14,700,'white','right')
 text(moneyIN(r.amount),51,138,44,800,'white')
 text(r.test?'Simulation only · No funds transferred':'Payment received',51,172,16,550,'white')
 text(r.salon,48,244,22,750)
 text([r.owner,r.phone].filter(Boolean).join(' · '),48,270,16,500,muted)
 const s=r.summary
 const lines=s?[
  ['Salon CRM · '+s.branches,s.base],['Domain · '+s.years+(s.years===1?' year':' years'),s.domain],
  ['Supabase · First year',s.database],[(s.designName||designFor(s.designCode)?.name||'Website')+' · '+s.designCode,s.designFee],
  ['Cloudinary 25 GB & hosting',0]
 ]:[['Salon CRM package',r.amount]]
 box(40,294,520,279,'#f7f7fd',16)
 lines.forEach(([label,value],i)=>{
  text(label,58,331+41*i,16,550,'#25223b','left',325)
  text(value?moneyIN(value):'Included',542,331+41*i,16,700,value?'#25223b':'#067658','right')
 })
 box(58,514,484,1,'#dcd8ef')
 text('Order total',58,550,18,750)
 text(moneyIN(r.amount),542,551,23,800,violet,'right')
 const date=new Date(r.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'
 for(const [i,[k,v]] of [['Invoice',r.invoice],['Reference',r.reference],['Date',date]].entries()){
  text(k,48,620+i*39,15,550,muted)
  text(v,552,620+i*39,15,650,'#211f3e','right',390)
 }
 text('ApplePai  /  Salon CRM',300,756,16,700,violet,'center')
 const a=document.createElement('a')
 a.href=canvas.toDataURL('image/png')
 a.download='ApplePai-'+(r.test?'TEST-':'')+r.invoice+'.png'
 a.click()
}
