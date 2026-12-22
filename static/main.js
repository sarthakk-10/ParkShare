import {adminTabs,createAdmin} from './admin.js'
import {mapView,center,local} from './map.js'
const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>[...p.querySelectorAll(s)]
const app=$('#app'), modal=$('#modal'), head=$('#head'), user=window.me, role=user?.role
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const icon=window.icon=(name,size=19)=>`<svg class="ico" width="${size}" height="${size}" aria-hidden="true"><use href="/static/vendor/icons.svg#${name}"/></svg>`
const money=n=>'₹'+Number(n).toLocaleString('en-IN')
const dt=s=>new Date(s).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})
const clock=h=>h===24?'Midnight':(h%12||12)+(h<12?' am':' pm')
const section=location.pathname, params=new URLSearchParams(location.search)
let data,tab=location.hash.slice(1)||(role==='driver'?'find':'overview'),origin=center,located=false,selected=0,map,modalMap,fx,modalFx,timer,charts=[],filter='all',serial=0
let query=JSON.parse(sessionStorage.getItem('yelahankaTrip')||'{"where":"","at":"","hours":"2"}')
const brand=`<a class="brand" href="/"><img src="/static/logo.svg" width="39" height="39" alt="">ParkShare</a>`
const pause=`<button type="button" class="pause round" data-pause aria-label="Pause animation">${icon('pause')}</button>`
const world=import('./world.js')
async function mount(el,mode='hero',color,dialog=false){
  const {scene}=await world
  if(!el?.isConnected)return
  const stop=scene(el,mode,color)
  if(dialog)modalFx=stop
  else fx=stop
}
const notice=$('#toast')
function toast(msg){
  ;(modal.open?modal:document.body).append(notice)
  notice.textContent=msg;notice.classList.add('on')
  clearTimeout(timer);timer=setTimeout(()=>notice.classList.remove('on'),4300)
}
async function api(path,body){
  const res=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json','X-ParkShare':'1'},body:JSON.stringify(body)}:{})
  if(res.status===401&&section==='/dashboard')location.assign('/auth')
  const json=await res.json().catch(()=>({error:'Could not load data. Try again.'}))
  if(!res.ok)throw new Error(json.error)
  return json
}
function handle(e){toast(e.message||'Please try again.');console.error(e)}
function cleanDialog(){
  modalMap?.destroy();modalFx?.();modalMap=modalFx=null
  notice.classList.remove('on');document.body.append(notice);modal.innerHTML=''
}
function openDialog(html,wide=false){
  cleanDialog()
  modal.className=wide?'wide':''
  modal.innerHTML=`<button class="round close" data-do="close" aria-label="Close">${icon('x')}</button>${html}`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
modal.addEventListener('close',()=>{if(!modal.open)cleanDialog()})
const button=(action,title,ic='',cls='',id='')=>`<button type="button" class="${cls}" data-do="${action}" data-id="${id}">${ic?icon(ic):''}${title}</button>`
const line=(title,detail)=>`<div class="between line"><span>${title}</span><b>${detail}</b></div>`
function form(title,html,submit,action,id=''){
  return `<form data-form="${action}" data-id="${id}" class="stack"><h2>${title}</h2>${html}<button class="primary fullbtn">${submit} ${icon('arrow-right')}</button></form>`
}
function searchBar(home=false){
  return `<form class="search ${home?'homeSearch':''}" data-form="search">
    <label>${icon('map-pin',22)}<span>Where to?<input name="where" list="areas" placeholder="BMSIT or nearby area" value="${esc(query.where)}" maxlength="100" autocomplete="off"></span></label>
    <datalist id="areas"><option>BMSIT</option><option>Avalahalli</option><option>Nagenahalli</option><option>Yelahanka</option></datalist>
    <label>${icon('calendar-days',21)}<span>Arrival · IST<select name="when"><option value="">Park now</option><option value="later" ${query.at?'selected':''}>Schedule</option></select></span></label>
    <label>${icon('clock-3',21)}<span>Duration<select name="hours">${Array.from({length:24},(_,i)=>`<option value="${i+1}" ${query.hours==i+1?'selected':''}>${i+1} hour${i?'s':''}</option>`).join('')}</select></span></label>
    <button class="primary">${icon('search',20)} ${home?'Find parking':'Search'}</button>
    <div class="later" ${!query.at?'hidden':''}><label>Arrival date and time (IST)<input type="datetime-local" name="at" value="${esc(query.at)}" ${query.at?'required':''}></label></div>
  </form>`
}
function landing(){
  document.body.className='landing'
  const host=role==='owner'?'/dashboard#places':'/auth/owner'
  head.innerHTML=`<div class="wrap nav">${brand}<div class="row">${user?'':`<a class="hostlink" href="${host}">List a space</a>`}<a class="btn dark" href="${user?'/dashboard':'/auth'}">${user?'Dashboard':'Sign in'} ${icon('arrow-up-right',17)}</a></div></div>`
  app.innerHTML=`<section class="hero"><div class="wrap">
    <div class="intro"><span class="eyebrow">${icon('map-pin',16)} Yelahanka, Bengaluru</span>
    <h1>Parking near<br><em>BMSIT.</em></h1>
    <p>Compare nearby spaces and choose a bay before you leave for college.</p></div>
    <div class="stage"><div id="world" class="world"></div>${pause}</div>
    <div id="search">${searchBar(true)}</div></div></section>
    <section class="wrap near"><div class="between"><h2>On campus & nearby</h2>
    <a class="textbtn" href="${user?'/dashboard':'/auth/driver'}" data-do="all">View map ${icon('arrow-right')}</a></div>
    <div class="cards" id="popular"></div><p class="muted tiny">Demo spaces only. Campus access and parking permission are not included.</p></section>
    <footer class="wrap between">${brand}<span>Yelahanka · Bengaluru</span></footer>`
  mount($('#world'))
  api('state?public=1').then(d=>{
    data=d
    $('#popular').innerHTML=d.places.slice(0,3).map((p,i)=>`<button class="popular" data-do="popular" data-id="${p.id}">
      <div class="illustration art${i}"><img src="/static/car${i}.webp" alt=""><span>${p.free} bays free</span></div>
      <div class="between"><h3>${esc(p.name)}</h3><b>${money(p.hourly_rate)}/hr</b></div>
      <p>${icon('map-pin',15)} ${esc(p.address)}</p></button>`).join('')||empty('No spaces are listed right now.')
  }).catch(handle)
}

const loginOptions={
  driver:{name:'Driver',icon:'car',caption:'Find a bay near BMSIT and manage your trips.',colour:0x214bf7},
  owner:{name:'Owner',icon:'house',caption:'Manage your spaces, prices and availability.',colour:0x10a277},
  admin:{name:'Admin',icon:'key-round',caption:'Review listings and manage ParkShare.',colour:0xffad09}
}
const requested=section.split('/')[2]||params.get('role')
const joinRole=Object.hasOwn(loginOptions,requested)?requested:'driver'
let signup=joinRole!=='admin'&&params.get('mode')==='signup'
function auth(){
  document.body.className='login'
  head.innerHTML=`<div class="wrap nav">${brand}<a href="/" class="textbtn">${icon('arrow-left',17)}Back home</a></div>`
  app.innerHTML=`<div class="wrap authgrid"><section class="studio"><small>${icon('map-pin',17)} YELAHANKA · BENGALURU</small><h1>${({driver:'Your space<br>is waiting.',owner:'Share your<br>space.',admin:'Admin<br>workspace.'})[joinRole]}</h1>
    <div class="world" id="world"></div>${pause}</section>
    <section id="account"></section></div>`
  mount($('#world'),'show',loginOptions[joinRole].colour)
  loginForm()
}
function loginForm(){
  const selected=loginOptions[joinRole]
  $('#account').innerHTML=`<div class="roles" aria-label="Account type">${Object.entries(loginOptions).map(([key,r])=>
    `<a href="/auth/${key}" ${key===joinRole?'aria-current="page"':''}>${icon(r.icon,18)} ${r.name}</a>`).join('')}</div>
    <h2>${selected.name} ${signup?'sign up':'sign in'}</h2>
    <p>${selected.caption}</p>
    <form class="stack" data-form="auth">
    <input type="hidden" name="role" value="${joinRole}">
    ${signup?`<label>Full name<input name="name" placeholder="Your name" minlength="2" maxlength="70" autocomplete="name" required></label>`:''}
    <label>Email address<input type="email" name="email" placeholder="you@example.com" autocomplete="email" required></label>
    <label>Password<div class="pw"><input type="password" name="password" autocomplete="${signup?'new':'current'}-password" placeholder="${signup?'At least 8 characters':'Enter your password'}" minlength="8" maxlength="128" required><button type="button" aria-label="Show or hide password" data-do="password">${icon('eye')}</button></div></label>
    <button class="primary">${signup?'Create '+joinRole+' account':'Sign in as '+joinRole} ${icon('arrow-right')}</button></form>
    ${joinRole==='admin'?'':`<p>${signup?'Already registered?':'New here?'} <a class="link" href="/auth/${joinRole}${signup?'':'?mode=signup'}">${signup?'Sign in':'Sign up as '+joinRole}</a></p>`}`
}

const tabs={
 driver:[['find','Find parking','search'],['bookings','My trips','ticket'],['saved','Saved','heart']],
 owner:[['overview','Overview','layout-dashboard'],['places','My spaces','parking-square'],['bookings','Bookings','calendar-days']],
 admin:adminTabs
}
function navigation(){
  if(!tabs[role].some(t=>t[0]===tab))tab=tabs[role][0][0]
  if(role==='admin')return
  head.innerHTML=`<div class="wrap nav">${brand}<nav>${tabs[role].map(([k,t,ic])=>`<a class="${k===tab?'active':''}" href="#${k}">${icon(ic,17)}${t}</a>`).join('')}</nav>
  <div class="row"><div class="identity"><b>${esc(user.name)}</b><small>${role}</small></div><button class="round" data-do="logout" title="Sign out" aria-label="Sign out">${icon('log-out')}</button></div></div>`
}
const status=t=>`<span class="badge ${t}">${t}</span>`
const empty=t=>`<div class="empty">${icon('parking-square',28)}<p>${t}</p></div>`
const find=id=>data.places.find(p=>p.id===Number(id))
const ticket=id=>data.bookings.find(b=>b.id===Number(id))
const coords=p=>[p.lat,p.lng]
function dist(p){return L.latLng(origin).distanceTo(coords(p))/1000}
function distance(p){return dist(p)<1?Math.round(dist(p)*1000)+' m':dist(p).toFixed(1)+' km'}
function placeTitle(p){
  return `<div><h3>${esc(p.name)}</h3><p class="muted">${esc(p.address)}</p></div>`
}
function available(p){return p.open&&p.listed&&p.moderation==='approved'&&p.free>0}
function results(){
  const q=query.where.trim().toLowerCase().replace('bangalore','bengaluru')
  const localAreas=['bengaluru','yelahanka','yelahanka, bengaluru']
  return data.places.filter(p=>(tab!=='saved'||p.saved)&&(localAreas.includes(q)&&local(coords(p))||[p.name,p.address,p.amenities].join(' ').toLowerCase().includes(q)))
    .sort((a,b)=>Number(available(b))-Number(available(a))||dist(a)-dist(b))
}
function driver(){
  const list=results()
  if(!list.some(p=>p.id===selected))selected=list[0]?.id
  const p=find(selected)
  app.innerHTML=`<div class="wrap browse"><div class="between"><h1>${tab==='saved'?'Saved spaces':'Find parking'}</h1>
    ${button('locate',located?'Using my location':'Near me','locate-fixed','soft')}</div>
    ${searchBar()}
    <div class="browsegrid"><div><div class="between sub"><b>${list.length} spaces</b>
    <span>From ${located?'your location':'BMSIT'} ${query.where?button('clear','Clear','','link'):''}</span></div>
    <div class="results">${list.map(p=>`<article class="space ${selected===p.id?'picked':''}" data-do="focus" data-id="${p.id}">
    <div class="between">${placeTitle(p)}<button aria-label="Save parking space" class="round ${p.saved?'heart':''}" data-do="favorite" data-id="${p.id}">${icon('heart')}</button></div>
    <div class="tags">${icon('navigation',15)} ${distance(p)} ${p.rating?' · ★ '+p.rating:''} · ${esc(p.amenities||'Standard')}</div>
    <div class="between"><div><b>${money(p.hourly_rate)}</b> / hr <small class="${available(p)?'green':'muted'}">${p.open?p.free+' bays free':'Closed'}</small></div>
    ${button('detail','View space','arrow-up-right','soft',p.id)}</div></article>`).join('')||empty('No matches. Try another destination or save a space.')}</div></div>
    <div class="mapframe"><div id="map"></div><div id="mapcard"></div></div></div>
    <p class="tiny muted">Demo spaces in Yelahanka · Times in IST · Distances are straight-line estimates</p></div>`
  map=mapView($('#map'),{origin,places:list,selected,select:id=>focus(id,true)})
  if(p)focus(p.id,true)
}
function focus(id,scroll=false){
  const p=find(id);selected=p.id
  $$('.space').forEach(el=>el.classList.toggle('picked',+el.dataset.id===selected))
  if(scroll&&$('.picked'))$('.results').scrollTop=$('.picked').offsetTop
  map.focus(selected)
  $('#mapcard').innerHTML=`<div class="between">${placeTitle(p)}<b>${money(p.hourly_rate*query.hours)}<small class="total-time">for ${query.hours} hr</small></b></div>
    <div class="row">${button('route','Directions','navigation','soft',p.id)}${button('detail',available(p)?'Reserve':'Details','arrow-right','primary',p.id)}</div>`
}
function locationRequest(){
  if(!navigator.geolocation)return toast('Location unavailable. Search by area instead.')
  toast('Allow location access to find nearby spaces.')
  navigator.geolocation.getCurrentPosition(({coords:c})=>{
    origin=[c.latitude,c.longitude];located=true
    if(modalMap&&$('#pin')){
      modalMap.map.setView(origin,16);modalMap.drop(origin);setPin({lat:origin[0],lng:origin[1]})
    }else{
      query.where='';selected=0;refresh().catch(handle)
    }
    toast('Location updated.')
  },()=>toast('Location unavailable. Choose a space on the map.'),{timeout:12000,enableHighAccuracy:true})
}
function route(p){
  const href='https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination='+p.lat+','+p.lng
  openDialog(`<h2>Directions</h2>${placeTitle(p)}<div id="routeMap"></div>
  <p id="estimate">${local(origin)&&local(coords(p))?'Calculating local preview…':'Use Google Maps for this route.'}</p>
  <p class="muted tiny">${located?'Preview from your location':'Preview from BMSIT'} · Approximate roads only. This is a fictional destination.</p>
  <a class="btn primary fullbtn" href="${href}" target="_blank" rel="noopener noreferrer">Navigate with Google Maps ${icon('external-link')}</a>`,true)
  modalMap=mapView($('#routeMap'),{origin,target:coords(p),onRoute:r=>{
    if($('#estimate'))$('#estimate').textContent=r?'Approx. '+r.km.toFixed(2)+' km by road':'Local route unavailable. Open Google Maps for directions.'
  }})
}
function detail(p){
  const bays=p.slots.filter(s=>s.enabled&&!s.busy)
  const range=p.opens===0&&p.closes===24?'Open 24 hours':clock(p.opens)+' – '+clock(p.closes)
  const fields=`<div class="muted">${esc(p.address)} · ${range}</div>
    <div class="ride"><div id="model" class="world"></div><small>${esc(p.host)} · Host</small></div>
    <div>${line('Arrival',query.at?dt(query.at)+' IST':'Now')+line('Parking',query.hours+' hr × '+money(p.hourly_rate))+line('Total',money(query.hours*p.hourly_rate))}</div>`
  if(!available(p)){openDialog(`<h2>${esc(p.name)}</h2>${fields}<p>No free bays for this time. Adjust your arrival or duration.</p>`)}
  else openDialog(form(esc(p.name),fields+`<div class="pair">
    <label>Parking bay<select name="slot">${bays.map(s=>`<option value="${s.id}">${s.label}</option>`).join('')}</select></label>
    <label>Vehicle number<input required name="plate" maxlength="16" list="vehicles" placeholder="KA20AB1234" value="${esc(data.vehicles[0]?.plate)}"></label>
    <datalist id="vehicles">${data.vehicles.map(v=>`<option>${esc(v.plate)}</option>`).join('')}</datalist></div>
    <label>Simulated payment<select name="method"><option>UPI</option><option>Card</option><option>Wallet</option></select></label>
    <small>No real charge. Cancel before check-in and expiry for a full simulated refund.</small>`,'Reserve for '+money(query.hours*p.hourly_rate),'book',p.id))
  mount($('#model'),'show',0x2555f7,true)
}

function bookingRow(b){
  const open=b.status==='reserved', parked=b.status==='parked'
  const report=data.reports.find(r=>r.booking_id===b.id)
  const canReview=b.status==='completed'&&b.arrived_at&&!(role==='driver'?b.stars:b.owner_stars)
  return `<article class="trip"><div class="between">${placeTitle(b)}${status(b.status)}</div>
    <p>${dt(b.starts)} → ${dt(b.ends)} IST</p>
    <p class="muted">#${b.id} · Bay ${b.label} · ${esc(b.plate)} · ${money(b.amount)} ${b.state}</p>
    <p class="muted">${role==='driver'?'Owner · '+esc(b.owner_name):'Driver · '+esc(b.driver_name)}</p>
    ${b.cancel_reason?`<p class="note">${esc(b.cancel_reason)}</p>`:''}
    ${b.stars?`<p class="feedback"><b>★ ${b.stars}/5 · Parking</b> ${esc(b.comment)}</p>`:''}
    ${b.owner_stars?`<p class="feedback"><b>★ ${b.owner_stars}/5 · Driver</b> ${esc(b.owner_comment)}</p>`:''}
    ${report?`<p class="note">Your complaint · ${esc(report.message)}<br>${report.response?'Admin reply · '+esc(report.response):'Awaiting admin review'}</p>`:''}
    <div class="row actions">
    ${open&&b.starts<=data.now?button('arrive','Check in','log-in','primary',b.id):''}
    ${parked?button('leave','Check out','log-out','primary',b.id):''}
    ${(open||parked)?button('directions','Directions','navigation','soft',b.id):''}
    ${button('ticket','Receipt','receipt','quiet',b.id)}
    ${open?button('cancel','Cancel','','quiet cancel',b.id):''}
    ${canReview?button('review',role==='driver'?'Rate parking':'Rate driver','star','soft',b.id):''}
    ${!report?button('report',role==='driver'?'Report owner':'Report driver','flag','quiet',b.id):''}</div></article>`
}
function livePanel(){
  const b=data.bookings.find(x=>x.status==='parked')||data.bookings.find(x=>x.status==='reserved')
  const n=data.bookings.filter(x=>x.status==='parked').length
  return `<aside class="live"><div class="world" id="world"></div><div class="live-caption"><span class="kicker"><i></i> ${n?'PARKED NOW':b?'NEXT ARRIVAL':'PARKING VIEW'}</span>
    <h3>${b?esc(b.name)+' · '+b.label:'Ready for arrivals'}</h3>
    <p>${b?esc(b.plate)+' · '+dt(b.starts):'Cars appear here at check-in.'}</p></div></aside>`
}
let lastParked
function liveView(){
  const current=data.bookings.find(b=>b.status==='parked')?.id
  const mode=current?(current===lastParked?'parked':'arrive'):(lastParked?'leave':'empty')
  mount($('#world'),mode)
  lastParked=current
}
function bookings(){
  const title=role==='driver'?'My trips':'Bookings'
  if(!data.bookings.length){
    app.innerHTML=`<div class="wrap dashboard"><h1>${title}</h1>
      <section class="empty empty-trips">${icon('ticket',32)}<h3>No reservations yet</h3>
        ${role==='driver'?'<a class="btn primary" href="#find">Find parking</a>':'<a class="link" href="#places">View spaces</a>'}</section></div>`
    return
  }
  const list=data.bookings.filter(b=>filter==='all'||(filter==='active'?['reserved','parked'].includes(b.status):filter===b.status))
  app.innerHTML=`<div class="wrap dashboard"><div class="between"><h1>${title}</h1>
    ${button('reload','Refresh','refresh-cw','soft')}</div>
    <div class="tripgrid"><div><div class="row filters">${['all','active','completed','cancelled'].map(t=>button('filter',t,'',filter===t?'dark':'quiet',t)).join('')}</div>
    ${list.map(bookingRow).join('')||empty('No reservations here yet.')}</div>
    ${livePanel()}</div></div>`
  liveView()
}
function receipt(b,mode){
  const title={arrive:'Checked in',leave:'Checked out',book:'Bay reserved',cancel:'Booking cancelled'}[mode]||'Parking receipt'
  const motion=mode==='leave'?'leave':mode==='arrive'||b.status==='parked'?'arrive':'show'
  openDialog(`<div class="receipt"><span class="kicker">PARKSHARE / #${b.id}</span><h2>${title}</h2>
    <div id="motion" class="world"></div>${placeTitle(b)}
    ${line('Bay · Vehicle',b.label+' · '+esc(b.plate))+line('From',dt(b.starts)+' IST')+line('Until',dt(b.ends)+' IST')+line('Status',status(b.status))+line('Simulated '+b.method,money(b.amount)+' '+b.state)}
    <div class="row actions">${['parked','reserved'].includes(b.status)?button('directions','Directions','navigation','primary',b.id):''}
    ${b.status==='reserved'&&b.starts<=data.now?button('arrive','Check in','log-in','soft',b.id):''}
    ${b.arrived_at?button('replay','Replay entry','car','quiet','arrive'):''}
    ${b.left_at?button('replay','Replay exit','log-out','quiet','leave'):''}
    ${button('print','Print','printer','quiet')}</div></div>`)
  mount($('#motion'),motion,blueCar,true)
}
const blueCar=0x254cfa
function overview(){
  const {bookings:b,places:p,sales}=data
  if(!b.length)return spaces(true)
  const total=sales.reduce((v,s)=>v+Number(s.revenue),0)
  const parked=b.filter(t=>t.status==='parked').length
  const metrics=[['banknote','Revenue · 14 days',money(total)],['parking-square','Listed spaces',p.filter(v=>v.listed&&v.moderation==='approved').length],
   ['car','Parked now',parked],['ticket','Reservations',b.filter(t=>t.status==='reserved').length]]
  const pending=p.filter(v=>v.moderation==='pending')
  app.innerHTML=`<div class="wrap dashboard"><div class="between"><div><small class="kicker">${role.toUpperCase()} WORKSPACE</small><h1>Overview</h1></div>
    ${button('add','List a space','plus','primary')}</div>
    ${pending.length?`<a class="note between" href="#places">${pending.length} listing${pending.length===1?'':'s'} awaiting approval ${icon('arrow-right')}</a>`:''}
    <div class="metrics">${metrics.map(([ic,t,v])=>`<article class="panel"><span>${icon(ic)}${t}</span><strong>${v}</strong></article>`).join('')}</div>
    <div class="charts"><div class="panel"><h3>Net revenue</h3><p class="muted">Simulated payments · Last 14 days</p><div class="plot"><canvas id="revenue"></canvas></div></div>${livePanel()}</div>
    <div class="charts"><div class="panel"><div class="between"><h3>Latest reservations</h3><a class="link" href="#bookings">View all</a></div>
    ${[...b].sort((a,b)=>b.id-a.id).slice(0,5).map(t=>`<button data-do="ticket" data-id="${t.id}" class="summary"><b>${esc(t.name)} · ${t.label}</b><span>${money(t.amount)}</span>${status(t.status)}</button>`).join('')||empty('Bookings will appear here.')}</div>
    <div class="panel"><h3>Booking status</h3><div class="plot"><canvas id="breakdown"></canvas></div></div></div>
    <p class="tiny muted">Simulated payments · Recent revenue excludes refunded bookings · Parking view shows the first checked-in vehicle</p></div>`
  liveView()
  const days=Array.from({length:14},(_,i)=>new Date(Date.parse(data.now.slice(0,10))-(13-i)*86400000).toISOString().slice(0,10))
  Chart.defaults.font.family='Jakarta, sans-serif'
  const shared={responsive:true,maintainAspectRatio:false,animation:{duration:600}}
  charts.push(new Chart($('#revenue'),{type:'bar',data:{labels:days.map(d=>d.slice(8)),datasets:[{label:'Net INR',data:days.map(day=>sales.find(s=>s.day===day)?.revenue||0),backgroundColor:'#4055fd',borderRadius:6}]},
    options:{...shared,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{callback:n=>money(n)}},x:{grid:{display:false}}}}}))
  const labels=['completed','parked','reserved','cancelled']
  if(b.length) charts.push(new Chart($('#breakdown'),{type:'doughnut',data:{labels,datasets:[{data:labels.map(s=>b.filter(t=>t.status===s).length),backgroundColor:['#404eff','#18b883','#ffb63b','#fa735d']}]},
    options:{...shared,cutout:'72%',plugins:{legend:{position:'bottom',labels:{boxWidth:12}}}}}))
  else $('#breakdown').parentElement.innerHTML=empty('No bookings yet.')
}
function spaces(summary=false){
  app.innerHTML=`<div class="wrap dashboard"><div class="between"><div>${summary?'<small class="kicker">YELAHANKA · BENGALURU</small>':''}<h1>${summary?'Your parking spaces':'My spaces'}</h1></div>${button('add','List a space','plus','primary')}</div>
  <div class="cards">${[...data.places].sort((a,b)=>(b.moderation==='pending')-(a.moderation==='pending')).map(p=>`<article class="panel listing">
   <div class="between">${status(p.moderation)} <strong>${money(p.hourly_rate)}/hr</strong></div>
   ${placeTitle(p)}<p>${esc(p.host)} · ${p.listed?(p.moderation==='approved'?'Listed':p.moderation==='paused'?'Paused':'Awaiting approval'):'Hidden'}</p>
   ${summary?`<div class="availability"><span>${icon('parking-square',17)} ${p.slots.filter(s=>s.enabled).length} enabled bays</span><span>${p.opens===0&&p.closes===24?'Open 24 hours':clock(p.opens)+' – '+clock(p.closes)}</span></div>`:`<div class="baygrid">${p.slots.map(s=>`<span class="${s.parked?'parked':!s.enabled?'disabled':s.busy?'busy':''}">${s.parked?icon('car',16):s.label}</span>`).join('')}</div>`}
   <div class="row actions">${button('edit','Manage bays','settings-2','soft',p.id)}
    ${button('route','Map','map-pin','quiet',p.id)}</div></article>`).join('')||empty('Add your first parking space.')}</div>
    ${!summary&&data.bookings.length?'<p class="muted tiny">Green = parked · Yellow = reserved in the next two hours · Grey = disabled</p>':''}</div>`
}
function setPin({lat,lng}){
  $('#pin').textContent=lat.toFixed(6)+', '+lng.toFixed(6)
  $('[name=lat]').value=lat;$('[name=lng]').value=lng
}
function add(){
  openDialog(form('List your space',`<div class="pair"><label>Listing name<input name="name" required minlength="3" maxlength="80" placeholder="Garden Garage"></label><label>Street / area<input name="address" required minlength="4" maxlength="180" placeholder="Main Road, Yelahanka"></label></div>
    <div><div class="between"><b id="pin">Click the map to drop a pin</b>${button('locate','Locate me','locate-fixed','link')}</div><div id="newMap"></div>
    <input type="hidden" name="lat"><input type="hidden" name="lng"></div>
    <div class="pair"><label>Bays<input type="number" name="count" required min="1" max="50" value="2"></label><label>Hourly rate (₹)<input name="rate" type="number" required min="1" max="10000" value="35"></label>
    <label>Opens (0–23 IST)<input type="number" required min="0" max="23" name="opens" value="0"></label><label>Closes (1–24 IST)<input type="number" required min="1" max="24" name="closes" value="24"></label></div>
    <div class="checks">${data.amenities.map(a=>`<label><input type="checkbox" name="tags" value="${a.id}">${a.name}</label>`).join('')}</div>`,'Submit for approval','add'),true)
  modalMap=mapView($('#newMap'),{origin,pick:setPin})
}
function edit(p){
  openDialog(form(esc(p.name),`<label>Hourly rate (₹)<input type="number" min="1" max="10000" name="rate" value="${p.hourly_rate}" required></label>
    <div class="checks"><label><input type="checkbox" name="listed" ${p.listed?'checked':''}>Visible after approval</label></div>
    <small>Changes apply to new reservations only. Existing tickets remain valid.</small>
    <b>Enabled bays</b><div class="checks">${p.slots.map(s=>`<label><input type="checkbox" name="slot" value="${s.id}" ${s.enabled?'checked':''}>${s.label}</label>`).join('')}</div>`,'Save changes','edit',p.id))
}
const admin=role==='admin'?createAdmin({world,app,head,user,brand,esc,icon,button,money,dt,clock,openDialog,form,modal,api,refresh,toast}):null
async function refresh(){
  const n=++serial
  navigation()
  const opts=new URLSearchParams(role==='driver'&&['find','saved'].includes(tab)?query:{})
  let next
  try{next=await api('state?'+opts)}
  catch(e){
    if(query.at&&role==='driver'&&e.message.includes('future')){
      query.at='';toast('Arrival time passed. Showing current availability.');return refresh()
    }
    if(!app.innerHTML)app.innerHTML=`<div class="wrap panel">${esc(e.message)} ${button('reload','Retry','refresh-cw','soft')}</div>`
    throw e
  }
  if(n!==serial)return
  if(!next.bookings||next.role!==role){
    app.replaceChildren();head.replaceChildren();modal.close()
    return location.replace('/auth/'+role)
  }
  if(admin&&data&&admin.unchanged(next,tab))return
  data=next
  map?.destroy();map=null;fx?.();fx=null;charts.forEach(c=>c.destroy());charts=[]
  if(admin){fx=admin.render(data,tab,charts);return}
  ;({overview,bookings,places:spaces,find:driver,saved:driver})[tab]()
}
function search(){
  sessionStorage.setItem('yelahankaTrip',JSON.stringify(query))
  if(section==='/')location.assign(user?'/dashboard':'/auth')
  else{selected=0;return refresh()}
}
async function action(type,id,btn){
  if(type==='logout'){await api('logout',{});sessionStorage.removeItem('yelahankaTrip');return location.assign('/')}
  if(type==='close')return modal.close()
  if(type==='all'){sessionStorage.removeItem('yelahankaTrip');return}
  if(type==='popular'){query={where:find(id).name,at:'',hours:'2'};return search()}

  if(type==='password'){let input=$('[name=password]');input.type=input.type==='text'?'password':'text';return}
  if(type==='reload')return refresh()
  if(type.startsWith('admin-'))return admin.action(type.slice(6),id)
  if(type==='clear'){query.where='';return search()}
  if(type==='locate')return locationRequest()
  if(type==='focus')return focus(id)
  if(type==='detail')return detail(find(id))
  if(type==='route')return route(find(id))
  if(type==='directions')return route(ticket(id))
  if(type==='filter'){filter=id;return refresh()}
  if(type==='ticket')return receipt(ticket(id))
  if(type==='print')return window.print()
  if(type==='replay'){
    modalFx?.()
    return mount($('#motion'),id,blueCar,true)
  }
  if(type==='favorite'){
    await api('places/'+id,{favorite:!find(id).saved});selected=Number(id);return refresh()
  }
  if(type==='add')return add()
  if(type==='edit')return edit(find(id))
  if(['approve','block'].includes(type)){
    await api('places/'+id,{moderation:type==='approve'?'approved':'paused'})
    await refresh();return toast('Listing status updated.')
  }
  if(type==='report'||type==='review'){
    const review=type==='review', driver=role==='driver', b=ticket(id)
    const title=review?(driver?'Rate parking':'Rate driver'):(driver?'Report owner':'Report driver')
    const fields=review?`<label>Rating<select name="stars">${[5,4,3,2,1].map(n=>`<option value="${n}">${'★'.repeat(n)} · ${n} of 5</option>`).join('')}</select></label>`:''
    return openDialog(form(title,`<p>${esc(b.name)} · #${b.id} · ${esc(b.plate)}<br>${driver?'Owner · '+esc(b.owner_name):'Driver · '+esc(b.driver_name)}</p>${fields}
      <label>${review?'Comment':'What happened?'}<textarea name="${review?'comment':'message'}" maxlength="${review?350:500}" required></textarea></label>
      <small>${review?'Both people on the booking and the admin can read this review. You can submit it once.':'Only you and the admin can see this complaint. Look here for the reply.'}</small>`,
      review?'Submit review':'Send complaint',type,id))
  }
  if(type==='cancel'||type==='leave'){
    const b=ticket(id)
    return openDialog(form(type==='cancel'?'Cancel booking?':'Leave this bay?',`<p>${esc(b.name)} · ${b.label}</p><p>${type==='cancel'?'We’ll return '+money(b.amount)+' to your simulated payment method.':'This ends your visit and makes the space available. The original fee still applies.'}</p>`,type==='cancel'?'Cancel and refund':'Check out',type,id))
  }
  if(type==='arrive'){
    await api('bookings/'+id+'/arrive',{});await refresh();receipt(ticket(id),'arrive')
  }
}
async function submit(f){
  const fd=new FormData(f),obj=Object.fromEntries(fd),type=f.dataset.form,id=f.dataset.id
  if(type.startsWith('admin-'))return admin.submit(type.slice(6),id,obj)
  if(type==='auth'){
    await api(signup?'signup':'login',obj)
    return location.assign('/dashboard')
  }
  if(type==='search'){
    query={where:obj.where,at:obj.when?obj.at:'',hours:obj.hours}
    return search()
  }
  if(type==='book'){
    const p=find(id)
    const b=await api('book',{...obj,rate:p.hourly_rate,place:id,at:query.at,hours:query.hours})
    modal.close()
    filter='all';tab='bookings';history.replaceState(null,'','#bookings');await refresh()
    return receipt(ticket(b.id),'book')
  }
  if(type==='add'){
    if(!obj.lat)return toast('Click the map to mark your parking space.')
    await api('places',{...obj,tags:fd.getAll('tags')})
    tab='places';history.replaceState(null,'','#places')
  }else if(type==='edit'){
    await api('places/'+id,{rate:obj.rate,listed:!!obj.listed,enabled:fd.getAll('slot')})
  }else{
    await api('bookings/'+id+'/'+type,obj)
  }
  modal.close();await refresh()
  if(['leave','cancel'].includes(type))receipt(ticket(id),type)
  else toast(type==='add'?'Sent for approval.':'Saved.')
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]')
  if(!b||b.disabled)return
  if(b.tagName==='BUTTON')b.disabled=true
  try{await action(b.dataset.do,b.dataset.id,b)}catch(err){handle(err)}
  finally{b.disabled=false}
})
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const f=e.target,b=$('button:not([type=button])',f)
  if(b.disabled)return
  b.disabled=true
  try{await submit(f)}catch(err){handle(err)}
  finally{b.disabled=false}
})
document.addEventListener('change',e=>{
  if(e.target.name==='when'){
    const f=e.target.form,on=!!e.target.value
    $('.later',f).hidden=!on
    f.elements.at.required=on
    if(on&&!f.elements.at.value)f.elements.at.value=new Date(Date.now()+360*60000).toISOString().slice(0,16)
  }
})
if(section==='/')landing()
else if(section==='/auth'||section.startsWith('/auth/'))auth()
else{
  document.body.className=admin?'portal administration':'portal'
  window.addEventListener('hashchange',()=>{modal.close();tab=location.hash.slice(1);filter='all';refresh().catch(handle)})
  refresh().catch(handle)
  setInterval(()=>{if(!document.hidden&&!modal.open&&!document.activeElement.closest?.('.admin-tools')&&(admin||['overview','bookings','places'].includes(tab)))refresh().catch(handle)},30000)
}
