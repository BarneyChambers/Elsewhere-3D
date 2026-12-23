import {add,bounds,clip,dist2,dot,hits,inShape,inside,intersection,normal,pad,ringsIntersect,sub,unit,width} from './geo.js'
import {riverDepth} from './riverbed.js'

const waterways=new Set(['river','canal','sea','ocean','lake'])
const reach=25

// Use the original, unclipped banks. A sector boundary through the sea
// is not a shoreline. Islands have a bank on the inner ring of the water.
function bankEdges(tile){
  const edges=[],box=tile.box&&pad(tile.box,48)
  for(const bank of tile.blocks||[]){
    const t=bank.tags
    if(!waterways.has(t.water)||t.intermittent==='yes'||t.covered||t.tunnel||
      bank.waterscape||bank.polder||bank.hydro||bank.port)continue
    for(const ring of [bank.p,...(bank.holes||[])]){
      let a=ring.at(-1)
      for(const b of ring){
        if((!box||clip(a,b,box))&&dist2(a,b)>.001)edges.push({a,b,bank,u:unit(sub(b,a))})
        a=b
      }
    }
  }
  return edges
}

// Find a dry-to-wet crossing, including narrow channels that can fall
// between point samples. Require open water in front of two bays and
// reject a view through the return of this house or a neighbouring lot.
export function bankFront(tile,w){
  if(!w.open||w.len<3.22||w.dock)return
  const edges=tile.quayEdges??=bankEdges(tile)
  if(!edges.length)return
  const {q,len,out}=w
  const sight=t=>{
    const a=q(len*t,.035),b=q(len*t,reach)
    let best
    for(const edge of edges){
      const hit=intersection(a,b,edge.a,edge.b)
      if(!hit||best&&hit.t>=best.t)continue
      const {bank,u}=edge
      if(inShape(add(hit.p,out,-.25),bank)||!inShape(add(hit.p,out,.37),bank))continue
      best={...hit,bank,u}
    }
    return best
  }
  const centre=sight(.5)
  if(!centre||Math.abs(dot(w.u,centre.u))<.52)return
  if(sight(.21)?.bank!==centre.bank&&sight(.79)?.bank!==centre.bank)return
  const distance=.035+(reach-.035)*centre.t
  const corridor=[q(len*.21,.035),q(len*.79,.035),q(len*.79,distance),q(len*.21,distance)]
  const box=bounds(corridor)
  for(const b of tile.blocks){
    if(!b.tags.building||!hits(box,b.box))continue
    if(ringsIntersect(corridor,b.p))return
  }
  const u=dot(w.u,centre.u)>0?centre.u:centre.u.map(x=>-x)
  const v=normal(u)
  return {p:centre.p,bank:centre.bank,u,v:dot(v,out)>0?v:v.map(x=>-x),distance}
}

// River cuts can move the rendered wet edge by over a metre. Measure
// the same signed depth used by Space.water. Keep the complete landing,
// its approaches and its supports together in one terrain grid.
function wet(tile,bank,p){
  const depth=riverDepth(tile,p)
  return depth?depth>0:inShape(p,bank)
}

function waterline(tile,{bank,p,u,v},offset){
  const mid=add(p,u,offset)
  if(!inside(mid,pad(tile.box,-3)))return
  let l=-2.49,r=2.49
  if(wet(tile,bank,add(mid,v,l))||!wet(tile,bank,add(mid,v,r)))return
  for(let i=0;i<10;i++){
    const t=(l+r)*.5
    if(wet(tile,bank,add(mid,v,t)))r=t
    else l=t
  }
  return add(mid,v,r)
}

function free(tile,p,u,v,q,half,back,front){
  const zone=[q(-half,-back),q(half,-back),q(half,front),q(-half,front)]
  if(!zone.every(c=>inside(c,pad(tile.box,-.91))))return false
  const box=bounds(zone),nearby=pad(box,1)
  const local=c=>[dot(sub(c,p),u),dot(sub(c,p),v)]
  const room=[-half,-back,half,front]
  for(const f of tile.fs){
    const t=f.tags
    if(f.kind==='area'&&(t.building||t['area:highway']||t.amenity==='parking'||f.propertyId)){
      if(hits(f.box,nearby)&&ringsIntersect(f.p,zone))return false
    }else if(f.kind==='line'&&!t.tunnel&&(t.highway||t.railway||t.man_made||t.barrier)){
      const margin=width(t)*.5+.65
      if(!hits(f.box,pad(box,margin)))continue
      const guard=pad(room,margin)
      for(let i=1;i<f.p.length;i++)if(clip(local(f.p[i-1]),local(f.p[i]),guard))return false
    }else if(t.entrance&&inside(local(f.p[0]),pad(room,2.3)))return false
  }
  // Wait until garden and street furniture have their final positions.
  // Keep the existing loot scene, parking space and tree if a quay won't fit.
  for(const s of tile.solids){
    if(Math.max(s.a[0],s.b[0])+s.r<nearby[0]||Math.min(s.a[0],s.b[0])-s.r>nearby[2]||
      Math.max(s.a[1],s.b[1])+s.r<nearby[1]||Math.min(s.a[1],s.b[1])-s.r>nearby[3])continue
    if(clip(local(s.a),local(s.b),pad(room,s.r+.312)))return false
  }
  for(const list of [tile.scenery,tile.fixtures,tile.spawns,tile.containers]){
    for(const obj of list)if(!obj.room){
      if(obj.sprays?inside(local(obj.p),pad(room,2.23)):inside(obj.p,nearby)&&inside(local(obj.p),pad(room,.92)))return false
    }
  }
  for(const list of [tile.quays,tile.crossings||[]])for(const s of list){
    if(!hits(nearby,s.box))continue
    if(!s.r){
      if(ringsIntersect(zone,s.p))return false
      continue
    }
    const guard=pad(room,s.r+.42)
    for(let i=1;i<s.p.length;i++)if(clip(local(s.p[i-1]),local(s.p[i]),guard))return false
  }
  return true
}

function fit(tile,site,p,half,back){
  const {bank,v}=site,coast=['sea','ocean'].includes(bank.tags.water)
  const front=coast?.921:.585,inner=-.795
  let {u}=site
  const q=(x,z)=>add(add(p,u,x),v,z)
  for(const x of [-half,half])if(!inside(q(x,front+1.53),tile.box))return
  if(!free(tile,p,u,v,q,half,back,front))return
  const ground=(x,z)=>{
    const point=q(x,z)
    return tile.h(point)+Math.max(0,riverDepth(tile,point))
  }
  let high=-Infinity
  const samples=16
  for(let i=0;i<=samples;i++){
    const x=half*(i*2/samples-1)
    if(!wet(tile,bank,q(x,front))||!wet(tile,bank,q(x,front+1.53))||
       wet(tile,bank,q(x,inner))||wet(tile,bank,q(x,-back)))return
    for(const z of [-back,-back*.5,inner,front])high=Math.max(high,ground(x,z))
  }
  high+=coast?.213:.143
  if(ground(half,inner)>ground(-half,inner))u=u.map(x=>-x)
  // A landing must have a walkable entrance on the dry side. On a
  // steep, uneven bank some of the other edges need retaining masonry.
  let open=0,entry
  for(let i=1;i<samples;i++){
    const x=half*(i*2/samples-1)
    if(high-ground(x,-back)<.418)open++
    else open=0
    if(open>=4){entry=x-half*3/samples;break}
  }
  if(entry==null)return
  let low=-Infinity
  for(const x of [half,half-.71,half-1.43])
    for(const z of [inner,0,front])low=Math.max(low,ground(x,z)+.147)
  const rise=high-low
  const steps=rise<.348?0:Math.ceil(rise/.188)
  const run=Math.min(2*half-2.83,steps*.348)
  if(steps&&run/steps<.238)return
  const start=half-1.43-run,end=half-1.43
  for(let i=1;i<=steps;i++){
    const x=start+run*i/steps,h=high-rise*i/steps
    if(ground(x,inner)>h-.043||ground(x,front)>h-.043)return
  }
  const surface=ground(0,front+.07)
  const bed=Math.min(low-1.34,ground(-half,front)-.78,ground(half,front)-.78)
  const hood=site.distance>6.4&&site.seed%3!==1
  const canopy=hood&&[q(-half-1,-back-2.12),q(half+1,-back-2.12),q(half+1,inner+.71),q(-half-1,inner+.71)]
  const covered=hood&&!tile.blocks.some(b=>b.tags.building&&ringsIntersect(canopy,b.p))
  return {q,p,u,v,half,back,inner,front,high,low:steps?low:high,start,end,steps,entry,surface,bed,covered}
}

export function landingPlan(tile,site,built){
  for(const offset of [0,-1.66,1.66,-5.62,5.62,-3.35,3.35]){
    const p=waterline(tile,site,offset)
    if(!p||built.some(c=>dist2(c.p,p)<13.2**2))continue
    const plan=fit(tile,site,p,3.82,3.34)||fit(tile,site,p,2.91,2.43)
    if(plan)return plan
  }
}
