export const adminTabs=[
  ['overview','Dashboard','layout-dashboard'],['bookings','Bookings','ticket'],
  ['places','Parking spaces','parking-square'],['accounts','Accounts','users'],
  ['reports','Complaints','flag'],['reviews','Reviews','star'],['history','Activity log','clock-3']
]

export function createAdmin({world,app,head,user,brand,esc,icon,button,money,dt,clock,openDialog,form,modal,api,refresh,toast}){
  let data,tab,charts,days=7,filters={},users,bookings,reviews
  const btn=(action,label,id='',cls='quiet',ic='')=>button('admin-'+action,label,ic,cls,id)
  const pill=t=>`<span class="badge ${t}">${t}</span>`
  const date=s=>new Date(s.slice(0,10)+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})
  const name=id=>esc(users.get(id).name)
  const person=id=>btn('profile',name(id),id,'link')
  const booking=id=>btn('booking','#'+id,id,'link')
  const other=role=>role==='driver'?'owner':'driver'
  const party=(b,role)=>b[role+'_id']
  const enabled=u=>['active','flagged'].includes(u.account_state)
  const live=p=>p.listed&&p.moderation==='approved'&&enabled(users.get(p.owner_id))
  const mean=list=>list.length?'★ '+(list.reduce((n,r)=>n+r.stars,0)/list.length).toFixed(1):'Unrated'
  const empty=(msg,ic='search')=>`<div class="empty">${icon(ic,25)}<p>${msg}</p></div>`
  const record=(title,body)=>`<div class="record"><small>${title}</small>${body}</div>`
  const captions={
    bookings:'Inspect visits, issue refunds and manage reservations.',
    places:'Review listings and check capacity across Yelahanka.',
    accounts:'Inspect profiles and manage access for drivers and owners.',
    reports:'Read private reports and send a resolution to the person who filed them.',
    reviews:'Read both sides of completed parking visits.',
    history:'Account decisions, cancellations and complaint resolutions.'
  }
  function render(state,key,instances){
    const showData=key===tab&&app.querySelector('.trends details')?.open
    if(tab!==key)filters={}
    data=state;tab=key;charts=instances
    users=new Map(data.accounts.map(u=>[u.id,u]))
    bookings=new Map(data.bookings.map(b=>[b.id,b]))
    reviews=[]
    for(const b of data.bookings){
      if(b.stars)reviews.push({b,role:'driver',stars:b.stars,comment:b.comment,at:b.reviewed_at})
      if(b.owner_stars)reviews.push({b,role:'owner',stars:b.owner_stars,comment:b.owner_comment,at:b.owner_reviewed_at})
    }
    reviews.sort((a,b)=>b.at.localeCompare(a.at))
    const counts={reports:data.reports.filter(r=>!r.response).length,places:data.places.filter(p=>p.moderation==='pending').length,
      accounts:data.accounts.filter(u=>u.account_state==='flagged').length}
    const title=adminTabs.find(t=>t[0]===tab)[1]
    document.title=title+' · ParkShare Admin'
    head.innerHTML=`<div class="admin-nav"><div class="admin-brand">${brand}<span>Admin</span></div>
      <nav aria-label="Administrator">${adminTabs.map(([k,label])=>`
        <a href="#${k}" ${k===tab?'aria-current="page"':''}>${label}${counts[k]?`<b>${counts[k]}</b>`:''}</a>`).join('')}</nav>
      <div class="signed"><button class="refresh" data-do="reload" title="Refresh" aria-label="Refresh">${icon('refresh-cw',16)}</button>
      <button class="avatar" data-do="admin-profile" data-id="${user.id}" aria-label="Admin profile" title="${esc(user.name)}">${esc(user.name.split(' ').map(n=>n[0]).slice(0,2).join(''))}</button>
      <button data-do="logout" aria-label="Sign out" title="Sign out">${icon('log-out',17)}</button></div></div>`
    const nav=head.querySelector('nav'),activeLink=nav.querySelector('[aria-current]')
    const edges=()=>{
      nav.classList.toggle('more-left',nav.scrollLeft>2)
      nav.classList.toggle('more-right',nav.scrollLeft+nav.clientWidth<nav.scrollWidth-2)
    }
    nav.scrollLeft=activeLink.offsetLeft-(nav.clientWidth-activeLink.offsetWidth)/2
    nav.onscroll=edges
    edges()
    const overview=tab==='overview'
    app.innerHTML=`${overview?'<div class="panorama"><section id="deck"></section></div>':''}
      <div class="admin-page">
        ${overview?'':`<div class="page-title"><h1>${title}</h1><p>${captions[tab]}</p></div>`}
        <div id="admin-content"></div>
        <footer>ParkShare Admin <span>Updated <time>${data.now.slice(11,16)}</time> IST</span></footer>
      </div>`
    if(overview)dashboard(counts)
    else directory()
    if(showData)app.querySelector('.trends details').open=true
    return stopDeck
  }

  let selectedLot,offset=0,selectedMetric='revenue',deckCleanup,paused,previousBays=new Map(),lots
  const states=['free','reserved','parked','offline']
  function stopDeck(){
    const host=app.querySelector('#deck-model')
    if(host)paused=host.dataset.paused
    deckCleanup?.()
    deckCleanup=null
  }
  function inventory(){
    const hour=Number(data.now.slice(11,13))
    const current=new Map(data.bookings.filter(b=>b.starts<=data.now&&data.now<b.ends&&['parked','reserved'].includes(b.status)).map(b=>[b.slot_id,b]))
    return data.places.map(p=>{
      const open=live(p)&&p.opens<=hour&&p.closes>hour
      const bays=p.slots.map(s=>{
        const visit=current.get(s.id)
        return {...s,visit,state:visit?.status||(open&&s.enabled?'free':'offline')}
      })
      return {...p,bays,free:bays.filter(s=>s.state==='free').length}
    })
  }
  function deck(){
    stopDeck()
    const root=app.querySelector('#deck')
    const p=lots.find(p=>p.id===selectedLot)||lots[0]
    if(!p){root.innerHTML='<h1>No parking locations yet</h1>';return}
    selectedLot=p.id
    const index=lots.indexOf(p)
    const bays=p.bays.slice(offset,offset+6)
    const page=p.bays.length>6
    root.innerHTML=`<div class="deck-info">
      <div class="deck-label"><i></i> Live parking <span>/</span> ${String(index+1).padStart(2,'0')} of ${String(lots.length).padStart(2,'0')}</div>
      <h1>${esc(p.name)}</h1>
      <p>${icon('map-pin',16)} ${esc(p.address)}</p>
      <div class="deck-availability"><strong>${p.free} <span>/ ${p.bays.length}</span></strong> bays free
        <span class="v-rule"></span>${money(p.hourly_rate)} / hour</div>
      <div class="deck-actions">
        <button data-do="admin-cycle" data-id="-1" aria-label="Previous location">${icon('arrow-left')}</button>
        <button data-do="admin-cycle" data-id="1" aria-label="Next location">${icon('arrow-right')}</button>
        <button data-do="admin-lot" data-id="${p.id}">View bays ${icon('arrow-up-right',16)}</button>
      </div>
      </div><div class="deck-stage">
      <div id="deck-model" data-paused="${paused??matchMedia('(prefers-reduced-motion: reduce)').matches}" role="img" aria-label="${esc(bays.map(s=>s.label+' '+s.state).join(', '))}">
        <div class="schematic">${bays.map(s=>`<div class="${s.state}">${icon(s.state==='parked'?'car':'parking-square',24)}${esc(s.label)}<small>${s.state}</small></div>`).join('')}</div>
      </div>
      ${page?btn('more','Bays '+(offset+1)+'–'+(offset+bays.length)+' →','','next-bays'):''}
      <button class="deck-pause" data-pause aria-label="Pause animation">${icon('pause',16)}</button>
      </div>`
    const host=root.querySelector('#deck-model')
    const noMotion=host.dataset.paused==='true'
    const animated=bays.map(s=>{
      const before=previousBays.get(s.id)
      if(!noMotion&&before==='parked'&&s.state==='free')return {...s,state:'parked',leaving:true}
      return {...s,entering:before&&before!=='parked'&&s.state==='parked'}
    })
    previousBays=new Map(bays.map(s=>[s.id,s.state]))
    world.then(({scene})=>{
      if(host.isConnected)deckCleanup=scene(host,'deck',undefined,animated)
    })
    app.querySelectorAll('[data-do="admin-select"]').forEach(button=>{
      button.setAttribute('aria-pressed',String(+button.dataset.id===p.id))
    })
  }
  function lotDetails(p){
    openDialog(`<small>${p.free} OF ${p.bays.length} BAYS FREE</small><h2>${esc(p.name)}</h2>
      <p>${esc(p.address)} · ${person(p.owner_id)} · ${pill(p.moderation)}</p>
      ${p.bays.map(s=>`<div class="between bay-detail"><div><b>${esc(s.label)}</b> ${pill(s.state)}</div>
        ${s.visit?`<span>${esc(s.visit.plate)} · ${booking(s.visit.id)}</span>`:'<small>'+(!s.enabled?'Disabled':s.state==='offline'?'Unavailable':'Available now')+'</small>'}</div>`).join('')}
      <div class="actions row">${button('route','Map','map-pin','quiet',p.id)}
      ${p.moderation!=='paused'?btn('pause','Pause listing',p.id):''}</div>`)
  }
  function dashboard(counts){
    lots=inventory()
    const total=lots.reduce((n,p)=>n+p.bays.length,0),free=lots.reduce((n,p)=>n+p.free,0)
    const liveCount=lots.filter(live).length
    const queue=[['reports','Open complaints','flag'],['places','Pending listings','parking-square'],['accounts','Flagged accounts','users']]
    const recent=[...data.bookings].sort((a,b)=>b.id-a.id).slice(0,5)
    app.querySelector('#admin-content').innerHTML=`
      <div class="analytics">
        <section class="trends">
          <div class="between"><h2>Performance</h2>
            <div class="period" aria-label="Chart period">${[7,14,30].map(n=>`<button data-do="admin-days" data-id="${n}" aria-pressed="${n===days}">${n} days</button>`).join('')}</div></div>
          <div class="metrics-bar"></div>
          <div class="trend-plot"><canvas id="activity" role="img"></canvas></div>
          <details><summary>View daily figures</summary><p>Simulated net revenue excludes refunds. Bookings include cancellations. Each bay is counted once per day on paid bookings. Dates use IST.</p>
          <table><thead><tr><th>Date</th><th>Net</th><th>Refunded</th><th>Bookings</th><th>Bays</th></tr></thead><tbody></tbody></table></details>
        </section>
        <section class="occupancy"><div class="between"><h2>Parking spaces</h2><a class="link" href="#places">Manage ${icon('arrow-up-right',14)}</a></div>
          <p>${free} of ${total} bays free across ${liveCount} live location${liveCount===1?'':'s'}</p>
          <div class="locations">${lots.map(p=>`<button data-do="admin-select" data-id="${p.id}" title="Show ${esc(p.name)} above">
            <span>${esc(p.name)}</span><b>${p.free} / ${p.bays.length}</b>
            <div class="meter">${p.bays.map(s=>`<i class="${s.state}" title="${esc(s.label)} · ${s.state}"></i>`).join('')}</div></button>`).join('')}</div>
          <div class="state-legend">${states.map(s=>`<span><i class="${s}"></i>${s}</span>`).join('')}</div>
        </section>
        <section class="recent"><div class="between"><h2>Latest bookings</h2><a class="link" href="#bookings">View all ${icon('arrow-up-right',14)}</a></div>
          ${recent.map(b=>`<button class="summary" data-do="admin-booking" data-id="${b.id}"><span>#${b.id} · ${esc(b.name)}<small>${name(b.driver_id)} · ${dt(b.booked_at)}</small></span>${money(b.amount)}${pill(b.status)}</button>`).join('')||empty('New reservations will appear here.','ticket')}
        </section>
        <section class="queue"><h2>Needs attention</h2>${queue.map(([k,t,ic])=>`<a href="#${k}">${icon(ic,17)} ${t}<b>${counts[k]}</b>${icon('arrow-right',15)}</a>`).join('')}</section>
      </div>`
    deck()
    performanceGraph()
  }
  function performanceGraph(){
    const dates=Array.from({length:days},(_,i)=>new Date(Date.parse(data.now.slice(0,10))-(days-1-i)*86400000).toISOString().slice(0,10))
    const sales=dates.map(day=>data.sales.find(s=>s.day===day)||{revenue:0,orders:0,bays:0,refunds:0})
    const sum=k=>sales.reduce((n,d)=>n+Number(d[k]),0)
    const unique=new Set(data.bookings.filter(b=>b.state==='paid'&&b.booked_at.slice(0,10)>=dates[0]).map(b=>b.slot_id)).size
    const metrics={revenue:['Net revenue',money(sum('revenue')),'#3c54e8'],orders:['Bookings',sum('orders'),'#0b957d'],bays:['Bays booked',unique,'#bb6921']}
    const [label,,color]=metrics[selectedMetric]
    app.querySelector('.metrics-bar').innerHTML=Object.entries(metrics).map(([k,[title,n,tint]])=>`
      <button data-do="admin-metric" data-id="${k}" style="--tint:${tint}" aria-pressed="${k===selectedMetric}">
        <span>${title}</span><strong>${n}</strong></button>`).join('')
    app.querySelectorAll('.period button').forEach(button=>button.setAttribute('aria-pressed',String(+button.dataset.id===days)))
    app.querySelector('.trends tbody').innerHTML=sales.map((s,i)=>`<tr><td>${date(dates[i]).split(' ').slice(0,2).join(' ')}</td><td>${money(s.revenue)}</td><td>${money(s.refunds)}</td><td>${s.orders}</td><td>${s.bays}</td></tr>`).join('')
    const canvas=app.querySelector('#activity'),isMoney=selectedMetric==='revenue'
    canvas.setAttribute('aria-label',label+' by day. See daily figures below.')
    if(charts.length)charts.pop().destroy()
    const gradient=canvas.getContext('2d').createLinearGradient(0,0,0,185)
    gradient.addColorStop(0,'#4058ed40');gradient.addColorStop(1,'#4058ed03')
    Chart.defaults.font.family='Jakarta, sans-serif'
    const ticks={precision:0,maxTicksLimit:5,padding:5,color:'#6b7483',font:{size:11}}
    const graph=new Chart(canvas,{type:isMoney?'line':'bar',data:{
      labels:dates.map(day=>date(day).split(' ').slice(0,2).join(' ')),
      datasets:[{label,data:sales.map(s=>Number(s[selectedMetric])),borderColor:color,backgroundColor:isMoney?gradient:color,
        borderRadius:6,maxBarThickness:36,fill:isMoney,pointBackgroundColor:color,pointRadius:days===30?2:3,tension:.23,borderWidth:isMoney?2.5:0}]},
      options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:'index',intersect:false},
        plugins:{legend:{display:false},tooltip:{callbacks:{label:item=>label+'  '+(isMoney?money(item.parsed.y):item.parsed.y)}}},
        scales:{x:{border:{display:false},grid:{display:false},offset:true,ticks:{...ticks,maxTicksLimit:7,maxRotation:0}},
          y:{beginAtZero:true,suggestedMax:isMoney?100:4,grid:{color:'#eaedf1'},border:{display:false},ticks:{...ticks,callback:n=>isMoney?money(n):n}}}}})
    charts.push(graph)
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)canvas.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:480,easing:'ease-out'})
  }
  function ticketRow(b){
    return `<div class="entry"><div><b>${booking(b.id)} · ${esc(b.name)}</b>
      <p>${dt(b.starts)} – ${dt(b.ends)} IST · ${esc(b.label)} · ${esc(b.plate)}</p>
      <p>Driver ${person(b.driver_id)} · Owner ${person(b.owner_id)} · ${money(b.amount)} ${b.state}</p></div>
      <div class="entry-actions">${pill(b.status)}${btn('booking','Details',b.id)}
      ${b.status==='reserved'?btn('cancel','Cancel',b.id,'quiet cancel'):''}</div></div>`
  }
  function feedback(r){
    const {b,role,stars,comment,at}=r
    return `<div class="entry"><div><small>${role==='driver'?'Driver → Parking space':'Owner → Driver'} · ${dt(at)} · ${booking(b.id)}</small>
      <h4>${person(party(b,role))} → ${role==='driver'?esc(b.name):person(b.driver_id)}</h4>
      <p>${role==='driver'?'Owner '+person(b.owner_id):esc(b.name)}</p>
      <p class="quoted">${esc(comment)}</p></div><span class="stars">★ ${stars}/5</span></div>`
  }
  function complaint(r){
    const b=bookings.get(r.booking_id), role=r.author_role
    return `<div class="entry"><div><small>Complaint #${r.id} · ${dt(r.created_at)} · Booking ${booking(b.id)}</small>
      <h4>${person(party(b,role))} (${role}) reported ${person(party(b,other(role)))} (${other(role)})</h4>
      <p>${esc(b.name)} · ${esc(b.plate)}</p><p class="quoted">${esc(r.message)}</p>
      ${r.response?`<p class="resolution">${name(r.resolved_by)} · ${dt(r.resolved_at)}<br>${esc(r.response)}</p>`:''}</div>
      <div class="entry-actions">${pill(r.response?'resolved':'open')}${!r.response?btn('resolve','Resolve',r.id,'primary'):''}</div></div>`
  }
  function accountEvent(e){
    return `<div class="entry"><div><small>${dt(e.created_at)} · Admin ${name(e.admin_id)}</small>
      <h4>${person(e.account_id)} · ${e.previous_state} → ${e.new_state}</h4><p>${esc(e.reason)}</p></div></div>`
  }
  function history(){
    const log=data.events.map(e=>({at:e.created_at,kind:'account',html:accountEvent(e)}))
    for(const b of data.bookings.filter(b=>b.cancelled_by)){
      log.push({at:b.refunded_at,kind:'cancellation',html:`<div class="entry"><div><small>${dt(b.refunded_at)} · ${person(b.cancelled_by)}</small>
        <h4>Booking ${booking(b.id)} cancelled · ${money(b.amount)} refunded</h4><p>${esc(b.cancel_reason)}</p></div></div>`})
    }
    for(const r of data.reports.filter(r=>r.response)){
      log.push({at:r.resolved_at,kind:'resolution',html:`<div class="entry"><div><small>${dt(r.resolved_at)} · Admin ${name(r.resolved_by)}</small>
        <h4>Complaint #${r.id} resolved · Booking ${booking(r.booking_id)}</h4><p>${esc(r.response)}</p></div></div>`})
    }
    return log.sort((a,b)=>b.at.localeCompare(a.at))
  }
  function listing(p){
    const u=users.get(p.owner_id)
    return `<div class="entry"><div><h4>${esc(p.name)} · ${money(p.hourly_rate)}/hr</h4>
      <p>${esc(p.address)} · ${person(p.owner_id)}</p>
      <p>${p.slots.filter(s=>s.enabled).length}/${p.slots.length} enabled bays · ${p.opens===0&&p.closes===24?'24 hours':clock(p.opens)+' – '+clock(p.closes)} · ${p.rating?'★ '+p.rating:'Unrated'}</p>
      ${!enabled(u)?'<p>Owner account disabled</p>':!p.listed?'<p>Hidden by owner</p>':''}
      <div class="baygrid">${p.slots.map(s=>`<span class="${s.parked?'parked':!s.enabled?'disabled':s.busy?'busy':''}">${esc(s.label)}</span>`).join('')}</div></div>
      <div class="entry-actions">${pill(p.moderation)}${button('route','Map','map-pin','quiet',p.id)}
      ${p.moderation!=='approved'&&enabled(u)?button('approve','Approve','check','primary',p.id):''}
      ${p.moderation!=='paused'?btn('pause','Pause',p.id):''}</div></div>`
  }
  function accountRow(u){
    return `<div class="entry"><div class="row"><span class="avatar ${u.role}">${esc(u.name[0])}</span>
      <div><h4>${person(u.id)} · ${u.role}</h4><p>${esc(u.email)}</p><small>#${u.id} · Joined ${date(u.created_at)}</small></div></div>
      <div class="entry-actions">${pill(u.account_state)}${btn('profile','View account',u.id,'quiet','arrow-up-right')}</div></div>`
  }
  function directory(){
    const configs={
      bookings:()=>[data.bookings,ticketRow,{status:['reserved','parked','completed','cancelled']},'Booking, vehicle, name or space','No bookings yet.'],
      places:()=>[[...data.places].sort((a,b)=>(b.moderation==='pending')-(a.moderation==='pending')),listing,
        {moderation:['pending','approved','paused']},'Space, address or owner','No parking spaces yet.'],
      accounts:()=>[data.accounts,accountRow,{role:['driver','owner','admin'],account_state:['active','flagged','suspended','deleted']},'Name, email or account ID','No accounts.'],
      reports:()=>[[...data.reports].sort((a,b)=>Boolean(a.response)-Boolean(b.response)).map(r=>({...r,status:r.response?'resolved':'open'})),
        complaint,{status:['open','resolved'],author_role:['driver','owner']},'Complaint, name or booking','No complaints yet.'],
      reviews:()=>[reviews,feedback,{role:['driver','owner'],stars:[5,4,3,2,1]},'Comment, space, name or booking','No ratings yet. Reviews appear after a completed visit.'],
      history:()=>[history(),item=>item.html,{kind:['account','cancellation','resolution']},'Action, name or reason','No activity recorded yet.']
    }
    const [items,row,options,hint,message]=configs[tab]()
    const labels={account_state:'statuses',status:'statuses',moderation:'statuses',stars:'ratings',author_role:'reporters',role:tab==='reviews'?'authors':'roles',kind:'actions'}
    const root=document.querySelector('#admin-content')
    root.innerHTML=`<div class="admin-tools"><label>${icon('search',18)}<input name="q" type="search" aria-label="Search ${tab}" placeholder="${hint}" value="${esc(filters.q)}"></label>
      ${Object.entries(options).map(([k,values])=>`<select name="${k}" aria-label="Filter by ${labels[k]}"><option value="">All ${labels[k]}</option>${values.map(v=>`<option value="${v}" ${filters[k]==v?'selected':''}>${k==='stars'?v+' stars':v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select>`).join('')}</div>
      ${tab==='places'?'<p class="key-info">Green bays are occupied. Yellow bays have a reservation within two hours. Grey bays are disabled.</p>':''}
      <section class="box list"><small class="result-count" aria-live="polite"></small>
      <div class="entries">${items.map(row).join('')}</div><div class="no-results">${empty(items.length?'No matching results.':message,adminTabs.find(t=>t[0]===tab)[2])}</div></section>`
    const entries=[...root.querySelector('.entries').children]
    const search=entries.map(el=>el.textContent.toLowerCase())
    function apply(){
      let n=0
      entries.forEach((el,i)=>{
        el.hidden=!search[i].includes((filters.q||'').trim().toLowerCase())||Object.keys(options).some(k=>filters[k]&&filters[k]!==String(items[i][k]))
        if(!el.hidden)n++
      })
      root.querySelector('.result-count').textContent=n+' of '+items.length+' records'
      root.querySelector('.no-results').hidden=n>0
    }
    root.querySelector('.admin-tools').oninput=e=>{filters[e.target.name]=e.target.value;apply()}
    apply()
  }
  const controls={
    flag:['Flag account','This adds an internal warning. The account keeps access.'],
    clear:['Clear flag','This removes the warning and keeps the decision in history.'],
    suspend:['Suspend account','Sign-in will be blocked and any listings will be hidden until restoration.'],
    delete:['Delete account','This disables access and hides all listings. The admin can restore the account. The email, profile and history will be retained.'],
    restore:['Restore account','This restores access and makes previously approved, listed spaces visible again.']
  }
  function profile(id){
    const u=users.get(id), owner=u.role==='owner'
    const related=b=>b.driver_id===id||b.owner_id===id
    const trips=data.bookings.filter(related)
    const reports=data.reports.filter(r=>related(bookings.get(r.booking_id)))
    const ratings=reviews.filter(r=>related(r.b))
    const events=data.events.filter(e=>e.account_id===id)
    const active=trips.filter(b=>['reserved','parked'].includes(b.status))
    const inventory=owner?data.places.filter(p=>p.owner_id===id).map(p=>p.name):data.vehicles.filter(v=>v.driver_id===id).map(v=>v.plate)
    const actions={active:['flag','suspend','delete'],flagged:['clear','suspend','delete'],suspended:['restore','delete'],deleted:['restore']}[u.account_state]
    const group=(title,items,renderer)=>items.length?`<details><summary>${title} (${items.length})</summary>${items.map(renderer).join('')}</details>`:''
    openDialog(`<small>${u.role.toUpperCase()} · #${id}</small><h2>${name(id)}</h2>
      <div class="between"><span>${esc(u.email)}</span>${pill(u.account_state)}</div><p>Joined ${date(u.created_at)}</p>
      ${u.role==='admin'?'<p class="note">Administrator accounts are protected.</p>':`
      <div class="record-grid">
        ${record('Bookings',trips.length+' total · '+active.length+' active')}
        ${record(owner?'Net earnings':'Net spending',money(trips.reduce((n,b)=>n+(b.state==='paid'?b.amount:0),0)))}
        ${record(owner?'Parking rating':'Driver rating',mean(ratings.filter(r=>r.role!==u.role)))}
        ${record(owner?'Parking spaces':'Vehicles',esc(inventory.join(', ')||'None'))}
      </div>
      ${events.length?`<p class="note">Last decision · ${esc(events[0].reason)}</p>`:''}
      ${active.length?'<p>Handle active bookings before suspending or deleting this account.</p>':''}
      <div class="row actions">${actions.filter(k=>!active.length||!['suspend','delete'].includes(k)).map(k=>btn('account',controls[k][0],id+'-'+k,'quiet '+(k==='delete'?'cancel':''),k==='flag'?'flag':'')).join('')}</div>
      ${group('Bookings',trips,ticketRow)}${group('Reviews',ratings,feedback)}${group('Complaints',reports,complaint)}${group('Account history',events,accountEvent)}`}`,true)
  }
  function inspect(b){
    openDialog(`<small>BOOKING #${b.id} · ${dt(b.booked_at)} IST</small><h2>${esc(b.name)}</h2>
      <div class="between"><span>Bay ${esc(b.label)} · ${esc(b.plate)}</span>${pill(b.status)}</div>
      <div class="record-grid">
       ${record('Driver',person(b.driver_id))}${record('Owner',person(b.owner_id))}
       ${record('Start · IST',dt(b.starts))}${record('End · IST',dt(b.ends))}
       ${record('Check-in',b.arrived_at?dt(b.arrived_at):'—')}${record('Check-out',b.left_at?dt(b.left_at):'—')}
       ${record('Simulated '+esc(b.method),money(b.amount)+' '+b.state)}${record('Payment date',dt(b.paid_at))}
      </div>
      ${b.cancel_reason?`<p>${name(b.cancelled_by)} · ${dt(b.refunded_at)} · ${esc(b.cancel_reason)}</p>`:''}
      <div class="row actions">${button('ticket','Receipt','receipt','quiet',b.id)}
      ${b.status==='reserved'?btn('cancel','Cancel booking',b.id,'quiet cancel'):''}
      ${b.status==='parked'?button('leave','Check out','log-out','primary',b.id):''}</div>
      ${reviews.filter(r=>r.b.id===b.id).map(feedback).join('')}
      ${data.reports.filter(r=>r.booking_id===b.id).map(complaint).join('')}`,true)
  }
  const reason=`<label>Reason<textarea name="reason" required minlength="3" maxlength="500"></textarea></label>`
  function action(type,id){
    if(type==='days'){days=Number(id);return performanceGraph()}
    if(type==='metric'){selectedMetric=id;return performanceGraph()}
    if(type==='lot')return lotDetails(lots.find(p=>p.id===Number(id)))
    if(type==='more'){
      const p=lots.find(p=>p.id===selectedLot)
      offset=offset+6>=p.bays.length?0:offset+6
      return deck()
    }
    if(type==='cycle'||type==='select'){
      const i=lots.findIndex(p=>p.id===selectedLot)
      selectedLot=type==='cycle'?lots[(lots.length+i+Number(id))%lots.length].id:Number(id)
      offset=0
      deck()
      if(type==='select')window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      return
    }
    if(type==='profile')return profile(Number(id))
    if(type==='account'){
      const [uid,key]=id.split('-'),[title,info]=controls[key]
      return openDialog(form(title+'?',`<b>${name(Number(uid))}</b><p>${info}</p>${reason}`,title,'admin-account',id))
    }
    if(type==='pause'){
      const p=data.places.find(p=>p.id===Number(id))
      return openDialog(form('Pause listing?',`<b>${esc(p.name)}</b><p>Existing reservations stay valid. New bookings will be blocked until approval.</p>`,'Pause listing','admin-pause',id))
    }
    if(type==='booking')return inspect(bookings.get(Number(id)))
    if(type==='cancel'){
      const b=bookings.get(Number(id))
      return openDialog(form('Cancel booking #'+id+'?',`<b>${esc(b.name)} · ${esc(b.plate)}</b>
        <p>Refund ${money(b.amount)} to ${name(b.driver_id)}’s simulated ${esc(b.method)} payment. Both parties will see the reason.</p>${reason}`,
        'Cancel and refund','admin-cancel',id))
    }
    if(type==='resolve'){
      const r=data.reports.find(r=>r.id===Number(id))
      return openDialog(form('Resolve complaint #'+id,`<p>${esc(r.message)}</p>
        <label>Reply to ${name(party(bookings.get(r.booking_id),r.author_role))}
        <textarea name="response" maxlength="500" required></textarea></label>`,'Reply and resolve','admin-resolve',id))
    }
  }
  async function submit(type,id,obj){
    if(type==='account'){
      const [uid,key]=id.split('-')
      await api('accounts/'+uid+'/'+key,obj)
    }else if(type==='resolve'){
      const r=data.reports.find(r=>r.id===Number(id))
      await api('bookings/'+r.booking_id+'/resolve',{...obj,author_role:r.author_role})
    }else if(type==='cancel'){
      await api('bookings/'+id+'/cancel',obj)
    }else if(type==='pause'){
      await api('places/'+id,{moderation:'paused'})
    }
    modal.close()
    await refresh()
    toast({account:'Account updated.',resolve:'Complaint resolved.',cancel:'Booking cancelled and refunded.',pause:'Listing paused.'}[type])
  }
  // Keep the scene, chart and navigation intact when a poll has no changes.
  function unchanged(next,key){
    if(tab!==key||!app.querySelector('footer time')||data.now.slice(0,13)!==next.now.slice(0,13))return false
    const snapshot=d=>JSON.stringify([d.places,d.bookings,d.accounts,d.reports,d.events,d.sales,
      d.bookings.filter(b=>b.status==='reserved'&&b.starts<=d.now).map(b=>b.id)])
    if(snapshot(data)!==snapshot(next))return false
    app.querySelector('footer time').textContent=next.now.slice(11,16)
    return true
  }
  return {render,action,submit,unchanged}
}
