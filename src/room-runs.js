import {washroomFit} from '../Elsewhere/src/installation.js'
import {add,basis,clamp,dist2,dot,hash,normal,random,sub} from './geo.js'
import {item,overlap} from './interior-space.js'
import {fitKitchen} from './interior-services.js'
import {framedOpening} from './pocket-doors.js'

// Symmetric piers can have the same squared distance on opposite ends
// of a wall. Floating point noise in the street frame varies between JS
// engines. Rank at fixed precision and retain the original traversal
// order on ties. Do not round the metre coordinates or collision solids.
export const byPlacementScore=(a,b)=>Math.round(a.score*1e5)-Math.round(b.score*1e5)

// Candidate centres follow the actual wall runs, including risers, returns,
// the outward faces of completed rooms and the inner edge of a courtyard.
// Rank first, then spend exact polygon and flood checks on the best fits.
export function alongRun(site,type,size,target,options={}){
  const {wantsLight=0,height=0,zone,make,params,step=.68,gap,nearWall,solid=false}=options
  const [w,d,h]=size
  const pad=options.pad??.145
  const end=w*.5+pad,depth=d*.5+pad
  const optionsByDistance=[]
  // A long narrow wing may contain hundreds of geometric fits behind
  // a stair. A new obstacle can only shrink the reachable set. On a
  // compact retry, discard unreachable fronts before ranking candidates.
  const constrained=options.exhaustive&&site.walk()
  for(const edge of site.walls){
    const {a,u,len,cuts,inner,court}=edge
    if(len<2*end||((inner||court)&&make))continue
    if(nearWall!==undefined&&edge.wall!==nearWall)continue
    const along=add(a,normal(u),depth)
    const ideal=clamp(dot(sub(target,along),u),end,len-end)
    const span=len-2*end
    const n=Math.max(1,Math.ceil(span/step))
    const sample=x=>{
      let light=0
      for(const c of cuts){
        const open=(w+c.w)/2-Math.abs(c.x-x)
        if(open<=-.035)continue
        if(c.door||solid||height>c.b-.04)return
        light+=Math.min(c.w,Math.max(0,open))
      }
      const p=add(along,u,x)
      const score=dist2(p,target)-light*wantsLight+(court?2:0)+(inner?1:0)
      const foot={type,p,u,w,d,h}
      if(site.free(foot,gap)&&(!constrained||site.grid.approach(foot)))optionsByDistance.push({score,foot,x,edge})
    }
    sample(ideal)
    for(let i=0;i<=n;i++){
      const x=end+i*span/n
      if(Math.abs(x-ideal)>.04)sample(x)
    }
  }
  optionsByDistance.sort(byPlacementScore)
  let floods=0
  for(const {foot,x,edge} of optionsByDistance){
    if(!site.safe(foot))continue
    const {p,u}=foot
    if(make){
      const f=make(foot,x,edge)
      if(f)return f
      continue
    }
    if(params)Object.assign(foot,params)
    foot.support=edge.inner?'partition':edge.court?'court':'wall'
    if(edge.wall!=null)foot.wall=edge.wall
    const masks=edge.cuts.filter(c=>Math.abs(c.x-x)<(w+c.w)/2+.12)
    if(masks.length)foot.windows=masks.map(c=>[c.x-x-c.w/2,c.x-x+c.w/2,c.b])
    if(type==='kitchen'||type==='kitchenette'||type==='sinkUnit')fitKitchen(foot,site.room.brief)
    const f=site.commit(foot,[foot],zone?{role:zone,p,u,w,d}:null)
    if(f)return f
    if(!constrained&&++floods>=(options.attempts||8))break
  }
  return null
}

const flip=u=>[-u[0],-u[1]]
// On a continuous shopfront even a 20 cm shift can put a partition
// through glazing. Pair the solid piers between real openings, reserving
// the frame and sill on each side. Wider bays keep the original depth
// and give the room extra free floor between furniture and the doorway.
function betweenPiers(site,anchor,minimum,d,make){
  const pad=.135
  const choices=[]
  for(const edge of site.walls){
    if(edge.inner||edge.court||!edge.cuts.length||edge.len<minimum+2*pad)continue
    const {a,u,len}=edge
    const runs=[]
    let cursor=pad
    for(const c of [...edge.cuts].sort((a,b)=>a.x-b.x)){
      const left=c.x-c.w/2-.103
      if(left>cursor)runs.push([cursor,left])
      cursor=Math.max(cursor,c.x+c.w/2+.103)
    }
    if(len-pad>cursor)runs.push([cursor,len-pad])
    for(let i=0;i<runs.length;i++)for(let j=i+1;j<runs.length;j++){
      const [a0,a1]=runs[i],[b0,b1]=runs[j]
      if(b0-a1>minimum+2.35)break
      if(b1-a0<minimum)continue
      const w=clamp((b0+b1-a0-a1)/2,minimum,minimum+2.35)
      const left=clamp((a0+a1)*.5,Math.max(a0,b0-w),Math.min(a1,b1-w))
      const x=left+w/2
      if(edge.cuts.some(c=>c.door&&Math.abs(c.x-x)<(w+c.w)/2+.12))continue
      const p=add(add(a,u,x),normal(u),d/2+pad)
      const foot=item('suite',p,u,w,d,site.ceiling)
      if(site.fits(foot,.026))choices.push({foot,x,edge,score:dist2(p,anchor)+(w-minimum)*1.8})
    }
  }
  for(const {foot,x,edge} of choices.sort(byPlacementScore)){
    const result=make(foot,x,edge)
    if(result)return result
  }
  return null
}

// The partition nearest the circulation route has a real opening. The sides
// continue to the exterior lining. No invisible collider spans the threshold.
export function privateRoom(site,role,anchor,w,d,contents,kind='stud',wing){
  const t=.105,opening=framedOpening
  const piers=site.room.workplace||wing
  let attempts=0
  function make(foot,x,edge){
    const {u,p,w}=foot,q=basis(p,u),v=normal(u)
    // A window may light the room. Neither return wall may bisect it.
    if(piers&&edge.cuts.some(c=>
      Math.abs(Math.abs(x-c.x)-(w-t)/2)<(c.w+t)/2+.047))return
    if(wing){
      if(wing.daylight&&!edge.cuts.some(c=>!c.door&&Math.abs(x-c.x)+c.w/2<w/2-.094))return
      if(site.room.gallery&&!site.room.gallery.deck&&overlap(foot,site.room.gallery,.22))return
    }
    const face=d/2-t/2,split=w/2-t-opening
    const door=q(split+opening/2,face)
    const passage={p:door,u,w:1.14,d:2.23,entrance:door}
    if(!site.fits(passage))return
    if(++attempts>10)return
    const walls=[]
    const cut=(p,u,w,frame)=>{
      const f=item('partition',p,u,w,t,site.ceiling,{kind})
      if(frame)f.frame=role
      walls.push(f)
    }
    cut(q(-opening/2,face),u,w-2*t-opening,true)
    cut(q((t-w)/2,0),v,d)
    cut(q((w-t)/2,0),v,d)
    const cuts=edge.cuts.filter(c=>Math.abs(x-c.x)<(w+c.w)/2)
      .map(c=>[c.x-x-c.w/2,c.x-x+c.w/2,c.b])
    const furnished=contents(q,u,v,w,d,cuts)
    if(!furnished)return
    const zone={role,p,u,w,d,door,kind,opening,wall:edge.wall}
    const parts=furnished.concat(walls)
    if(wing){
      zone.first=site.pieces.length
      zone.last=zone.first+parts.length
      zone.wing=wing.key
      zone.glazing=cuts.length
      if(wing.unit){
        zone.unit=wing.unit
        zone.letter=wing.letter
        walls[0].letter=wing.letter
      }
      for(const f of parts)f.wing=wing.key
    }
    if(!site.commit(foot,parts,zone,passage))return
    // A new corner can anchor a bookcase, sofa or kitchen in the next
    // pass. Along +u the left wall has its outside at positive local z.
    for(const f of walls){
      const axis=f===walls[2]?flip(f.u):f.u
      const a=add(add(f.p,axis,-f.w*.5),normal(axis),t*.5)
      const sign=kind==='clinical'&&f.frame?[{x:f.w*.5,w:1.21,b:1.495,h:.412}]:[]
      site.walls.push({a,u:axis,len:f.w,inner:true,cuts:sign})
    }
    return furnished[0]
  }
  const found=alongRun(site,role,[w,d,site.ceiling],anchor,{make,wantsLight:role==='bathroom'?-6:3.9,
    step:.47,pad:.135,gap:.026})
  if(found||!piers)return found
  return betweenPiers(site,anchor,w,d,make)
}

export function bathroom(site,anchor){
  const {available,room}=site,b=room.brief,r=random(hash('wash',b.seed))
  const make=(q,u,v,w,d)=>{
    const stall=w>2.77?.89:0
    const parts=[item('bath',q(stall/2,-d/2+.42),u,w-.29-stall,.74,1.99,{group:'bathroom'})]
    if(stall){
      // Leave more than a metre of standing space before the door.
      const fit=washroomFit(b,.878,d>2.74?1.2:1.19,!!room.workplace||room.type!=='home')
      const depth=fit.kind==='bath'?1.2:1.19
      parts.push(item('shower',q(-w/2+.594,-d/2+.058+depth/2),u,.878,depth,2.25,{stack:b.seed,fit}))
    }else parts[0].shower=item('shower',q(-w/2+.1575,d/2-.686),flip(v),.846,.105,2.25,
      {levelEntry:true,fit:washroomFit(b,.846,.916),stack:b.seed,entrance:q(-w/2+.817,d/2-.686)})
    return parts
  }
  return available>85&&privateRoom(site,'bathroom',anchor,r(2.91,3.48),r(2.53,3.05),make,'tile')||
    privateRoom(site,'bathroom',anchor,r(2.19,2.55),r(2.25,2.57),make,'tile')
}

// Test alternatives beside the primary fixture before giving up its axis.
export function neighbour(site,base,type,size,extra={},gap=.058,side=1){
  if(!base)return
  const [w,d,h]=size,pt=basis(base.p,base.u)
  for(const hand of [side,-side]){
    const p=pt(hand*((base.w+w)*.5+gap),(d-base.d)*.5)
    const v=normal(base.u)
    let blocked=false
    for(const edge of site.walls){
      if(!edge.cuts.length||dot(base.u,edge.u)<.995)continue
      const delta=sub(p,edge.a),x=dot(delta,edge.u)
      if(Math.abs(dot(v,delta)-d*.5)>.31)continue
      if(edge.cuts.some(c=>(c.door||c.b<h)&&Math.abs(c.x-x)<(c.w+w)*.5+.04)){
        blocked=true
        break
      }
    }
    if(blocked)continue
    const f=site.accept(item(type,p,base.u,w,d,h,extra),null,gap*.5)
    if(f)return f
  }
}
