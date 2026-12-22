import * as T from './vendor/three.module.min.js'
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js'

const ink=0x182137, blue=0x214bf7, white=0xf9fbff, gold=0xffad09
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const pi=Math.PI
function group(parent,x=0,y=0,z=0){
  let o=new T.Group()
  parent.add(o)
  o.position.set(x,y,z)
  return o
}
function put(parent,geom,color,x,y,z){
  let mat=color?.isMaterial?color:new T.MeshStandardMaterial({color,roughness:.56})
  const o=new T.Mesh(geom,mat)
  o.castShadow=o.receiveShadow=true
  parent.add(o);o.position.set(x,y,z)
  return o
}
function box(p,c,x,y,z,w,h,d,r=0){
  return put(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
}
function cyl(p,c,x,y,z,r,h,rt=r,n=24){
  return put(p,new T.CylinderGeometry(rt,r,h,n),c,x,y,z)
}
function label(p,str,x,y,z,size,flat=false){
  const a=document.createElement('canvas')
  a.width=a.height=256
  const ctx=a.getContext('2d')
  ctx.fillStyle='white';ctx.font='bold 205px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillText(str,128,139)
  const texture=new T.CanvasTexture(a)
  texture.colorSpace=T.SRGBColorSpace
  const text=put(p,new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:texture,transparent:true}),x,y,z)
  if(flat)text.rotation.x=-pi/2
  text.castShadow=false
}
function car(parent,color,suv=false){
  const o=group(parent), body=group(o), wheels=[]
  const paint=new T.MeshStandardMaterial({color,roughness:.24,metalness:.12})
  const glass=new T.MeshStandardMaterial({color:0x192d49,roughness:.18,metalness:.24})
  const bright=new T.MeshBasicMaterial({color:0xffffdb})
  const lamp=new T.MeshBasicMaterial({color:0xff3528})
  const h=suv?.17:0
  box(body,ink,0,.36,0,3.01,.31,1.54,.14)
  box(body,paint,0,.61,0,3.12,.64,1.58,.23)
  box(body,paint,.94,.86,0,.97,.12,1.35,.06)
  box(body,glass,-.18,1.06+h/2,0,1.89,.79+h,1.425,.28)
  box(body,paint,-.21,1.42+h,0,1.53,.17,1.37,.085)
  if(!suv)box(body,glass,-.26,1.51,0,.92,.02,1.02,.01)
  for(const side of [-1,1]){
    box(body,paint,-.32,1.15+h/2,side*.708,.084,.53+h,.049,.02)
    box(body,paint,.60,1.15+h/2,side*.636,.075,.67+h,.097,.025).rotation.z=.43
    box(body,paint,-1,1.14+h/2,side*.635,.11,.63+h,.097,.03).rotation.z=-.40
    box(body,paint,.61,1,side*.827,.24,.16,.21,.06)
    box(body,ink,-.17,.78,side*.79,.19,.045,.028,.012)
    if(suv)box(body,ink,-.22,1.53+h,side*.51,1.28,.07,.07,.025)
    box(body,bright,1.531,.69,side*.5,.062,.144,.39,.031)
    box(body,lamp,-1.526,.68,side*.5,.065,.17,.42,.03)
    for(const x of [-.97,.97]){
      const hub=group(o,x,.356,side*.766)
      wheels.push(hub)
      const tire=(c,z,r,d)=>{let t=cyl(hub,c,0,0,side*z,r,d); t.rotation.x=pi/2}
      tire(0x101624,0,.358,.212)
      tire(0x95a6bf,.112,.228,.025)
      tire(ink,.13,.184,.018)
      for(let j=0;j<4;j++)box(hub,white,0,0,side*.145,.334,.032,.018).rotation.z=j*pi/4
      tire(ink,.156,.074,.025)
    }
  }
  box(body,ink,1.553,.49,0,.07,.206,.92,.035)
  box(body,white,1.597,.48,0,.02,.12,.39)
  box(body,white,-1.565,.53,0,.035,.15,.42)
  if(!suv)box(body,paint,-1.34,1.01,0,.21,.1,1.55,.04)
  function pose(x,z,angle,tilt=0){
    let dx=x-o.position.x,dz=z-o.position.z
    const roll=(dx*Math.cos(angle)-dz*Math.sin(angle))/.356
    wheels.forEach(w=>w.rotation.z-=roll)
    o.position.set(x,0,z);o.rotation.y=angle;body.rotation.z=tilt
  }
  return {o,pose,lamp}
}
function tree(p,x,z,h){
  const o=group(p,x,0,z)
  cyl(o,0x8b5742,0,.84,0,.13,1.63,.095,9)
  for(const [i,j,k,r,c] of [[0,1.78,0,.86,0x41b881],[.42,1.62,.09,.54,0x60cd82],[-.29,2.25,0,.57,0x7ada85]]){
    const crown=put(o,new T.IcosahedronGeometry(r,1),new T.MeshStandardMaterial({color:c,flatShading:true}),i,j,k)
    crown.scale.y=1.24
  }
  o.scale.setScalar(h)
}
function cone(p,x,z){
  box(p,ink,x,.05,z,.42,.1,.42,.04)
  cyl(p,0xff571a,x,.32,z,.164,.51,.033)
  cyl(p,white,x,.34,z,.106,.106,.084)
}
function street(p){
  box(p,0x9aaaca,0,-.39,0,12.4,.65,9.18,.26)
  box(p,0xe3e9fd,0,-.232,0,12.42,.406,9.2,.187)
  box(p,0x485471,0,-.12,0,12.33,.24,9.07,.115)
  box(p,0xc8d4ea,0,.07,-3.88,12.32,.19,1.32,.092)
  box(p,0xc8d4ea,0,.07,4.17,12.31,.19,.73,.09)
  for(let j=-6;j<=6;j++)box(p,0x9cacc9,j,.17,4.15,.023,.012,.67)
  for(const i of [-3.8,-1.27,1.27,3.8])box(p,white,i,.014,-1.176,.073,.025,3.8)
  box(p,white,0,.013,-3.045,7.66,.024,.07)
  for(let j=-5.5;j<6;j+=1.23)box(p,white,j,.015,3.33,.67,.025,.054)
  for(let j=0;j<6;j++)box(p,white,-5,.013,.405+j*.46,1.46,.021,.229)
  box(p,0x28ab93,0,.026,-1.155,2.39,.028,3.69)
  label(p,'P',0,.06,-1.15,1.67,true)
  for(let side of [-1,1]){
    box(p,0xa6bbc6,side*5,.11,-1.75,1.93,.25,2.88,.115)
    box(p,0x83c978,side*5,.248,-1.75,1.76,.11,2.72,.054)
    tree(p,side*5,-2,side==1?.92:1.15)
    tree(p,side*5.6,-3.45,.7)
    for(let j=0;j<5;j++)put(p,new T.DodecahedronGeometry(.329+j%2*.097),j%2?0x329e72:0x58bb71,side*(4.32+.33*j),.417,-.79)
    for(let j=0;j<6;j++)box(p,j%2?gold:ink,side*2.55-.84+.32*j,.119,-2.83,.32,.203,.24,.025)
  }
  for(let j=0;j<9;j++)box(p,j%2?gold:ink,4.62,.05,-.24+j*.46,.14,.095,.46)
  for(let x of [-3.85,3.85]){
    cyl(p,ink,x,1.68,-3.76,.052,3.22)
    box(p,ink,x,3.28,-3.32,.107,.113,1.04,.05)
    box(p,ink,x,3.23,-2.88,.44,.155,.73,.075)
    box(p,white,x,3.14,-2.88,.363,.029,.634)
  }
  cone(p,5.47,.54);cone(p,4.96,.54);cone(p,-4.12,3.56)
  const sign=group(p,0,2.42,-3.63)
  sign.rotation.y=.39
  cyl(p,ink,0,1.16,-3.64,.074,2.25)
  box(sign,blue,0,0,0,1.67,1.67,.34,.169)
  label(sign,'P',0,0,.182,1.62)
  return sign
}
const ease=x=>x*x*(3-2*x)
function segment(t,a,b){return ease(Math.max(0,Math.min(1,(t-a)/(b-a))))}
function park(v,t,sign){
  const move=segment(t,0,1.45), turn=segment(t,1.2,2.85)
  const drive=segment(t,2.16,3.88)
  v.pose(sign*(-4.29+2.47*move+1.82*Math.sin(turn*pi/2)),2.04-1.75*(1-Math.cos(turn*pi/2))-1.43*drive,
    sign===1?turn*pi/2:pi-turn*pi/2)
}
// Layout is schematic. The bay colours and parked cars come from current reservations.
function parkingDeck(root,bays){
  const count=bays.length, width=Math.max(15,2.52*count+5.1), edge=width/2
  const surface=0x34425b, rim=0x8da3bc, light=0xe2edf5, yellow=0xfebb38
  const levels={free:0x138a7b,reserved:0xcc8221,parked:0x395ce0,offline:0x515c6e}
  // Stacked concrete, illuminated rim, asphalt, kerbs and a drive-through lane.
  box(root,0x172341,0,-.57,0,width,.88,9.5,.33)
  box(root,0x6cd4c2,0,-.41,0,width+.05,.14,9.51,.07)
  box(root,rim,0,-.25,0,width+.08,.33,9.57,.15)
  box(root,surface,0,-.12,0,width,.24,9.48,.11)
  box(root,light,0,.065,-3.84,width-.12,.2,1.63,.09)
  box(root,light,0,.055,4.34,width-.1,.18,.68,.08)
  for(let x=-edge+.58;x<edge;x+=1.34)box(root,0x99adbd,x,.16,4.34,.027,.025,.67)
  for(let x=-edge+1;x<edge-.55;x+=1.32)box(root,0xbac6d3,x,.012,3.8,.69,.02,.062)
  const cars=[]
  for(const [i,bay] of bays.entries()){
    const x=(i-(count-1)/2)*2.52, y=.03
    box(root,levels[bay.leaving?'free':bay.state],x,y,-1.06,2.37,.04,3.84,.02)
    for(const d of [-1,1])box(root,light,x+d*1.23,y,-1.06,.062,.055,3.92)
    for(let n=-2;n<=2;n++)box(root,n%2?yellow:ink,x+n*.33,.119,-2.78,.33,.2,.22,.022)
    // Painted bay identifiers sit under the cars. Status lights remain visible.
    const tag=group(root,x,.076,-.96)
    for(const [j,c] of [...bay.label.slice(-3)].entries())label(tag,c,(j-1)*.51,0,0,.94,true)
    box(root,0x15233b,x,.07,1.055,1.8,.08,.185,.036)
    const glow=new T.MeshBasicMaterial({color:({free:0x8dffcf,reserved:0xffc34b,parked:0x93adff,offline:0x6a7385})[bay.leaving?'free':bay.state]})
    box(root,glow,x,.113,1.055,1.54,.025,.103)
    if(bay.state==='parked'){
      const v=car(root,[white,blue,gold][i%3],i%2===0)
      v.pose(x,-1.06,-pi/2)
      cars.push([v,x,bay.entering,bay.leaving])
    }
  }
  for(let i=0;i<6;i++)box(root,light,-edge+1.35,.025,1.35+i*.44,1.32,.019,.19)
  for(const x of [-edge+3.28,edge-3.25]){
    box(root,light,x,.031,2.59,1.72,.021,.125)
    for(const s of [-1,1])box(root,light,x+.64,.032,2.59+.19*s,.68,.028,.12).rotation.y=s*.68
  }
  for(const side of [-1,1]){
    const x=side*(edge-1.16)
    box(root,light,x,.106,-1.05,2,.22,3.9,.09)
    box(root,0x488d79,x,.224,-1.05,1.76,.12,3.62,.06)
    tree(root,x,-1.75,side===1?1.18:.94)
    tree(root,x+.25*side,-3.82,.71)
    for(let n=-1;n<=1;n++)put(root,new T.DodecahedronGeometry(.37),n?0x319874:0x74c775,x+n*.52,.51,.03)
    for(let n=0;n<6;n++)box(root,n%2?ink:yellow,x-.8+n*.32,.155,.9,.32,.28,.17,.032)
    const post=side*(edge-3.3)
    cyl(root,ink,post,1.8,-3.99,.072,3.4)
    box(root,ink,post,3.5,-3.42,.12,.125,1.23,.04)
    box(root,ink,post,3.48,-2.74,.54,.18,.8,.062)
    box(root,new T.MeshBasicMaterial({color:0xfff6c3}),post,3.373,-2.71,.44,.04,.64)
  }
  for(let i=0;i<5;i++)tree(root,(i-2)*(width-6)/5,-4.08,.46+.14*(i%2))
  const x=-edge+1.15
  cyl(root,ink,x,1.38,.09,.092,2.5)
  const sign=group(root,x,2.84,.09)
  sign.rotation.y=.35
  box(sign,blue,0,0,0,1.59,1.59,.29,.16)
  label(sign,'P',0,0,.158,1.5)
  cone(root,edge-.64,1.38);cone(root,edge-1.33,1.38)
  const auto=car(root,0xffb432)
  const transition=cars.some(([, ,arriving,leaving])=>arriving||leaving)
  const entrance=group(root,edge-1.99,.78,1.31)
  box(root,ink,edge-1.99,.45,1.31,.35,.9,.38,.062)
  box(root,yellow,edge-1.99,.83,1.31,.34,.18,.39,.029)
  for(let i=0;i<8;i++)box(entrance,i%2?0xf65c3f:white,0,0,.172+.32*i,.132,.16,.322)
  return {width,animate(t){
    const time=transition?Math.max(0,t-2)%14:(t+2.4)%14
    const approach=segment(time,0,6.5),depart=segment(time,7.2,11.4)
    const lane=-edge+1.8+(width-6.12)*approach+2.57*depart
    auto.o.scale.setScalar(segment(time,0,.99)-segment(time,10.1,11.43))
    auto.pose(lane,2.61,0)
    entrance.rotation.x=-1.49*(segment(time,5.9,7.5)-segment(time,11.5,13.1))
    sign.position.y=2.84+.055*Math.sin(t*2.4)
    for(const [v,x,enter,leave] of cars){
      const motion=leave?segment(t,0,1.9):enter?1-segment(t,0,1.9):0
      v.pose(x,-1.06+motion*3.5,-pi/2)
      v.o.scale.setScalar(1-segment(motion,.65,1))
    }
    root.rotation.y=.025*Math.sin(t*.52)
  }}
}

export function scene(host,mode='hero',color=blue,bays=[]){
  if(!host)return ()=>{}
  let renderer
  const deck=mode==='deck'
  const fallback=()=>{host.classList.add('still');if(deck)return;host.style.backgroundImage='url(/static/'+(mode==='show'?'studio':'parking')+'.webp)'}
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power',preserveDrawingBuffer:true})}
  catch(e){fallback();return ()=>{}}
  host.append(renderer.domElement)
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const world=new T.Scene(),root=group(world),camera=new T.OrthographicCamera(-8,8,6,-6,.1,90)
  const show=mode==='show'
  if(deck)camera.position.set(5.4,13.8,19)
  else camera.position.set(9,13,17)
  camera.lookAt(0,deck?.56:.71,0)
  world.add(new T.HemisphereLight(0xfffaff,0xd3dfff,2.15))
  const sun=new T.DirectionalLight(0xfff6df,2.38)
  world.add(sun);sun.position.set(-6,13,7);sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.5,far:40})
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00035;sun.shadow.normalBias=.019
  const sky=new T.DirectionalLight(0xb9d3ff,1.4)
  world.add(sky);sky.position.set(4,4,-8)
  let animate,lot
  if(deck){
    lot=parkingDeck(root,bays)
    animate=lot.animate
    Object.assign(sun.shadow.camera,{left:-15,right:15,top:13,bottom:-13})
    sun.shadow.camera.updateProjectionMatrix()
  }else if(show){
    cyl(root,0xb2c7f8,0,-.192,0,2.34,.32,2.34,72)
    cyl(root,0xf5f8ff,0,-.057,0,2.39,.11,2.39,72)
    cyl(root,blue,0,-.179,0,2.356,.038,2.356,72)
    const auto=car(root,color)
    animate=t=>{auto.o.rotation.y=-.44+.36*t;root.position.y=.05*Math.sin(t*1.6)}
  }else{
    const sign=street(root)
    car(root,white,true).pose(-2.54,-1.156,-pi/2)
    car(root,0xb8c5fb).pose(2.54,-1.156,-pi/2)
    const a=car(root,color),b=car(root,gold,true)
    animate=t=>{
      sign.position.y=2.42+Math.sin(t*2)*.073
      if(mode==='hero'){
        // Alternate who yields. Both approach, brake, then one turns into the free bay.
        const u=(t+1.41)%20,phase=u%10,dir=u<10?1:-1
        let win=dir===1?a:b,wait=dir===1?b:a
        const forward=phase<5?phase:10-phase, brake=segment(forward,0,1.47)
        const retreat=segment(forward,2.06,3.93)
        const jitter=.089*Math.sin(phase*15)*Math.pow(Math.sin(brake*pi*.5),4)*(1-retreat)
        const wt=forward<2.26?Math.min(1.18,forward):1.18+(forward-2.26)*1.3
        park(win,wt,dir)
        wait.pose(dir*(4.27-2.15*brake+1.98*retreat+jitter),2.04,dir===1?pi:0,jitter*.26)
        root.rotation.y=.048*Math.sin(t*.59)
      }else{
        b.o.visible=false
        a.o.visible=mode!=='empty'&&(mode!=='leave'||t<3.97)
        park(a,mode==='parked'?4:mode==='leave'?4-t:t,1)
        if(mode==='leave'&&t>2.91)a.o.position.x-=2.35*segment(t,2.91,3.97)
      }
    }
  }
  let visible=true,paused=reduced.matches||host.dataset.paused==='true',frame,last=0,time=paused&&mode!=='hero'?5:0,dirty=true
  const resize=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    const span=deck?Math.max(lot.width+2.85,12.05*w/h):Math.max(show?5.4:15.85,(show?4.13:11.32)*w/h)
    camera.left=-span/2;camera.right=span/2;camera.top=span*h/w/2;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    renderer.setSize(w,h);dirty=true
  })
  resize.observe(host)
  const observer=new IntersectionObserver(([e])=>visible=e.isIntersecting)
  observer.observe(host)
  function loop(ms){
    frame=requestAnimationFrame(loop)
    if(!visible||ms-last<33||(!dirty&&(paused||(!deck&&!show&&mode!=='hero'&&time>4.3))))return
    if(!paused)time+=Math.min(.075,(ms-last)/1000)
    last=ms
    animate(time)
    if(deck){offset+=(aim-offset)*.08;root.rotation.y+=offset}
    renderer.render(world,camera);dirty=false
  }
  loop(0)
  let offset=0,aim=0
  if(deck){
    host.onpointermove=e=>{aim=(e.offsetX/host.clientWidth-.5)*.085}
    host.onpointerleave=()=>{aim=0}
  }
  const control=host.parentNode.querySelector('[data-pause]')
  if(control){
    const update=()=>{control.innerHTML=window.icon(paused?'play':'pause');control.title=paused?'Play animation':'Pause animation';control.ariaLabel=control.title}
    control.onclick=()=>{paused=!paused;host.dataset.paused=String(paused);update()}
    update()
  }
  return ()=>{
    cancelAnimationFrame(frame);resize.disconnect();observer.disconnect()
    world.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
    sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()
  }
}
