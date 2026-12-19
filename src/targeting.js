import {isBike} from './cycles/catalogue.js'
import {add,dist,dist2,facing,normal,sub} from './geo.js'
import {doorHeight,doorSwing,openAmount} from './interaction.js'
import {shutterHeight} from './garage-space.js'
import {carSpec} from './range.js'
import {commissioned,footprint,reachPoint} from './coach/plan.js'
import {reachesShower} from './shower.js'
import {writingDepth} from './fitted-seats.js'

// The renderer supplies the actual centre ray, including the shoulder offset,
// camera collision and pitch. Before the first draw use the survivor's view.
export function interactionView(g){
  if(g.aim)return g.aim
  const [x,z]=facing(g.camYaw),c=Math.cos(g.pitch)
  return {p:g.p,y:g.y+(g.crouch?.91:1.23),axis:[x*c,-Math.sin(g.pitch),z*c]}
}

// Ray vs an upright, oriented box. Use camera-relative metres so even a
// narrow door edge is stable millions of metres from the world origin.
function boxDepth(view,p,y,u,w,h,d){
  const [x,z]=sub(view.p,p),[dx,dy,dz]=view.axis
  let near=0,far=Infinity
  const slab=(a,b,half)=>{
    if(Math.abs(b)<1e-8)return Math.abs(a)<=half
    const mid=-a/b,r=half/Math.abs(b)
    near=Math.max(near,mid-r)
    far=Math.min(far,mid+r)
    return near<=far
  }
  return slab(x*u[0]+z*u[1],dx*u[0]+dz*u[1],w*.5)&&
    slab(z*u[0]-x*u[1],dz*u[0]-dx*u[1],d*.5)&&
    slab(view.y-y-h*.5,dy,h*.5)?near:Infinity
}

// Reach restricts what the survivor can use. Only the centre ray chooses it.
// The chase camera can also intersect objects behind the survivor.
function hit(g,view,d,depth){
  if(!Number.isFinite(depth)||depth<.01)return
  const [x,,z]=view.axis
  const ahead=(view.p[0]-g.p[0]+depth*x)*x+(view.p[1]-g.p[1]+depth*z)*z
  if(ahead<-.14)return
  return {tier:0,score:depth,d}
}

export const doorScan=5.6 // 3.5 m to the swung leaf plus the widest shop door's offset
export function doorTarget(g,view,f){
  if(g.space.blocked.has(f.id)||view.hiddenDoors?.has(f)||Math.abs(f.y-g.y)>1.58)return
  const open=g.space.open.has(f.id),lift=openAmount(g,f)
  const depth=f.pocket?pocketDepth(view,f,lift):f.roller?shutterDepth(view,f,lift):swingDepth(view,f,lift)
  if(!Number.isFinite(depth))return
  const [x,dy,z]=view.axis,point=add(view.p,[x,z],depth),y=view.y+dy*depth
  const d=dist(g.p,point),rank=hit(g,view,d,depth)
  if(!rank||d>(open?3.5:2.52))return
  const eye=g.y+(g.crouch?.94:1.33)
  const own=f.pocket?f.id:f
  if(g.space.cast(view.p,view.y,point,y,.008,own)<.996||g.space.cast(g.p,eye,point,y,.012,own)<.996)return
  return rank
}
function pocketDepth(view,f,lift){
  const travel=f.travel*lift
  const p=add(f.p,f.u,-travel/2)
  return boxDepth(view,p,f.y+.022,f.u,f.w-travel,2.051,f.leaves===2?.092:.05)
}
function shutterDepth(view,f,lift){
  const y=f.y+shutterHeight*lift
  // Aim at the actual remaining curtain or at a control on either side.
  const depth=lift===1?Infinity:boxDepth(view,f.p,y,f.u,f.w,shutterHeight*(1-lift),.122)
  return Math.min(depth,boxDepth(view,f.button,f.y+.936,f.u,.311,.509,.218),
    boxDepth(view,f.inner,f.y+.936,f.out,.311,.509,.218))
}
function swingDepth(view,f,lift){
  const angle=doorSwing*lift
  const w=f.w||1.42,u=f.u||normal(f.out),a=f.a||add(f.p,u,-w*.5)
  const along=add(u.map(x=>x*Math.cos(angle)),f.out,-Math.sin(angle))
  const leaf=add(a,along,w*.5),end=add(a,along,w)
  // Test the actual rotating leaf and the two handles. Looking through
  // the empty doorway must not select it, even when pressed against a jamb.
  return Math.min(boxDepth(view,leaf,f.y,along,w+.04,doorHeight,.122),
    boxDepth(view,add(end,along,-.199),f.y+1.022,along,.216,.198,.336))
}
export function aircraftTarget(g,view,v,d){
  // The centre of a jet may be twenty metres from the boarding point.
  // Test the fuselage and undercarriage, then measure reach to the hit.
  if(dist2(v.p,g.p)>(d.length*.5+4.4)**2||Math.abs(v.y-g.y)>2.9)return
  const depth=Math.min(
    boxDepth(view,v.p,v.y+.23,v.u,d.length*.856,d.axis+d.body*.47,d.body+.18),
    boxDepth(view,add(v.p,v.u,d.length*.332),v.y,v.u,1.46,d.axis,1.09))
  if(!Number.isFinite(depth))return
  const [x,dy,z]=view.axis,p=add(view.p,[x,z],depth),y=view.y+dy*depth
  const reach=dist(g.p,p)
  if(reach>4.07||g.space.cast(g.p,g.y+1.2,p,y,.03,v.id)<.988||
    g.space.cast(view.p,view.y,p,y,.018,v.id)<.988)return
  return hit(g,view,reach,depth)
}
export function objectTarget(g,view,item,action,range){
  const p=item.p,d=dist(g.p,action==='car'?reachPoint(item,g.p):p)
  if(d>range)return
  // A platform surrounds its map point. Keep departures available while
  // standing on it, even when facing away from that point.
  if(action==='water'||action==='transit'&&d<=(item.levels?2.45:1.16))return {tier:3,score:d,d}
  const y=item.y??g.space.height(p)
  // A slumped body extends beyond its feet. The caller has already
  // checked reach, including walls and floors. Give a precise aim priority
  // and a nearby body a secondary offer when no other object is aimed at.
  if(action==='search'&&item.kind==='raider'){
    const rank=hit(g,view,d,boxDepth(view,p,y-.12,[1,0],1.01,.49,1.01))
    if(rank)return rank
    const [x,,z]=view.axis,toward=x*(p[0]-g.p[0])+z*(p[1]-g.p[1])
    if(d<=1.56||toward>d*.43)return {tier:2,score:d-.28*toward,d}
    return
  }
  if(item.type==='shower'){
    if(!reachesShower(g,item))return
    return hit(g,view,d,boxDepth(view,p,y-.593,item.u,.374,1.209,.179))
  }
  if(item.type==='switch'){
    const rank=hit(g,view,d,boxDepth(view,p,y-.137,item.u,.25,.274,.097))
    if(!rank||g.space.cast(g.p,g.y+1.2,p,y,.018)<.98)return
    return rank
  }
  if(item.type==='seat'&&item.stand){
    // Stand behind the chair, never reach through a table or a wall.
    if(dist2(item.stand,g.p)>1.15**2)return
    const desk=item.place==='desk'
    const rank=hit(g,view,d,boxDepth(view,p,item.floor+.33,normal(item.front),desk?.552:.448,desk?.763:.586,item.depth))
    if(!rank||g.space.cast(g.p,g.y+1.2,p,y,.026,item.unit)<.99)return
    return rank
  }
  const piece=g.room?.fittings?.find(f=>dist2(f.p,p)<1e-6)
  let center=p,base=y-.22,h=.48,w=.49,depth=.49,u=item.u||[1,0]
  if(piece){
    base=g.room.y;h=piece.h;w=piece.w;depth=piece.d;u=piece.u
    if(piece.type==='desk'&&piece.chair){
      const top=writingDepth(piece)
      center=add(p,normal(u),(top-depth)/2);depth=top
    }
  }else if(action==='car'&&commissioned(item)){
    const bounds=footprint(item)
    if(isBike(item)){
      // Give the narrow bars some leeway without selecting through a
      // wall or an object under the centre of the reticle.
      const point=bounds.offset?add(p,normal(u),bounds.offset):p
      const rank=hit(g,view,d,boxDepth(view,point,y,u,bounds.w+.19,Math.max(bounds.h,1.44),bounds.d+.31))
      if(rank)return rank
      const [x,,z]=view.axis,[a,b]=sub(p,g.p)
      if(d<2.76&&x*a+z*b>.57*d)return {tier:2,score:d,d}
      // The player can be standing at the fallen handlebars, well over
      // a metre from the tyre line. Keep the outer edge available as a
      // last resort after a release. Aimed objects always take priority.
      if(item.tip){
        const across=Math.abs(b*u[0]-a*u[1]+(bounds.offset||0))
        const beside=across<bounds.d*.5+.506&&Math.abs(a*u[0]+b*u[1])<bounds.w*.419
        if(beside||d<1.46&&x*a+z*b>-.18*d)return {tier:3,score:d,d}
      }
      return
    }
    base=y;h=bounds.h;w=bounds.w;depth=bounds.d
  }else if(action==='car'){
    const model=carSpec(item)
    base=y;h=model.roof;w=2*(model.halfLength||2.16);depth=model.halfWidth*2
  }else if(action==='garage'){
    base=y-1.13;h=2.1;w=.97;depth=.8
  }else if(action==='relay'){
    base=y-1;h=2.5;w=depth=1.18
  }else if(action==='partner'||action==='feed'){
    base=y;h=action==='partner'?1.8:1.2;w=depth=.65
  }else if(action==='build'&&item.w){
    base=y;h=item.h;w=item.w;depth=item.d
  }else if(item.type==='board'||item.type==='wall'){
    base=y;h=2;w=2;depth=.18
  }else if(action==='fixture'&&item.type==='seat'){
    base=item.floor??y-.5;h=1;w=.64+2*(item.span||0);depth=item.depth||.61
    if(item.front)u=normal(item.front)
  }
  // Both the centre ray and an explicit side choice must hit the object.
  // Only then trace the separate reach from the actor to the fitting.
  const rank=hit(g,view,d,boxDepth(view,center,base,u,w,h,depth))
  if(!rank)return
  if(!['car','build','search','exchange'].includes(action)&&d>.76){
    const ratio=g.space.cast(g.p,g.y+1.2,p,y+.41,.026,item.id)
    if(ratio<1-.69/d)return
  }
  return rank
}
