import {aatProfile} from './aat-roofs.js'
import {at,dot,scale,sub} from './geo.js'
import {gallery,upperBay} from './russian-upper-bays.js'
import {T} from './surfaces.js'

const roofs=new Set(['skillion','gambrel','saltbox','butterfly'])
const swept=roof=>roofs.has(roof?.shell?.shape)||roof?.finish?.vault===true
export function sweptCottage(a,roof){
  const q=a?.quarter
  return q?.region==='ru'&&q.district==='timber'&&q.form==='cottage'&&swept(roof)
}

// Straight survey walls can be split at a gate or meet a shorter wing.
// Clip each rafter line to the actual exposed wall. Neither case should
// bridge the valley or project a board into the neighbouring house.
export function endBoards(w,roof){
  const result=[]
  if(!swept(roof)||!roof.rise||roof.main||w.gap<.793)return result
  const start=w.q(0)
  function end(p,r,stations,rise){
    const a=sub(p,start),b=sub(r,start)
    if(Math.abs(dot(w.out,a))>.012||Math.abs(dot(w.out,b))>.012)return
    const x=dot(w.u,a),dx=dot(w.u,b)-x
    if(Math.abs(dx)<2.26)return
    const nodes=stations.map(([s,h])=>[x+dx*s,rise*h])
    if(dx<0)nodes.reverse()
    const run=[]
    // Leave a drip joint between boards at the end of a folded wall.
    const left=Math.max(.077,nodes[0][0]+.024),right=Math.min(w.len-.077,nodes.at(-1)[0]-.024)
    if(right-left<2.18)return
    for(let i=1;i<nodes.length;i++){
      const [l,h]=nodes[i-1],[r,y]=nodes[i]
      const lo=Math.max(l,left),hi=Math.min(r,right)
      if(hi-lo<.013)continue
      const point=s=>[s,h+(y-h)*(s-l)/(r-l)]
      if(!run.length)run.push(point(lo))
      run.push(point(hi))
    }
    if(run.length>1&&run.some(p=>p[1]>.799))result.push(run)
  }
  for(const part of roof.parts||[roof]){
    const {hip,stations}=aatProfile(roof,part)
    if(hip)continue
    const [a,b,c,d]=part.ps
    for(const [p,r] of [[a,d],[b,c]])end(p,r,stations,part.rise)
    // A raised eave is a real vertical wall on a lean-to or a saltbox.
    for(const [p,r,[,h]] of [[a,b,stations[0]],[d,c,stations.at(-1)]])
      if(h)end(p,r,[[0,h],[1,h]],part.rise)
  }
  return result
}

// Choose the highest continuous patch of wall under each peak.
// Check both sides of the opening, including any intermediate valley.
function vents(run,vault){
  // A pointed vault narrows quickly. Check the outer corners of its
  // smaller masonry surround against both slopes, not just the peak.
  const radius=vault?.449:.663
  const left=run[0][0],right=run.at(-1)[0],length=right-left
  const level=run.length===2&&run[0][1]===run[1][1]
  const peaks=level?(length>9?[left+length*.259,right-length*.259]:[(left+right)*.5]):
    run.filter(([,h],i)=>h>(run[i-1]?.[1]??0)&&h>(run[i+1]?.[1]??0)).map(([x])=>x)
  const result=[]
  for(const peak of peaks){
    const x=Math.min(right-.974,Math.max(left+.974,peak))
    if(result.some(v=>Math.abs(x-v.x)<1.731))continue
    let space=Infinity
    for(let i=1;i<run.length;i++){
      const [a,h]=run[i-1],[b,k]=run[i]
      const l=Math.max(a,x-radius),r=Math.min(b,x+radius)
      if(l>r)continue
      const y=s=>h+(k-h)*(s-a)/(b-a)
      space=Math.min(space,y(l),y(r))
    }
    if(space<(vault?.976:1.073))continue
    const h=Math.min(.774,space-.746)
    const b=.162+.414*(space-.746-h)
    result.push({x,b,h})
  }
  return result
}

function masonryLouvre(tile,w,t,white,x,y,h){
  const {q,u}=w
  tile.base.panel(q(x,.087),u,y+h+.043,.886,.07,t.paint,T.woodwork)
  tile.base.flat(q(x,.038),u,y-.104,.886,.076,t.dark,T.slab)
  tile.near.flat(q(x,.0435),u,y+h+.113,.886,.087,t.paint,T.woodwork)
  for(const edge of [x-.443,x+.443])tile.near.wall(q(edge),q(edge,.076),y-.104,h+.217,white,T.ashlar)
  for(const s of [.33,.67])tile.near.panel(q(x,.111),u,y+h*s,.649,.032,t.paint,T.woodwork)
}

function louvre(tile,w,t,v){
  const {q,u,top}=w,{x,b,h}=v,y=top+b
  const m=tile.base,n=tile.near
  for(const side of [-1,1]){
    m.panel(q(x+side*.519,.123),u,y-.036,.133,h+.08,t.pale,T.woodwork)
    m.wall(q(x+side*.585,0),q(x+side*.585,.124),y-.036,h+.08,t.dark,T.wood)
  }
  m.panel(q(x,.134),u,y-.093,1.283,.115,t.paint,T.woodwork)
  m.panel(q(x,.137),u,y+h-.015,1.297,.128,t.pale,T.woodwork)
  m.flat(q(x,.069),u,y-.092,1.283,.138,t.dark,T.wood)
  m.flat(q(x,.069),u,y+h+.113,1.297,.138,t.dark,T.wood)
  for(let j=1;j<=3;j++)n.panel(q(x,.111),u,y+j*h*.25,.921,.034,t.paint,T.woodwork)
  if(!t.plain){
    const p=(a,k)=>at(q(x+a,.141),y+h+k)
    n.tri(p(-.598,.113),p(.598,.113),p(0,.209),t.paint,T.woodwork)
  }
}

// Share the bent edges and attic grille with the distant pass. Every
// board lies beneath the measured crest and above the upper sashes.
export function sweptEnds(w,roof,a,t,top,put,face,tile){
  const depth=Math.min(w.gap*.453,a.tex===T.siding?.612:.497)
  const tin=scale(roof.finish?.colour??roof.colour,.849),white=scale(a.trim,1.021)
  const p=(x,h,z)=>at(w.q(x,z),top+h)
  const station=([x,h])=>[put(p(x,h,0),tin),put(p(x,h,depth),tin),
    put(p(x,h,depth),white),put(p(x,h-.227,depth),white)]
  const vault=roof.finish?.vault
  const runs=endBoards(w,roof),bay=upperBay(w,roof,a,runs)
  if(bay)gallery(w,a,t,roof,bay,top,put,face,tile)
  for(const run of runs){
    let prior=station(run[0])
    for(let i=1;i<run.length;i++){
      const next=station(run[i]),[x,h]=run[i-1],[z,k]=run[i],span=Math.hypot(z-x,k-h)
      face(prior[0],next[0],next[1],prior[1],tin,T.seam,span*.43,depth*.43)
      face(prior[3],next[3],next[2],prior[2],white,T.woodwork,span*.43,.114)
      prior=next
      if(!tile)continue
      const {base:m,near:n}=tile
      m.quad(p(x,h-.227,0),p(x,h-.227,depth),p(z,k-.227,depth),p(z,k-.227,0),t.dark,T.wood,span*.43,.153)
      const band=(mesh,b,r,d,c,skin,width)=>mesh.quad(p(x,h-b,d),p(z,k-b,d),p(z,k-r,d),p(x,h-r,d),c,skin,width,1)
      band(m,.355,.227,depth,t.paint,t.plain?T.woodwork:T.lace,Math.ceil(span/.258))
      band(n,.091,.037,depth+.018,t.paint,T.woodwork,span*.36)
    }
    if(tile)for(const [x,h] of [run[0],run.at(-1)])
      tile.base.wall(w.q(x),w.q(x,depth),top+h-.227,.227,t.dark,T.wood)
    for(const vent of vents(run,vault)){
      const {x,b,h}=vent,half=vault?.322:.472
      if(vault){
        const stone=(dx,r)=>put(p(x+dx,b+r,.076),white)
        face(stone(-.443,-.104),stone(.443,-.104),stone(.443,h+.113),stone(-.443,h+.113),white,T.ashlar,1,1)
        if(tile)masonryLouvre(tile,w,t,white,x,top+b,h)
      }
      const point=(dx,r)=>put(p(x+dx,b+r,.097),0x344446)
      face(point(-half,0),point(half,0),point(half,h),point(-half,h),0x344446,T.louver,1,1)
      if(tile&&!vault)louvre(tile,w,t,vent)
    }
  }
}
