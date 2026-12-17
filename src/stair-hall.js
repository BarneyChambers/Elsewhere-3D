import {turningFlight} from './stair-turn.js'
import {stairNiche} from '../Elsewhere/src/stair-concepts.js'
import {stoneRecess} from './stair-casework.js'
import {random,scale} from './geo.js'
import {span,T} from './mesh.js'
import {fittingFrame,potPlant,books} from './fitting-tools.js'
import {framedPrint} from './interior-art.js'
import {braceFrame,flightList,onStair} from './stair-frame.js'
import {guardLevel} from './stair-rails.js'
import {stairCheek,wallSide} from './stair-timber.js'

function picture(g,x,z,b,w,h,c,r){
  const {box,face,q,u,y,m}=g
  box(x,z,b,w,h,.034,c.handle,T.banister,0,true)
  face(x,z+.019,b+.022,w-.044,h-.044,0xf5f1df)
  framedPrint(m,q(x,z+.022),u,y+b+.072,w-.144,h-.144,{ink:c.accent,spot:0xd98b5d},r,'traveller')
}

// A shallow entrance recess under the return. The depth is taken out
// of the unused headroom below the last two treads. No casework projects
// into the route to the lower flight.
export function underReturn(m,s,y,c,state,active){
  const {half:w,rise:h,gap=0,abut,run:r}=s
  const left=abut.left?abut.left-.026:.043
  const span=w+left-gap-.058
  const pos=onStair(s,.486,-w-left+span/2)
  const g=fittingFrame(m,{p:pos,u:s.v},y)
  const {box,face}=g
  const trim=c.enamel,d=s.design,rand=random(d.seed)
  const fit=span>1.061&&h>=3.04
  // Continue the wall right up to the exterior. Include skirting, the
  // ceiling reveal, a narrow jamb and the underside of the stair.
  const top=h-.477
  box(0,-.071,0,span,.043+top,.134,c.under,T.limewash)
  box(0,.009,0,span,.131,.028,trim)
  box(0,.014,.122,span,.021,.035,trim)
  const k=span/2-.044
  for(const X of [-k,k]){
    box(X,.204,0,.089,top,.559,c.under,T.limewash)
    box(X,.431,.008,.118,.122,.126,trim)
  }
  box(0,.226,top-.053,span,.114,.512,c.under,T.limewash,0,true)
  const crown=Math.max(.123,Math.min(h-.174,s.ceiling+.083)-top)
  box(0,.442,top-.061,span,crown+.066,.109,c.under,T.limewash,0,true)
  box(0,.464,top-.103,span,.056,.094,c.enamel,T.solid,0,true)
  box(0,.474,top-.056,span,.019,.116,c.enamel,T.solid,0,true)
  if(!fit)return
  const width=span-.184
  // A timber console with a single shallow drawer. Stack the books
  // on the shelf and leave most of the work surface free.
  const desk=active||rand()<.76
  if(desk){
    const w=Math.min(width-.068,1.317),x=(width-w)*.243
    for(const k of [-1,1])for(const v of [.113,.417]){
      box(x+k*(w*.5-.059),v,0,.049,.762,.046,c.handle,T.banister)
    }
    box(x,.259,.146,w-.087,.029,.329,c.oak,T.banister)
    box(x,.259,.626,w-.071,.141,.337,c.handle,T.banister)
    const z=active&&state?.478:.428
    box(x,(z+.339)/2,.64,w-.143,.108,z-.339,c.oak,T.banister)
    for(const k of [-1,1])box(x+w*.244*k,z+.009,.677,.041,.024,.03,c.metal,T.metal)
    box(x,.256,.767,w,.037,.401,c.oak,T.banister,0,true)
    if(!m.coarse){
      books(g,x-.12,.27,.175,w*.47,.27,rand,true)
      potPlant(g,x-w*.287,.261,.804,.887,rand)
      if(!m.lightDetail)books(g,x+w*.256,.245,.804,w*.26,.176,rand,true)
    }
  }
  if(!m.coarse){
    const size=Math.min(.688,width*.683)
    picture(g,.01,.018,desk?1.264:1.127,size,size*1.189,c,rand)
  }
  // Close the cheek facing out of the hall through the last risers.
  const v=-gap-.024
  const z=onStair(s,.437,v),q=onStair(s,r,v)
  m.wall(z,q,y,h/2-.166,c.under,T.limewash)
}

// Only wall sides take a raking skirting board. Open edges have a
// balustrade and a solid cheek below the first flight.
export function timberShell(m,s,y,c,level){
  const {length:l,half:w,run:r,turn:b,rise:h,abut:a,design:d}=s
  const elbow=s.kind==='elbow',straight=s.kind==='straight'
  const {q,box}=fittingFrame(m,s,y),lower=h/2
  const L=elbow?w-b:-w
  const flights=flightList(s)
  const wall=(p,u,len,deep,height=h)=>{
    m.box(p,y,len,height,deep,c.under,T.limewash,u,true)
    m.box(p,y,len+.007,.112,deep+.036,c.enamel,T.solid,u)
    if(!m.coarse)m.box(p,y+.108,len+.011,.018,deep+.044,c.enamel,T.solid,u)
  }
  for(const f of flights){
    const sign=f.outer
    if(!sign)continue
    const outside=wallSide(s,f)
    if(!level&&!d.open&&!d.chest){
      if(!outside)stairCheek(m,s,f,y,c,sign)
      if(straight||elbow||!f.base&&!s.gap)stairCheek(m,s,f,y,c,-sign)
    }
    if(!outside)continue
    const gap=elbow&&f.base?a.rear:f.base?a.left:a.right
    const deep=gap?gap+.023:.123
    const midpoint=elbow&&f.base||straight?r/2:l/2
    const delta=gap?(gap-.086)/2:0
    const start=f.base&&!elbow?r-midpoint:midpoint
    wall(onStair(f,start,sign*(f.half+delta)),f.u,midpoint*2+.077,deep)
    const z=sign*(f.half-.061)
    span(m,onStair(f,0,z),onStair(f,r,z),f.v,y+f.base+.264,y+f.base+f.rise+.264,.038,.27,c.enamel,T.solid)
  }
  if(straight)return
  // Trimmer, apron and the lit landing at the back of the flight.
  const width=w-L,z=(w+L)*.5,mid=(r+l)*.5
  box(l+(a.rear?(a.rear-.087)/2:0),z,0,a.rear?a.rear+.036:.121,h,width+.107,c.under,T.limewash)
  if(s.winders)return turningFlight(m,s,y,c)
  const platform=m.n
  box(mid,z,lower-.228,l-r,.204,width,c.under,T.limewash,0,true)
  box(mid,z,lower-.027,l-r+.008,.027,width,c.oak,T.banister)
  const apron=m.n
  box(r+.022,z,lower-.249,.079,.217,width+.031,c.enamel)
  m.stairMark?.(apron,'apron')
  m.stairMark?.(platform,'landing','halfpace')
  box(l-.072,z,lower,.038,.132,width,c.enamel)
  box(l-.089,z,lower+.125,.024,.016,width,c.enamel)
  if(d.runner)m.flat(q(mid,z),s.u,y+lower+.006,(l-r)*.76,width*.86,c.textile,T.rug)
  for(const side of [L,w]){
    if(elbow&&side===L)continue
    const flight=flights[side===w?0:1]
    const sign=side<0?-1:1
    const edge=side-.048*sign
    if(wallSide(s,flight)){
      box(mid,side-.068*sign,lower,l-r,.13,.04,c.enamel)
      continue
    }
    if(!level&&!d.open){
      wall(q(mid,edge),s.u,l-r,.096,lower)
      // The cheek stops at the platform, the rail takes over above it.
    }else box(r+.046,edge,0,.094,lower,.093,c.joinery,T.banister)
    guardLevel(m,s,q(r-.022,edge),q(l-.093,edge),y+lower,c,false)
  }
  if(s.gap)guardLevel(m,s,q(r,s.gap+.036),q(r,-s.gap-.036),y+lower,c,false)
  if(!d.wayfinding&&!m.coarse&&width>2.17){
    // Do not repeat the hall art on the turn. A picture rail throws a
    // thin shadow across the stairwell below the sconce.
    box(l-.079,z,lower+.929,.059,.047,width,c.enamel,T.solid)
    box(l-.085,z,lower+.972,.067,.019,width,c.enamel,T.solid)
    const count=Math.max(3,Math.round(width/.68))
    const step=width/count
    for(let i=0;i<count;i++){
      const t=L+(i+.5)*step
      const tone=scale(c.under,.884)
      box(l-.067,t,lower+.196,.021,.682,step-.091,tone,T.limewash)
      box(l-.078,t,lower+.212,.023,.649,step-.124,c.under,T.limewash)
    }
  }
}

// Two uprights carry the stringers. Separate the diagonals on either
// face of the posts so they never pass through each other at the joint.
function trestle(m,f,x,y,c,brace){
  const {rod,box}=fittingFrame(m,f,y)
  const {top:t,offset:off,low,high,radius}=brace
  const steel=c.steel
  const finish=steel?T.metal:c.cane?T.wood:T.banister
  const color=steel?c.metal:c.cane?c.tread:c.joinery
  const span=f.half-off
  box(x,0,t-.136,.142,.104,2*span+.083,color,finish,0,true)
  for(const sign of [-1,1]){
    const z=sign*span
    if(c.cane){
      rod(x,z,.012,x,z,t,.066,color,T.wood,9,.054)
      for(const h of [.098,t-.163])rod(x,z,h,x,z,h+.053,.074,c.dark,T.cloth,9)
    }else{
      box(x,z,0,.102,t-.096,.092,color,finish)
      box(x,z,.005,.21,.019,.159,c.metal,T.metal)
      box(x,z,t-.178,.148,.043,.139,color,finish)
      if(!m.coarse)for(const k of [-1,1])rod(x+.082,z+k*.043,.023,x+.082,z+k*.043,.037,.015,c.edge,T.metal,6,.014,true)
    }
    const X=x+sign*.045
    rod(X,z,low,X,-z,high,radius,steel?c.edge:color,finish,6)
    if(!m.coarse&&steel){
      for(const h of [low,high]){
        box(x+.052,z,h-.078,.013,.157,.097,color,T.metal)
        rod(x+.054,z,h,x+.084,z,h,.024,c.edge,T.metal,6,.022,true)
      }
    }
  }
  if(steel)rod(x+.052,0,(low+high)/2,x-.053,0,(low+high)/2,.044,c.metal,T.metal,8,.044,true)
}

// The space below the last few steps is walkable. The trimmer and
// supporting wall end the bay where the remaining headroom runs out.
export function bayWall(m,s,y,c){
  const {rise:h,design:d,bay}=s
  for(const f of flightList(s)){
    if(f.base+f.rise!==h)continue
    const x=f.run-bay,p=onStair(f,x,0),w=f.half*2
    const brace=braceFrame(s)
    if(brace){
      trestle(m,f,x,y,c,brace)
      continue
    }
    const depth=d.frame==='stone'?.109:.163
    const top=h-bay*f.rise/f.run-depth
    const tone=c.steel?c.metal:d.clinic?c.pale:c.under
    const skin=c.steel?T.metal:T.limewash
    if(stairNiche(s))stoneRecess(m,s,f,p,y,top,c)
    else{
      m.box(p,y,w,top,.116,tone,skin,f.v)
      m.box(onStair(f,x+.028,0),y,w+.015,.113,.103,c.steel?c.string:c.enamel,T.solid,f.v)
      m.box(p,y+top-.143,w+.019,.214,.191,c.steel?c.metal:c.joinery,c.steel?T.metal:T.solid,f.v,true)
    }
    // A narrow reveal and deep beam mark the end of the free section.
    for(const sign of [-1,1]){
      const z=sign*(f.half-.051)
      m.box(onStair(f,x,z),y,.169,top,.106,tone,skin,f.u)
    }
    if(!d.open&&!c.timber){
      for(const sign of [-1,1]){
        const z=sign*(f.half-.024),q=onStair(f,0,z)
        m.wall(q,onStair(f,x,z),y,Math.max(.06,f.base-.162),tone,skin)
        const H=y+Math.max(.06,f.base-.162)
        const g=fittingFrame(m,f,y)
        m.tri(g.pt(0,z,H-y),g.pt(x,z,H-y),g.pt(x,z,top),tone,skin)
        m.box(onStair(f,x*.5,z),y,x,.114,.049,c.enamel,T.solid,f.u)
      }
    }
  }
}
