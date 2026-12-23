import {at,add,normal,clamp,hash,TAU,scale,rect} from './geo.js'
import {T} from './mesh.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {coveredTank,coveredTankOutline} from './russian-roof-services.js'
import {apartmentTank,apartmentTankOutline} from './chinese-roof-tanks.js'
import {terraceTank,terraceTankOutline} from './arabian-roof-tanks.js'

const rust=0x985c42,deep=0x353b3c,lead=0x526364,zinc=0x829093,ivory=0xd8be96
const factories=['stack','northlight','tank','northlight','stack','mast','northlight','tank','northlight','plant']
const storage=['northlight','tank','plant','northlight','mast','plant','tank','northlight']
const vats=[0x8d6046,0x427170,0x8c4132,0x46565c,0x987956]
export function worksPlan(f,p,u,clearance){
  const t=f.tags,h=hash(f.id+'/roofline')
  // The normal points consistently north for a north-light roof. Reversing
  // a source ring must not change which slope is made of glass.
  if(u[0]>0)u=[-u[0],-u[1]]
  const kind=t.building
  let type
  if(kind==='industrial')type=factories[h%factories.length]
  else if(kind==='warehouse')type=storage[h%storage.length]
  else if(['commercial','office','retail'].includes(kind)){
    if(h%5===1)type='mast'
    else if(h%7===2&&kind!=='retail')type='tank'
    else if(h%3===1)type='plant'
  }else if(kind==='apartments'&&+t['building:levels']>=4&&!(h%3)){
    type=h%2?'tank':'mast'
  }else if(kind==='school'&&h%2)type='mast'
  if(!type)return
  // Work inside the largest centred disk, keeping the first two metres
  // around all edges free for advertisements, parapets and their braces.
  const room=clearance-2.12
  if(room<1.69)return
  if(type==='northlight'&&room<3.95)type='plant'
  if(type==='tank'&&room<2.13)type='mast'
  const s=clamp(room/4.45,.71,1.24)
  const style=h>>>6
  const base={p,u,type,s,h,room,paint:vats[style%vats.length]}
  if(type==='tank'){
    const area=kind==='apartments'&&districtFor(t)
    if(area?.region==='zh'&&['gardens','workUnits','quay','lilong'].includes(area.district))base.chinese=area.district
    if(area?.region==='ar'&&area.form==='walkup'&&['courts','coastal','hillside'].includes(area.district))base.arabian=area.district
    const r=Math.min(2.43,room*.627)
    const neck=(2.16+(style%5)*.32)*s,barrel=r*(1.31+(h%6)*.073)
    return {...base,r,neck,barrel,apex:neck+barrel+r*.48}
  }
  if(type==='stack'){
    const r=1.11*s,apex=(10.43+style%7)*s
    return {...base,r,apex,striped:!!(h&32)}
  }
  if(type==='northlight'){
    const half=Math.min(11.3,room*.764),depth=Math.min(14.6,room*1.25)
    const count=clamp(Math.round(depth/3.26),2,5)
    return {...base,half,depth,count,apex:Math.min(2.31,depth/count*.51)+.511}
  }
  if(type==='mast')return {...base,r:.532*s,apex:(4.6+(style%6)*.747)*s}
  return {...base,s:Math.min(room/2.824,1.186),apex:1.746*Math.min(room/2.824,1.186)}
}
const local=({p,u})=>{
  const z=normal(u)
  return (x,d)=>add(add(p,u,x),z,d)
}

// One continuous curb carries all the bays. Only its outside faces are
// exposed. The roof panels and the walking surface start at its upper lip.
export const northlightEave=.486
function curb(plan,wall){
  const [a,b,c,d]=rect(plan.p,plan.u,plan.half*2,plan.depth)
  wall(b,a,deep);wall(a,d,lead);wall(d,c,deep);wall(c,b,lead)
}

// The local model and the distant atlas share every roof light's ridge,
// its high pane, eaves and end walls. Both follow the exact same axes.
function bays(plan,draw){
  const {half:w,depth,count,apex}=plan,q=local(plan)
  const span=depth/count
  for(let i=0;i<count;i++){
    const a=i*span-depth*.5,c=a+span,b=c-span*.191
    draw(q(-w,a),q(w,a),q(-w,b),q(w,b),q(-w,c),q(w,c),apex,span)
  }
}
export {bays as roofBays}
export function worksHorizon(plan,point,indices){
  if(plan.russian)return coveredTankOutline(plan,point,indices)
  if(plan.chinese)return apartmentTankOutline(plan,point,indices)
  if(plan.arabian)return terraceTankOutline(plan,point,indices)
  const {p,u,r,type,apex,paint,neck,s}=plan,q=local(plan)
  if(type==='northlight'){
    bays(plan,(a,b,l,h,c,d,y)=>{
      const i=point(a,northlightEave,lead),j=point(b,northlightEave,lead),k=point(l,y,lead),m=point(h,y,lead)
      const o=point(c,northlightEave,0x9eafb0),v=point(d,northlightEave,0x9eafb0)
      indices.push(j,i,k,j,k,m,o,v,m,o,m,k,i,o,k,v,j,m)
    })
    curb(plan,(a,b,colour)=>{
      const i=point(a,0,colour),j=point(b,0,colour),k=point(b,northlightEave,colour),m=point(a,northlightEave,colour)
      indices.push(i,j,k,i,k,m)
    })
    return
  }
  const count=type==='tank'?8:type==='stack'?6:4
  const ring=(y,radius,c)=>{
    const ps=[]
    for(let i=0;i<count;i++){
      const a=TAU*(i+.5)/count
      const x=Math.cos(a)*radius,z=Math.sin(a)*radius
      ps.push(point(type==='plant'?q(x*2.387,z*1.49):add(add(p,u,x),normal(u),z),y,c))
    }
    return ps
  }
  let last
  const level=(y,r,c)=>{
    const next=ring(y,r,c)
    if(last)for(let i=0;i<count;i++){
      const j=(i+1)%count
      indices.push(last[i],last[j],next[j],last[i],next[j],next[i])
    }
    last=next
  }
  if(type==='stack'){
    level(0,r,rust);level(apex*.654,r*.721,rust)
    level(apex*.816,r*.678,plan.striped?ivory:rust)
    level(apex,r*.612,rust)
  }else if(type==='tank'){
    level(0,.31,deep);level(neck-.2,.31,deep);level(neck,r*1.12,deep)
    level(neck+.12,r,paint);level(apex-r*.48,r,paint)
    level(apex-r*.41,r*1.07,lead)
  }else if(type==='mast'){
    level(0,r,lead);level(apex-.24,.069,deep)
  }else{
    level(0,s,lead);level(apex,s,zinc)
  }
  const tip=point(p,apex,type==='stack'?deep:lead)
  for(let i=0;i<count;i++)indices.push(last[i],last[(i+1)%count],tip)
}
function tank(tile,t,y){
  const {p,u,r,paint,neck,barrel,h}=t,m=tile.base,n=tile.near,q=local(t)
  const deck=y+neck,roof=deck+barrel
  const w=r*.681
  for(const x of [-w,w])for(const z of [-w,w]){
    m.box(q(x,z),y,.183,neck,.183,deep,T.metal,u)
    m.beam(at(q(x,z),y+.136),at(q(-x,z),deck-.14),.065,lead,T.metal,4)
    m.beam(at(q(x,z),y+.136),at(q(x,-z),deck-.14),.063,lead,T.metal,4)
    n.box(q(x,z),y,.412,.31,.412,0x888374,T.concrete,u)
  }
  m.pole(p,y,neck,.164,0x67463c,T.rust,8)
  m.pole(p,deck-.179,.21,r*1.164,deep,T.rust,14)
  m.pole(p,deck,barrel,r,paint,h%3===0?T.wood:T.rust,16)
  for(const k of [.021,.205,.751,.963])m.pole(p,deck+k*barrel,.079,r+.034,deep,T.metal,16,r+.034,false)
  if(h&2){
    m.pole(p,deck+barrel*.432,.321,r+.013,ivory,T.seam,16,r+.013,false)
    n.pole(p,deck+barrel*.432+.327,.076,r+.024,0x983525,T.metal,16,r+.024,false)
  }
  m.pole(p,roof-.023,r*.48+.023,r*1.097,lead,T.seam,16,.098)
  const last=roof-.16
  for(const x of [-.227,.227])n.pole(q(x,-r*1.19),y,last-y,.045,zinc,T.metal,5)
  for(let a=y+.16;a<last;a+=.321)n.box(q(0,-r*1.192),a,.486,.041,.049,lead,T.metal,u)
  for(const j of [.134,.801]){
    const low=deck+j*barrel
    for(const x of [-.227,.227])n.beam(at(q(x,-r*1.19),low),at(q(x,-r*.96),low),.03,lead,T.metal,4)
  }
}
function stack(tile,t,y){
  const {p,r,apex,striped,paint,h}=t,m=tile.base,n=tile.near
  const colour=h%3?rust:scale(paint,1.083)
  const width=a=>r*(1-.389*a)
  const section=(a,b,colour)=>m.pole(p,y+a*apex,(b-a)*apex,width(a),colour,T.brick,14,width(b),false)
  section(0,.62,colour)
  section(.62,.742,striped?ivory:colour)
  section(.742,.855,colour)
  section(.855,.945,striped?ivory:colour)
  section(.945,1,0x5a3a32)
  for(const a of [.112,.483,.617,.743,.948]){
    m.pole(p,y+a*apex,.105,width(a)+.057,deep,T.metal,14,width(a)+.049,false)
  }
  m.pole(p,y+apex-.262,.262,width(1)+.11,0x6e4b3e,T.brick,14)
  m.pole(p,y+apex+.001,.012,width(1)-.082,0x121515,T.dark,14)
  for(let i=0;i<7;i++){
    const z=.06+i*.134
    n.pole(p,y+z*apex,.041,width(z)+.024,lead,T.metal,14,width(z)+.022,false)
  }
  tile.outlets.push({p,y:y+apex,phase:h%397*.012,diameter:r*1.24})
}
function northlight(tile,t,y){
  const {u,half}=t,m=tile.base,n=tile.near
  bays(t,(a,b,l,h,c,d,height,span)=>{
    const top=y+height,eave=y+northlightEave,L=at(l,top),H=at(h,top)
    m.quad(at(b,eave),at(a,eave),L,H,lead,T.seam,half*.71,span*.41)
    m.quad(at(c,eave),at(d,eave),H,L,0x4d6975,T.glass,half*.72,1)
    m.tri(at(a,eave),at(c,eave),L,0x989287,T.seam,span*.4,.84)
    m.tri(at(d,eave),at(b,eave),H,0x989287,T.seam,span*.4,.84)
    m.beam(L,H,.089,zinc,T.metal,4)
    n.beam(at(c,eave),at(d,eave),.068,deep,T.metal,4)
    const count=Math.ceil(half*1.25)
    for(let i=0;i<=count;i++){
      const x=2*half*i/count
      n.beam(at(add(c,u,x),eave),at(add(l,u,x),top),.042,zinc,T.metal,4)
    }
  })
  curb(t,(a,b,colour)=>m.wall(a,b,y,northlightEave,colour,T.slab))
}
function antenna(tile,t,y){
  const {r,apex,u,p}=t,q=local(t),m=tile.base,n=tile.near
  const top=y+apex
  m.pole(p,y,apex,.093,lead,T.metal,6,.052)
  const feet=[q(-r,-r*.68),q(r,-r*.68),q(0,r)]
  for(const a of feet)m.beam(at(a,y),at(p,top-.86),.06,deep,T.metal,4,.036)
  for(let j=0;j<5;j++){
    const k=top-.344-j*.463,w=1.39-.19*j
    const arm=a=>at(add(p,u,a*w),k)
    m.beam(arm(-1),arm(1),.044,zinc,T.metal,4)
    for(const x of [-w,w])n.pole(add(p,u,x),k-.209,.418,.028,ivory,T.metal,4)
  }
  m.pole(p,top-.209,.209,.113,0xd95734,T.red,6)
  const x=q(.7,.61)
  m.box(x,y,1.051,1.32,.714,0x627074,T.seam,u)
  n.panel(add(x,normal(u),.36),u,y+.16,.82,.52,deep,T.louver)
}
function plant(tile,t,y){
  const {u,p,s}=t,m=tile.base,n=tile.near,q=local(t)
  m.box(p,y,s*3.39,s*1.63,s*2.11,0x81877f,T.seam,u)
  m.box(p,y+1.594*s,s*3.61,.151*s,s*2.31,lead,T.metal,u)
  for(const a of [-1,1]){
    m.panel(q(0,a*1.066*s),u,y+.413*s,2.84*s,.813*s,deep,T.louver,2,1)
    const b=q(a*.868*s,0)
    n.pole(b,y+1.741*s,.054,.68*s,zinc,T.metal,10)
    n.pole(b,y+1.785*s,.029,.579*s,deep,T.metal,10)
    for(let j=-3;j<=3;j++)n.box(add(b,normal(u),j*.141*s),y+1.817*s,(1.191-.044*j*j)*s,.026,.032,zinc,T.metal,u)
  }
}
// A roof large enough to walk has a hatch, steel conduit and different
// extraction gear. Keep corners inside the same clear disk as the tower.
function serviceDeck(tile,t,y,reserve){
  const {u,h,room,type}=t
  const m=tile.base,n=tile.near,q=local(t)
  if(type==='northlight'||room<6.2)return
  const s=h&128?1:-1,x=Math.min(room-1.52,13.84)
  const lift=q(-s*x,-1.24)
  reserve?.(lift,u,1.891,2.151)
  m.box(lift,y,1.891,.253,2.151,deep,T.rust,u)
  m.box(lift,y+.232,1.742,.164,1.895,0x818178,T.seam,u)
  n.box(q(-s*x,-.525),y+.393,.818,.064,.096,lead,T.metal,u)
  for(const k of [-.87,.87]){
    n.pole(q(-s*x+k,-1.24),y+.331,.574,.048,ivory,T.metal,5)
    n.pole(q(-s*x+k,-2.135),y+.333,.581,.048,ivory,T.metal,5)
    n.box(q(-s*x+k,-1.681),y+.887,.073,.098,.991,ivory,T.metal,u)
  }
  const vent=q(s*x,0),w=h&512?2.325:1.72
  reserve?.(vent,u,w+.189,2.389)
  m.box(vent,y,w,.985,2.267,0x80827a,T.seam,u)
  m.box(vent,y+.983,w+.189,.149,2.389,lead,T.rust,u)
  for(const j of [-1,1])m.panel(q(s*x,j*1.141),u,y+.123,w-.25,.748,deep,T.louver)
  m.pole(vent,y+1.106,.396,.637,0x666965,T.rust,8,.469)
  m.pole(vent,y+1.497,.238,.43,deep,T.louver,8)
  m.pole(vent,y+1.731,.123,.602,zinc,T.metal,8,.516)
  if(type==='stack'||type==='plant'){
    const to=q(s*x*.5,0)
    reserve?.(to,u,x,1.121)
    m.box(to,y+.173,x,.764,1.087,zinc,T.seam,u,true)
    for(let k=2;k<x-1.29;k+=1.526)n.box(q(s*k,0),y+.139,.092,.823,1.121,lead,T.metal,u)
  }else{
    for(const k of [-.288,.288]){
      m.box(q(s*x*.5,k),y+.119,x,.21,.215,k>0?zinc:rust,T.rust,u,true)
      for(let i=1.07;i<x-1.112;i+=1.5)n.box(q(s*i,k),y,.116,.369,.311,lead,T.metal,u)
    }
  }
  if(room<8.7)return
  // Frosted skylights in groups of two or three. A rim covers the
  // opening, so rooms below can still share their original ceilings.
  const z=Math.min(room*.637,9.726),count=h&256?3:2
  for(let i=0;i<count;i++){
    const a=(i-(count-1)*.5)*3.86,foot=q(a,z*s)
    reserve?.(foot,u,3.184,1.719)
    m.box(foot,y,3.184,.261,1.719,lead,T.metal,u)
    m.box(foot,y+.251,2.984,.169,1.568,0x7fa3a5,T.glass,u)
    for(const k of [-1.465,-.486,.486,1.465])n.box(q(a+k,z*s),y+.252,.078,.192,1.604,zinc,T.metal,u)
  }
}
const model={tank,stack,northlight,mast:antenna,plant}
export function worksRoof(tile,t,y,reserve){
  if(!t)return
  serviceDeck(tile,t,y,reserve)
  if(t.russian)return coveredTank(tile,t,y)
  if(t.chinese)return apartmentTank(tile,t,y)
  if(t.arabian)return terraceTank(tile,t,y)
  model[t.type](tile,t,y)
}
