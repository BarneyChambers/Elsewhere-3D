import {add,basis,clamp,dist2,dot,normal,sub} from './geo.js'
import {item} from './interior-space.js'
import {fitKitchen} from './interior-services.js'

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
  optionsByDistance.sort((a,b)=>a.score-b.score)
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
// The partition nearest the circulation route has a real opening. The sides
// continue to the exterior lining. No invisible collider spans the threshold.
export function privateRoom(site,role,anchor,w,d,contents,kind='stud'){
  const t=.105,opening=1.38
  let attempts=0
  function make(foot,x,edge){
    const {u,p}=foot,q=basis(p,u),v=normal(u)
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
    const furnished=contents(q,u,v,w,d)
    const zone={role,p,u,w,d,door,kind,opening,wall:edge.wall}
    const parts=furnished.concat(walls)
    if(!site.commit(foot,parts,zone,passage))return
    // A new corner can anchor a bookcase, sofa or kitchen in the next
    // pass. Along +u the left wall has its outside at positive local z.
    for(const f of walls){
      const axis=f===walls[2]?flip(f.u):f.u
      const a=add(add(f.p,axis,-f.w*.5),normal(axis),t*.5)
      site.walls.push({a,u:axis,len:f.w,inner:true,cuts:[]})
    }
    return furnished[0]
  }
  return alongRun(site,role,[w,d,site.ceiling],anchor,{make,wantsLight:role==='bathroom'?-6:3.9,
    step:.47,pad:.135,gap:.026})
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
