import {bayWall,timberShell,underReturn} from './stair-hall.js'
import {T} from './mesh.js'
import {add,area,at,dist,dot,normal,scale,sub,unit} from './geo.js'
import {guardLevel,landingPost} from './stair-rails.js'
import {fittingFrame} from './fitting-tools.js'
import {lettering} from './interior-art.js'
import {flightList,onStair,pendantHeight} from './stair-frame.js'
import {sideWall} from './stair-casework.js'
import {serviceFront,returnFaces,stairChest} from './stair-storage.js'

function sign(m,s,f,y,w,n,c,up){
  const {q,u,box,face,rod}=fittingFrame(m,f,y)
  const h=Math.min(.462,w*.522),accent=s.design.clinic?0x17616a:c.accent
  box(0,0,0,w,h,.057,c.metal,T.metal,0,true)
  face(0,.031,.017,w-.034,h-.034,accent,T.enamel)
  face(-w*.432,.032,.017,.041,h-.034,0xf0ab4f,T.enamel)
  if(m.coarse)return
  const number=n<10?'0'+n:String(n)
  // At the base the number names this floor. An arrow at the turn
  // points towards the next floor and names that destination instead.
  box(0,.042,h-.038,w-.082,.012,.014,0xffe0a5,T.light)
  if(!up){
    lettering(m,q(-w*.188,.035),u,y+h*.34,w*.438,h*.32,'LEVEL')
    lettering(m,q(w*.239,.035),u,y+h*.231,w*.322,h*.638,number)
    return
  }
  lettering(m,q(-w*.183,.035),u,y+h*.163,w*.41,h*.776,number)
  lettering(m,q(w*.226,.035),u,y+h*.141,w*.371,h*.308,'UP')
  const b=h*.803,k=-h
  rod(.214*w,.044,b,.214*w,.044,b+.292*k,.015,0xf0d69b,T.enamel,5)
  for(const side of [-1,1])
    rod(.214*w,.044,b,.214*w+h*.143*side,.044,b+.141*k,.014,0xf0d69b,T.enamel,5)
}

// Centre a sconce over the half landing. The back of a tall hall can
// continue well above eye level, so measure up from the actual platform.
const sconceHeight=s=>s.rise*.5+(s.winders?.31:0)+(s.design.wayfinding?2.281:2.357)

// Position the real local light just ahead of the shade. The same anchor
// is used by the mesh and the existing six-slot interior lighting pool.
export function stairLight(s,index){
  const elbow=s.kind==='elbow',straight=s.kind==='straight',wind=s.kind==='wind'
  const x=straight?s.run*.396:wind?s.half*1.559:s.length-(s.design.wayfinding?.244:.311)
  const z=elbow?s.half-s.turn/2:0
  const p=onStair(s,x,z),cold=s.design.clinic||s.design.frame==='precast'
  const h=straight||wind?s.rise+pendantHeight(s)+.04:sconceHeight(s)-(s.design.wayfinding?0:.062)
  return {p,y:s.y+index*s.rise+h,kind:'stair',fitting:true,cold}
}

function straightLight(m,s,y,c){
  const {pole}=fittingFrame(m,s,y)
  const x=s.run*.396,h=s.rise+pendantHeight(s)+.059
  pole(x,0,s.rise+s.ceiling-.061,.062,.095,c.metal,T.metal,9)
  pole(x,0,h+.132,s.rise+s.ceiling-h-.133,.009,c.metal,T.metal,5)
  pole(x,0,h+.069,.117,.037,c.metal,T.metal,8)
  pole(x,0,h+.041,.089,.189,c.metal,T.metal,12,.047)
  pole(x,0,h-.049,.103,.101,0xffe1a4,T.light,12,.139)
  pole(x,0,h-.059,.014,.096,c.edge,T.brass,10)
}

export function landingLight(m,s,y,c,level){
  const {half:w,length:l,turn:b,design:d}=s
  const elbow=s.kind==='elbow',z=elbow?w-b/2:0
  const f={p:onStair(s,l-.069,z),u:s.v}
  const {box,pole,rod}=fittingFrame(m,f,y)
  const first=m.n
  const h=sconceHeight(s),ink=d.clinic||d.frame==='precast'?0xfff9e3:0xffc376
  // The solid wall stops at the next floor. Anchor below its cap and
  // carry the shade on a projecting upright in front of the upper guard.
  const mount=level<s.levels-2?h:Math.min(h,s.rise-.263)
  if(mount<h){
    pole(0,.025,mount-.065,h-mount+.215,.023,c.edge,T.brass,8)
    box(0,.002,mount-.121,.119,.232,.071,c.metal,T.metal)
    if(!m.coarse)for(const k of [mount-.072,mount+.047,h-.256])
      pole(0,.025,k,.034,.037,c.metal,T.metal,8)
  }
  box(0,.007,h-.186,d.wayfinding?.269:.139,.396,.074,c.metal,T.metal)
  if(d.wayfinding){
    box(0,.067,h-.135,.42,.293,.113,c.metal,T.metal,0,true)
    box(0,.127,h-.094,.356,.206,.057,ink,T.light,0,true)
    if(!m.coarse)for(const a of [-.057,0,.057])box(0,.16,h+a,.371,.009,.022,c.metal,T.metal)
  }else{
    rod(0,0,h+.174,0,.186,h+.174,.023,c.edge,T.metal,7)
    pole(0,.184,h+.095,.104,.04,c.edge,T.brass,8)
    pole(0,.184,h+.065,.053,.159,c.metal,T.metal,10,.052)
    pole(0,.184,h-.166,.233,.094,ink,T.light,10,.118)
    pole(0,.184,h-.217,.051,.063,c.metal,T.metal,10,.128)
    if(!m.coarse)for(const k of [-1,1])rod(k*.087,.246,h-.166,k*.115,.246,h+.082,.008,c.edge,T.brass,5)
  }
  m.stairMark?.(first,'wallLamp','sconce')
  if(d.wayfinding){
    sign(m,s,{p:onStair(s,l-.084,z),u:s.v},y+s.rise*.5+.624,Math.min(.721,(elbow?b:2*w)*.641),level+2,c,true)
  }
}

// Ground-level service fronts close the blind side. Beyond the last
// flight that same footprint becomes a guarded overlook.
// The slab stops 13–14 mm short of the stair. Mitre the nosing across
// that joint, including the two radial ends of the spiral. The facing and
// the timber or metal lip meet at one edge, never in the same plane.
export function landingEdge(m,hole,y,depth,c){
  const dir=Math.sign(area(hole)),n=hole.length
  const under=y-Math.min(.049,depth*.64),top=y+.0035
  const edge=c.timber?c.oak:c.solid?c.tread:c.cane?c.grip:c.edge
  const skin=c.timber?T.banister:c.solid?T.slab:c.cane?T.wood:T.metal
  const corners=hole.map((p,i)=>{
    const a=normal(unit(sub(p,hole[(i+n-1)%n])))
    const b=normal(unit(sub(hole[(i+1)%n],p)))
    const bisect=unit(add(a,b)),f=dir/Math.max(.48,dot(a,bisect))
    return {inset:add(p,bisect,f*.027),apron:add(p,bisect,-f*.042)}
  })
  for(const [i,a] of hole.entries()){
    const j=(i+1)%n,b=hole[j],A=corners[i],B=corners[j],l=dist(a,b)
    m.wall(a,b,y-depth,depth+under-y,c.string,c.solid?T.slab:c.skin)
    m.wall(A.inset,B.inset,under,top-under,edge,skin,l,top-under)
    m.quad(at(A.inset,top),at(B.inset,top),at(B.apron,top),at(A.apron,top),edge,skin,l,.069,[0,1,0])
    if(!m.coarse)m.quad(at(a,under),at(b,under),at(B.inset,under),at(A.inset,under),
      scale(edge,.64),skin,l,.027,[0,-1,0])
  }
}

export function stairLanding(m,room,c,stock){
  const {stairs:s,y,level=0}=room
  const {run:r,length:l,rise:h,half:w,turn:b,design:d}=s
  const elbow=s.kind==='elbow',straight=s.kind==='straight',fork=s.kind==='fork'
  const top=level===s.levels-1,mid=h/2
  const {q,box,flat,rod}=fittingFrame(m,s,y)
  const L=elbow?w-b:-w
  const warm=c.timber||c.cane
  const wall=d.clinic?0xdee6e1:warm?c.pale:d.frame==='steel'?0x9c5942:0xc4b59a
  const material=d.frame==='steel'?T.brick:d.clinic?T.wallTile:T.limewash
  const trim=warm?c.dark:c.metal,skin=warm?T.wood:T.metal
  const line=(x,z,X,Z)=>guardLevel(m,s,q(x,z),q(X,Z),y,c,false)
  if(!level){
    const storage=room.stairStore,state=storage&&stock?.[storage.stock]
    if(d.chest)stairChest(m,s,y,c,storage,state)
    const recess=c.timber&&!d.wayfinding&&!d.open&&!straight&&!elbow&&!fork
    if(s.bay)bayWall(m,s,y,c)
    else if(recess)underReturn(m,s,y,c,state,!!storage)
    else if(!c.timber||d.wayfinding)for(const [i,f] of returnFaces(s).entries()){
      serviceFront(m,f,y,h-.306,c,d,!d.chest&&storage?.index===i,state)
      if(d.wayfinding)sign(m,s,{p:add(f.p,normal(f.u),.073),u:f.u},y+(d.clinic?1.901:2.265),Math.min(.768,f.w-.253),1,c,false)
    }
  }
  if(level){
    // A guard belongs on a drop. Intermediate rear walls and continuous
    // wall strings already close the edge. Newels inside them can leave
    // a square of exposed plinth sticking through the finished plaster.
    if(top||d.side!=='lined'&&!s.wallLow)line(0,w,l,w)
    if(!straight){
      if(top)line(l,w,l,-w)
      if(!elbow&&(top||d.side!=='lined'&&!s.wallHigh))line(l,-w,0,-w)
    }
    if(straight)line(0,-w,l,-w)
    if(elbow){line(0,L,r,L);line(r,L,r,-w)}
    if(top){
      const corner=(x,z)=>landingPost(m,s,q(x,z),y,c)
      if(straight){
        corner(0,w);corner(0,-w)
        if(s.wallLow||!c.timber&&d.side==='lined')corner(l,w)
        if(d.frame==='folded')corner(l,-w)
      }else{
        corner(l,w)
        if(!fork)corner(0,w)
        if(elbow){corner(0,L);corner(r,L)}
        else corner(l,-w)
        if(s.wallHigh||!c.timber&&d.side==='lined'){
          corner(elbow?l:0,-w)
          if(fork)corner(0,w)
        }
      }
      if(fork)line(0,-s.split,0,s.split)
      else if(straight)line(0,-w,0,w)
      else line(0,elbow?L:-(s.gap||0),0,w)
    }
  }
  if(top)return

  if(c.timber&&s.kind!=='fork'){
    timberShell(m,s,y,c,level)
    if(!straight)landingLight(m,s,y,c,level)
    else straightLight(m,s,y,c)
    return
  }
  if(d.side==='lined'){
    for(const f of flightList(s))if(f.outer)sideWall(m,s,f,y,c)
    if(!straight){
      for(const side of (elbow?[w]:[w,-w])){
        box((r+l)/2,side,0,l-r,h,.134,wall,material)
        box((r+l)/2,side+Math.sign(side)*.079,.117,l-r,.868,.033,c.accent,d.glazed?T.riserTile:skin)
        box((r+l)/2,side+Math.sign(side)*.078,1.011,l-r,.044,.051,trim,skin)
      }
    }
  }
  if(straight)return straightLight(m,s,y,c)
  const z=(L+w)/2,width=w-L
  // The back is a physical support and a lit orientation point. Leave
  // the sides legible from the room. All trims stay inside the fit margin.
  box(l+.012,z,0,.113,h,width+.106,wall,material)
  const landing=r+(l-r)/2,platform=m.n
  box(landing,z,mid-.192,l-r,.191,width,c.string,c.solid?T.slab:c.skin,0,true)
  flat(landing,z,mid,l-r,width,c.tread,c.steel?T.treadPlate:c.skin,0,l-r,width)
  box(r+.021,z,mid-.237,.085,.187,width,trim,skin,0,true)
  if(d.runner){
    flat(landing,z,mid+.004,(l-r)*.712,width*.838,c.textile,T.rug)
  }else if(d.clinic||d.glazed){
    flat(l-.233,z,mid+.002,.152,width-.112,c.accent,d.glazed?T.riserTile:T.ceramic,0,1,Math.round(width/.16))
  }
  m.stairMark?.(platform,'landing','halfpace')
  for(const side of [L+.069,w-.069]){
    box(l-.033,side,0,.121,h,.124,trim,skin)
    if(d.side==='lined')continue
    box(r+.044,side,0,.126,mid-.087,.118,trim,skin)
    if(c.steel&&!m.coarse)rod(r+.096,side,.086,l-.086,side,mid-.206,.041,c.metal,T.metal,5)
    if(!elbow||side>z)guardLevel(m,s,q(r+.044,side),q(l-.078,side),y+mid,c,false)
  }
  if(s.gap)guardLevel(m,s,q(r,s.gap+.031),q(r,-s.gap-.031),y+mid,c,false)
  const fascia=d.glazed?T.riserTile:warm?T.wainscot:T.wallTile
  m.wall(q(l-.057,L+.043),q(l-.057,w-.043),y+mid,1.037,scale(d.glazed?c.accent:wall,.84),fascia,
    d.glazed?Math.round(width/.186):width,d.glazed?6:1)
  box(l-.067,z,mid+1.026,.054,.049,width-.098,trim,skin)
  box(l-.069,z,mid+.041,.051,.093,width-.092,trim,skin)
  if(d.side==='screen'&&!m.coarse){
    // A glazed fan of fins at the turn. Keep the long side of the
    // ascending flight open, including the first sightline from the lobby.
    for(let j=0;j<6;j++){
      const x=r+.183+(l-r-.289)*j/6
      box(x,w+.009,0,.057,h,.082,j===0?c.accent:trim,skin)
    }
    if(!elbow){
      const panes=m.panes||m
      panes.wall(q(0,-w),q(l,-w),y,h,0x9fc9d1,T.stairGlass,l,h)
      for(const x of [0,r*.51,r])box(x,-w,0,.073,h,.079,trim,skin)
    }
  }
  landingLight(m,s,y,c,level)
}
