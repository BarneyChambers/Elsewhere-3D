import {add,clamp,dist2,hash,normal,sub,unit} from './geo.js'
import {resistance,damageFactor,dislodge,spill,streetKey} from './loose-props.js'
import {buckle,landLamp,restoreLamp} from './lamp-impact.js'
import {fellTree,landTree,restoreTree,treeWork} from './tree-impact.js'
import {cargoWeight} from './items.js'

// Approximate work needed to tear one garden span free, in joules.
// For a corner hit only the effective mass at the contact resists rotation.
const work={hedge:3380,picket:5760,rail:9470}
const point=p=>Math.round(p[0]*32).toString(36)+','+Math.round(p[1]*32).toString(36)
function key(d,s){
  return d.key+'/'+point(s.a)+'/'+point(s.b)
}
function open(d,s,id,code,at,car=null){
  s.snapped=true
  const theta=(code&255)*Math.PI/128
  const entry={s,seed:hash(id),at,car,axis:unit(sub(s.b,s.a)),speed:(code>>8)*.25,out:[Math.cos(theta),Math.sin(theta)]}
  d.breakage??=[]
  d.breakage.push(entry)
}

// The tile and the endpoints survive unloading, detail changes and save
// imports. No handle to the old sector or the departing car is retained.
export function restoreBreaks(g,d){
  if(d.breakage){delete d.breakage;for(const s of d.solids)delete s.snapped}
  if(d.felled){
    for(const s of d.felled){delete s.snapped;delete s.tree.fall}
    delete d.felled
  }
  if(!g.breaks.size)return
  for(const o of d.scenery||[])if(o.mobile){
    const id=streetKey(d,o)
    if(g.breaks.has(id))spill(g,d,o,id,g.breaks.get(id))
  }
  for(const s of d.solids){
    if(s.lamp)restoreLamp(g,d,s)
    if(s.tree)restoreTree(g,d,s)
    if(!s.span)continue
    const id=key(d,s),code=g.breaks.get(id)
    if(Number.isSafeInteger(code)&&code>=0&&code<=65535)open(d,s,id,code,-Infinity)
  }
}

export function settleBreaks(g){
  for(const s of g.tipping){
    const b=s.tree?s.tree.fall:s.lamp.bend
    if(g.time<b.at+b.life)continue
    g.tipping.delete(s)
    if(!g.space.sectors.has(s.owner)||dist2(g.p,s.a)>140**2)continue
    if(s.tree)landTree(g,s,b)
    else landLamp(g,s,b)
  }
}

export function breakThrough(g,v,tune,c,speed,wx,wz){
  const s=c.span,d=g.space.sectors.get(s.owner)
  if(speed<=1.2||!d||s.snapped)return 0
  const prop=s.loose,kind=s.span?.[0],green=kind==='hedge',driver=g.driving===v.id
  const kg=tune.kg*(v.wreck?1.26:1)+(v.rack?24:0)+(driver?g.load:0)+cargoWeight(g,'boot/'+v.id)
  const inverse=1+c.arm*c.arm/tune.inertia
  const energy=s.lamp?buckle(g,d,s,v,kg,inverse,speed,[-wx,-wz]):s.tree?treeWork(s):prop?resistance(prop):work[kind]
  if(!energy)return 0
  const cost=2*energy*inverse/kg
  if(speed*speed<cost)return 0
  const code=(Math.round(Math.atan2(-wz,-wx)*128/Math.PI)&255)+(Math.round(Math.min(speed,60)*4)<<8)
  if(s.lamp)g.sound('clang',s.a,.96,v.y)
  else if(s.tree)fellTree(g,d,s,v,speed,[-wx,-wz],tune.halfWidth)
  else if(prop)dislodge(g,d,prop,code,v)
  else{
    const id=key(d,s)
    open(d,s,id,code,g.time,v.id)
    g.breaks.set(id,code)
  }
  g.navVersion++

  // Withdraw fracture work and some momentum carried away by the debris.
  // Don't project the chassis out of an obstacle that no longer exists.
  const retained=s.tree?.991-.27*s.r:s.lamp?.897:prop?1-.016*damageFactor(prop):green?.97:.979
  const impulse=(speed-Math.sqrt(speed*speed-cost)*retained)/inverse
  v.v+=impulse*c.nx
  v.lateral+=impulse*c.nz
  v.spin=clamp(v.spin+impulse*c.arm/tune.inertia,-2.86,2.86)
  const factor=s.tree?(.8+2.8*s.r)*Math.sqrt(clamp(1450/kg,.55,1.93)):s.lamp?2.06:prop?damageFactor(prop):green?.61:1
  const hit=clamp(.087+impulse*.041+speed*.004,.1,.43)*factor
  const p=add(add(v.p,v.u,c.x),normal(v.u),c.z)
  const loss=hit*(kind==='rail'?9.6:green?3.4:6.8)*(1+speed*speed/625)
  if(s.lamp||s.tree){
    if(s.tree){
      g.sound('snapFence',p,.68+hit,v.y)
      g.sound('splinter',p,.53+hit,v.y)
    }else g.sound('crash',p,.38+hit*.38,v.y)
    if(driver)g.carImpact={id:v.id,time:g.time,speed,p,y:v.y+.56,out:[wx,wz],x:c.x,z:c.z,intensity:hit,tree:!!s.tree}
  }else if(prop){
    g.sound(prop.key==='box'?'splinter':'tumbling',p,.71+hit,v.y)
    g.sound(prop.key==='hydrant'?'clang':'suspension',p,.53+hit,v.y)
  }else{
    g.sound(green?'brush':'snapFence',p,.68+hit,v.y)
    g.sound(green?'suspension':'splinter',p,.53+hit,v.y)
  }
  g.horde.hear(p,(green?16:39)+49*hit,1.1,false,v.y,null,v.id)
  if(driver){
    v.heaveSpeed=(v.heaveSpeed||0)-hit*.33
    v.pitchRate=(v.pitchRate||0)+hit*c.nx
    v.rollRate=(v.rollRate||0)-hit*c.nz
    g.jolt={time:g.time,id:v.id,intensity:hit}
    g.damageCar(loss)
    if(!v.hp)g.message('Vehicle disabled · use a repair kit',4.1)
  }else if(!v.wreck)v.hp=Math.max(0,v.hp-loss)
  return hit*(s.lamp?.72:green?.14:.35)
}
