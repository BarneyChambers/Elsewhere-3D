import {add,dist,dist2,facing,nearest,normal,sub} from './geo.js'
import {doorHeight,doorSwing,openAmount} from './interaction.js'
import {cars} from './car-models.js'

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

// A real surface under the reticle wins over an empty opening. Proximity
// and the old action preferences only break ties when aiming between things.
function rank(g,view,p,y,d,priority,depth,opening=false){
  const [x,z]=sub(p,view.p),dy=y-view.y,[dx,ay,dz]=view.axis
  const forward=x*dx+dy*ay+z*dz
  const ahead=(p[0]-g.p[0])*dx+(p[1]-g.p[1])*dz
  // The chase camera can see props between itself and the player's back.
  const length=Math.max(.001,Math.hypot(x,dy,z))
  if(ahead<-.19&&ahead<-.32*d||forward<-.32*length&&d>.55)return
  if(Number.isFinite(depth))return {tier:opening?1:0,score:depth,d}
  const miss=Math.sqrt(Math.max(0,2-2*forward/length))
  return {tier:2,score:miss*6+d*.26+priority*.16,d}
}

export const doorScan=5.6 // 3.5 m to the swung leaf plus the widest shop door's offset
export function doorTarget(g,view,f){
  if(g.space.blocked.has(f.id)||Math.abs(f.y-g.y)>1.58)return
  const open=g.space.open.has(f.id),angle=doorSwing*openAmount(g,f)
  const w=f.w||1.42,u=f.u||normal(f.out),a=f.a||add(f.p,u,-w*.5)
  const along=add(u.map(x=>x*Math.cos(angle)),f.out,-Math.sin(angle))
  const leaf=add(a,along,w*.5),end=add(a,along,w)
  const depth=boxDepth(view,leaf,f.y,along,w+.04,doorHeight,.16)
  const frame=open?boxDepth(view,f.p,f.y,u,w+.09,doorHeight,.14):Infinity
  const opening=!Number.isFinite(depth)&&Number.isFinite(frame)
  const closest=nearest(g.p,a,end),d=dist(g.p,closest)
  // A wide open leaf swings towards the bottom steps. Only grant extra
  // reach for a deliberate look at that leaf or its doorway.
  if(d>(open&&(opening||Number.isFinite(depth))?3.5:2.52)&&dist(g.p,f.p)>2.52)return
  const y=f.y+1.14,eye=g.y+(g.crouch?.94:1.33)
  const clear=p=>g.space.cast(g.p,eye,p,y,.015,f)>.988
  const target=opening?f.p:leaf
  if(!clear(target)&&!clear(closest))return
  return rank(g,view,target,y,d,-.6,opening?frame:depth,opening)
}

export function objectTarget(g,view,item,action,range,priority){
  const p=item.p,d=dist(g.p,p)
  if(d>range)return
  // A platform surrounds its map point. Keep departures available while
  // standing on it, even when facing away from that point.
  if(action==='water'||action==='transit'&&d<=1.16)return {tier:3,score:d,d}
  const y=item.y??g.space.height(p)
  if(!['car','build','search','exchange'].includes(action)&&d>.76){
    const ratio=g.space.cast(g.p,g.y+1.2,p,y+.41,.026,item.id)
    if(ratio<1-.69/d)return
  }
  const piece=g.room?.fittings?.find(f=>dist2(f.p,p)<1e-6)
  let base=y-.22,h=.48,w=.49,depth=.49,u=item.u||[1,0]
  if(piece){
    base=g.room.y;h=piece.h;w=piece.w;depth=piece.d;u=piece.u
  }else if(action==='car'){
    const model=cars[item.model||0]
    base=y;h=model.roof;w=4.32;depth=model.halfWidth*2
  }else if(action==='partner'||action==='feed'){
    base=y;h=action==='partner'?1.8:1.2;w=depth=.65
  }else if(item.type==='board'||item.type==='wall'){
    base=y;h=2;w=2;depth=.18
  }else if(action==='fixture'&&item.type==='seat'){
    base=item.floor??y-.5;h=1;w=.64+2*(item.span||0);depth=item.depth||.61
    if(item.front)u=normal(item.front)
  }
  return rank(g,view,p,base+h*.5,d,priority,boxDepth(view,p,base,u,w,h,depth))
}
