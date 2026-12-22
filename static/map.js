// Local vector basemap. OSM contributors, ODbL 1.0. See docs/MAP.md.
export const center=[13.133499,77.569746]
const labels=[['YELAHANKA',13.1007,77.5963],['BMSIT',13.1332,77.5671],
  ['Avalahalli',13.1369,77.5652],['Nagenahalli',13.1301,77.5745],
  ['Anantapura',13.115,77.568],['Singanayakanahalli',13.1479,77.5693],
  ['Puttenahalli',13.1104,77.5808],['Attur Layout',13.0995,77.568]]
export const local=([a,b])=>a>13.088&&a<13.158&&b>77.535&&b<77.616
let info
const get=()=>info??=fetch('/static/yelahanka.json').then(r=>r.json()).then(d=>{
  const graph=new Map(),roads=[]
  function vertex(p){
    const k=p.join(',')
    if(!graph.has(k))graph.set(k,{p,edges:[]})
    return graph.get(k)
  }
  for(let [type,name,one,privateRoad,points] of d.roads){
    const big=/trunk|primary|secondary/.test(type),medium=/tertiary|unclassified/.test(type)
    const small=/footway|steps|path|track|corridor|pedestrian|construction/.test(type)
    const water=type==='water'||type==='campus'
    if(!water&&!small&&!privateRoad){
      let prev
      for(const p of points){
        let v=vertex(p)
        if(prev){
          const dist=L.latLng(p).distanceTo(prev.p)
          prev.edges.push([v,dist])
          if(!one)v.edges.push([prev,dist])
        }
        prev=v
      }
    }
    roads.push({type,name,points,bounds:L.latLngBounds(points),level:water?0:big?4:medium?3:small?1:2})
  }
  return {graph,roads:roads.sort((a,b)=>a.level-b.level)}
})
function backdrop(map,roads){
  const Grid=L.GridLayer.extend({
    createTile(tile){
      let el=document.createElement('canvas'),pen=el.getContext('2d')
      el.width=el.height=512
      pen.scale(2,2)
      const origin=L.point(tile.x*256,tile.y*256)
      const region=L.latLngBounds(map.unproject(origin.subtract([16,16]),tile.z),map.unproject(origin.add([272,272]),tile.z))
      pen.fillStyle='#edf0ef';pen.fillRect(0,0,256,256)
      pen.lineCap=pen.lineJoin='round'
      const factor=Math.min(4,Math.pow(1.56,tile.z-15))
      const names=[]
      for(const r of roads){
        if((r.level<2&&r.level>0&&tile.z<16)||!r.bounds.intersects(region))continue
        const coords=r.points.map(p=>map.project(p,tile.z).subtract(origin))
        pen.beginPath()
        for(let v of coords)pen.lineTo(v.x,v.y)
        if(r.level===0){pen.fillStyle=r.type==='campus'?'#bee5c9':'#a2d6f6';pen.fill();continue}
        const w=[0,1.5,3.9,6,9][r.level]*factor
        pen.lineWidth=w+1.5;pen.strokeStyle='#d9dfdf';pen.stroke()
        pen.lineWidth=w;pen.strokeStyle=r.level===4?'#ffdfa2':'white';pen.stroke()
        if(tile.z>=15&&r.name&&r.level>=3&&coords.length>5)names.push([r.name,coords[Math.floor(coords.length/2)]])
      }
      pen.font='500 11px sans-serif';pen.textAlign='center'
      const used=[];const seen=new Set()
      for(const [title,v] of names){
        if(seen.has(title)||used.some(u=>v.distanceTo(u)<155)||v.x<pen.measureText(title).width/2||v.x>256-pen.measureText(title).width/2)continue
        seen.add(title)
        pen.fillStyle='#798587';pen.fillText(title,v.x,v.y);used.push(v)
      }
      return el
    }
  })
  return new Grid({attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'})
}
// A* over local road intersections. An approximate preview, without traffic or turn restrictions.
function route(graph,from,to){
  function nearest(p){
    let min=900,best=null
    for(const v of graph.values()){
      const d=L.latLng(p).distanceTo(v.p)
      if(d<min&&v.edges.length){best=v;min=d}
    }
    return best
  }
  let a=nearest(from),b=nearest(to)
  if(!a||!b)return
  let queue=[[a,0]],cost=new Map([[a,0]]),parent=new Map()
  while(queue.length){
    let [u]=queue.pop()
    if(u===b){
      let path=[]
      for(let v=b;v;v=parent.get(v))path.push(v.p)
      return {points:path.reverse(),km:cost.get(b)/1000}
    }
    for(const [v,len] of u.edges){
      let g=cost.get(u)+len
      if(g>=(cost.get(v)??Infinity))continue
      cost.set(v,g);parent.set(v,u)
      queue.push([v,g+L.latLng(v.p).distanceTo(b.p)])
    }
    queue.sort((m,n)=>n[1]-m[1])
  }
}
export function mapView(el,{origin=center,places=[],pick,select,selected,target,onRoute}={}){
  const base=local(origin)&&(!target||local(target))&&places.every(p=>local([p.lat,p.lng]))
  const map=L.map(el,{zoomControl:false,attributionControl:true,scrollWheelZoom:false,minZoom:base?13:3,maxZoom:19}).setView(origin,15)
  const pins=new Map()
  const ro=new ResizeObserver(()=>map.invalidateSize())
  ro.observe(el)
  let dead=false
  L.control.zoom({position:'bottomright'}).addTo(map)
  const online=()=>L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',maxZoom:19})
  if(!base)online().addTo(map)
  else get().then(({roads,graph})=>{
    if(dead)return
    const layer=backdrop(map,roads).addTo(map)
    const names=L.layerGroup(labels.map(([name,lat,lng],i)=>L.marker([lat,lng],{
      interactive:false,icon:L.divIcon({className:i<2?'town large':'town',html:name,iconSize:[126,22]}),zIndexOffset:-900}))).addTo(map)
    const global=online()
    L.control.layers({'Local streets':layer,'Online map':global},{Labels:names},{position:'topright'}).addTo(map)
    if(target){
      const track=route(graph,origin,target)
      if(track){
        L.polyline(track.points,{color:'#354df7',weight:6,opacity:.92}).addTo(map)
        L.polyline([origin,track.points[0]],{dashArray:'4 6'}).addTo(map)
        L.polyline([track.points.at(-1),target],{dashArray:'4 6'}).addTo(map)
        map.fitBounds([origin,...track.points,target],{padding:[48,48],maxZoom:17})
      }
      onRoute?.(track)
    }
  }).catch(()=>{if(!dead){online().addTo(map);onRoute?.(null)}})
  if(!pick)L.marker(origin,{icon:L.divIcon({className:'origin',iconSize:[19,19]})}).addTo(map)
  for(let p of places){
    let m=L.marker([p.lat,p.lng],{title:p.name,icon:L.divIcon({className:'pricepin'+(p.id===selected?' chosen':'')+(!p.free?' full':''),html:'₹'+p.hourly_rate,iconSize:[57,32]})}).addTo(map)
    pins.set(p.id,m);m.on('click',()=>select?.(p.id))
  }
  let marker
  function drop(pos){
    marker?.remove()
    marker=L.marker(pos,{icon:L.divIcon({className:'droppin',iconSize:[26,26]})}).addTo(map)
  }
  if(pick)map.on('click',e=>{drop(e.latlng);pick(e.latlng)})
  if(target){
    drop(target)
    map.fitBounds([origin,target],{padding:[46,46],maxZoom:17})
  }
  if(selected&&pins.has(selected))map.panTo(pins.get(selected).getLatLng())
  return {map,drop,destroy(){dead=true;ro.disconnect();map.remove()},focus(id){
    for(const [key,m] of pins)m.getElement()?.classList.toggle('chosen',key===id)
    if(pins.has(id)){
      const zoom=Math.max(15,map.getZoom())
      const offset=map.getSize().y<505?72:40
      const anchor=map.project(pins.get(id).getLatLng(),zoom).add([0,offset])
      map.setView(map.unproject(anchor,zoom),zoom)
    }
  }}
}

