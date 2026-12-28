import {Vector3} from 'three'
import {tint} from '../wardrobe/tailor.js'
import {join} from './gear-trim.js'

const sides=[-1,1],rubber=0x26292b,steel=0xadafa7

// Normalise height by the spine and width by the arm sockets. Thickness
// stays in mm. A rigid insert spans the hollow at the centre of the chest
// instead of following every fold or dropping into an open jacket collar.
function pattern(b){
  const {base,span}=b.sections,cloth=b.surface
  const arm=cloth.pose.at.upperarm_l.bind.x*1000
  const y=t=>base+span*t
  function sew(x,h,z,hit,color,light){
    const i=b.pin(new Vector3(x,h+b.shift,z),b.bone('Spine'),0)
    if(hit)cloth.stitches.push([i,hit])
    b.paint(color,light)
    // The pocket fabric and binding are matte even when the enclosed
    // insert carries the armour's composite material.
    if(b.g.material==='composite')b.metal(i,.21)
    if(color===steel)b.metal(i,.49)
    return i
  }
  const bands=new Map()
  function band(t,s){
    if(bands.has(t*s))return bands.get(t*s)
    const h=y(t),extent=cloth.extent(h)
    const width=extent?Math.min(extent.hi,-extent.lo):arm
    const hits=[-.45,-.22,0,.22,.45].map(u=>cloth.hit(u*arm,h,s)).filter(Boolean)
    const depth=hits.length?Math.max(...hits.map(hit=>s*hit.depth)):124
    const row={h,width,depth}
    bands.set(t*s,row)
    return row
  }
  function pad(x,t,s,rise,color,light){
    const {h,depth}=band(t,s),hit=cloth.hit(x,h,s)
    const d=Math.max(depth-46*(x/arm)**2,s*(hit?.depth??-Infinity))
    return sew(x,h,s*(d+rise),hit,color,light)
  }
  // Turn the seam across the top using the actual highest fabric
  // intersection. The binding on both sides follows the shoulder slope.
  function arch(rear,front,c,lift){
    let last=rear
    const steps=b.count(10,9,4)
    for(let j=1;j<steps;j++){
      const row=rear.map((idx,k)=>{
        const a=b.points[idx],d=b.points[front[k]],u=j/steps
        const x=a.x+(d.x-a.x)*u,z=a.z+(d.z-a.z)*u
        const hit=cloth.crest(x,z),edge=k===0||k===rear.length-1
        const h=Math.max(a.y-b.shift,hit?.depth??y(.9)+span*.084*Math.sin(u*Math.PI))
        return sew(x,h+lift-(edge?3:0),z,hit,c,edge?.65:1.06)
      })
      join(b,last,row)
      last=row
    }
    join(b,last,front)
  }
  return {arm,y,band,sew,pad,arch}
}

function magazines(b,c,ref,width,rise){
  const n=4,edge=tint(c,1.16)
  const profile=b.close?[[.297,3,.52],[.31,30,.84],[.331,35,.95],[.43,35,.94],
    [.435,33,.48],[.441,41,.76],[.495,40,1.17],[.509,35,1.04],[.518,3,.81]]:
    [[.302,3,.68],[.325,30,.94],[.433,35,.87],[.453,40,1.15],[.518,4,.92]]
  for(const u of [-.52,0,.52]){
    let last
    for(const [t,out,light] of profile){
      const row=[]
      for(let j=0;j<=n;j++){
        const r=j/n*2-1,x=width*(u+.24*r),side=Math.abs(r)===1
        row.push(ref.pad(x,t,1,rise+(side?1:out),c,light*(side?.6:1)))
      }
      join(b,last,row)
      last=row
    }
    if(!b.close)continue
    const latch=(t,r,col)=>sides.map(s=>ref.pad(u*width+7*s,t,1,rise+r,col,1))
    const lip=latch(.427,45,rubber)
    join(b,latch(.408,42,rubber),lip)
    join(b,lip,latch(.467,44,edge))
  }
}

export function carrier(b,g){
  const heavy=g.id==='heavyPlate',c=g.color,ref=pattern(b)
  const {arm,pad,band,sew}=ref,n=b.count(10,8,6)
  const w=arm*(heavy?.843:.768),rise=heavy?27:20,rear=heavy?19:14
  b.carrierDepth=rise
  const start=heavy?.213:.258,finish=heavy?.84:.817
  const stations=b.far?[start,.35,.51,.64,.75,finish]:
    [start,start+.015,.31,.35,.39,.439,.477,.51,.552,.598,.659,.706,.75,finish-.018,finish]
  const last={},flanks={}
  for(const t of stations){
    const {width,h}=band(t,1)
    const rim=t===start||t===finish
    const half=Math.min(w,width*.94)*(1-.3*Math.max(0,(t-.69)/(finish-.69))-(rim?.035:0))
    const rows={}
    for(const s of sides){
      const row=[]
      for(let j=0;j<=n;j++){
        const u=j/n*2-1,edge=Math.abs(u)===1
        const lift=s>0?rise:rear
        row.push(pad(half*u,t,s,rim||edge?6:lift,c,edge||rim?.53:1))
      }
      join(b,last[s],row)
      rows[s]=last[s]=row
    }
    if(t<.29||t>.53)continue
    for(const s of sides){
      const end=s<0?0:n,a=rows[-1][end],d=rows[1][end]
      const row=[a],steps=b.count(8,6,4)
      for(let j=1;j<steps;j++){
        const z=b.points[a].z+(b.points[d].z-b.points[a].z)*j/steps
        const hit=b.surface.flank(z,h,s)
        row.push(sew((hit?.depth??s*width)+s*12,h,z,hit,c,t===.35||t===.477?.65:.86))
      }
      row.push(d)
      join(b,flanks[s],row)
      flanks[s]=row
    }
  }
  for(const s of sides){
    const section=b.far?[-1,0,1]:[-1,-.77,.77,1]
    const row=(t,sign,lift)=>section.map(u=>pad(arm*s*((t>.85?.596:.54)+.15*u),t,sign,
      lift-(Math.abs(u)===1?5:0),c,Math.abs(u)===1?.56:1.07))
    const rim={}
    for(const dir of sides){
      const edge=dir>0?rise:rear
      const root=row(.726,dir,edge-3),loop=row(.804,dir,edge+5)
      rim[dir]=row(.895,dir,17)
      join(b,root,loop)
      join(b,loop,rim[dir])
    }
    ref.arch(rim[-1],rim[1],c,15)
  }
  if(b.far)return
  // Raised horizontal loops roll down into dark binding at each end.
  for(const t of [.556,.616,.676]){
    const row=(v,col)=>Array.from({length:n+1},(_,j)=>pad(w*(j/n*2-1)*.83,v,1,rise+6,col,j===0||j===n?.7:1))
    join(b,row(t,tint(c,.77)),row(t+.028,tint(c,1.14)))
  }
  magazines(b,c,ref,w,rise)
}

// Both ends share the pack frame. The section over each shoulder
// deforms with the clothing, then turns upright below the arm.
export function webbing(b,c,w,at,top){
  const {arm,band,sew,pad,arch}=pattern(b)
  const over=!!b.plate,extra=over?16:0
  for(const s of sides){
    const section=b.close?[-1,-.78,0,.78,1]:[-1,-.49,.49,1]
    const tape=fn=>section.map((u,k)=>fn(u,Math.abs(u)===1,k))
    let last
    function next(row){
      join(b,last,row)
      last=row
      return row
    }
    const strap=(t,dir,u,lift,scale=1,col=c)=>tape((r,edge)=>
      pad(s*(u*arm+r*w*.48*scale),t,dir,lift-(edge?3:0),col,edge?.6:1.15))
    next(tape(u=>at(s*(91+u*w*.48),Math.min(top-29,1374),-180,c,1)))
    const rear=next(strap(.89,-1,.6,14+extra))
    const front=strap(.89,1,.6,14+extra)
    arch(rear,front,c,13+extra)
    last=front
    const lift=over?b.carrierDepth+12:11
    next(strap(.838,1,.6,lift))
    next(strap(.783,1,.585,lift))
    next(strap(.71,1,.575,lift))
    next(strap(.642,1,.587,lift))
    next(strap(.592,1,.616,lift,.93))
    if(b.close){
      next(strap(.572,1,.636,lift+4,.95,rubber))
      next(strap(.557,1,.65,lift+5,.92,rubber))
      next(strap(.548,1,.66,lift+6,.85,steel))
      next(strap(.536,1,.68,lift+4,.91,rubber))
    }
    next(strap(.516,1,.717,lift+1,.8,rubber))
    // Rotate the width gradually from horizontal to vertical at the
    // buckle. An abrupt quarter-turn pinches the webbing to a point.
    for(const [t,f,wide,turn] of [[.486,.13,13,5],[.443,.39,10,9],[.407,.66,7,12]]){
      next(tape((u,edge)=>{
        const v=t+turn*u/b.sections.span,{width,h,depth}=band(v,1)
        const x=arm*.717+(width*.957-arm*.717)*f+wide*u
        const hit=b.surface.hit(s*x,h)
        const d=Math.max(hit?.depth??-Infinity,depth-30-39*f*f)
        const lift=10+(over?b.carrierDepth:0)
        return sew(s*(x+f*lift*.72),h,d+lift*(1-.45*f)-(edge?3:0),hit,c,edge?.61:1.13)
      }))
    }
    const turn=last.map(i=>b.points[i])
    const start=(turn[0].z+turn.at(-1).z)*.5
    for(const [v,f] of [[.372,.11],[.333,.26],[.301,.44],[.27,.62],[.25,.78],[.236,.87]]){
      next(tape((u,edge,k)=>{
        const t=v+u*15/b.sections.span,{h,width}=band(t,1)
        const back=band(t,-1).depth,z=start-(start+back)*f
        const hit=b.surface.flank(z,h,s)
        const x=hit?.depth??s*width*(1-.66*(f-.45)**2)
        const across=s*x+extra+(edge?8:11)
        return sew(s*(f<.3?Math.max(across,s*turn[k].x+5):across),h,z,hit,c,edge?.66:1.1)
      }))
    }
    next(tape(u=>at(s*118,1084+u*17,-177,c,1)))
  }
}
