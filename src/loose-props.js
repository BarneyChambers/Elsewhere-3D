import {add,normal,hash,unit,dist2,dir,clamp} from './geo.js'

// Dimensions match the finished meshes in tools/scenery.mjs. The obstacle
// segments share the same instance so one impact clears all four sides.
const props={
  bin:[.71,1.17,.76,590,.63],
  box:[.84,.65,.67,1250,.73],
  rail:[2.55,1.08,.487,2180,.84],
  papers:[.637,1.103,.618,3190,1.18],
  hydrant:[.546,.963,.52,18400,1.84]
}
export const resistance=prop=>prop.fall?398:props[prop.key][3]
export const damageFactor=prop=>props[prop.key][4]
export function streetKey(d,o){
  return d.key+'/'+o.key+'/'+Math.round(o.p[0]*64).toString(36)+','+Math.round(o.p[1]*64).toString(36)
}
function disable(d,prop,g){
  if(!prop.fall){
    for(const s of d.solids)if(s.loose===prop)s.snapped=true
    return
  }
  // Remove only this settled shape. The original four sides stay disabled.
  const hit=d.solids.find(s=>s.loose===prop&&!s.snapped)
  d.solids=d.solids.filter(s=>s!==hit)
  for(const k of d.cells){
    const cell=g.space.cells.get(k),i=cell?.indexOf(hit)??-1
    if(i>=0)cell.splice(i,1)
  }
}

function obstacle(d,o){
  const f=o.fall,q=f.end
  const block={a:q,b:q,y:f.y,r:o.key==='papers'?.39:.415,h:2*f.rest,
    entity:o.contents.id,loose:o}
  d.solids.push(block)
  return block
}

export function landProps(g){
  for(const o of g.tossing){
    const f=o.fall,d=g.space.sectors.get(f.owner)
    if(!d){g.tossing.delete(o);continue}
    if(g.time-f.at<f.life)continue
    // Never materialise the solid inside an actor or moving vehicle.
    if(dist2(g.p,f.end)<.82**2||g.space.solid(f.end,f.y,.37,.62)||
       g.enemies.some(z=>z.hp>0&&dist2(z.p,f.end)<.76**2))continue
    g.space.index(d,[obstacle(d,o)])
    g.tossing.delete(o)
    g.navVersion++
  }
}

function pose(o,code,at,end,y,salt){
  const [w,h,d]=props[o.key]
  const sideways=(salt&1?1:-1)
  const yaw=dist2(end,o.p)>.21?-Math.atan2(end[1]-o.p[1],end[0]-o.p[0]):-(code&255)*Math.PI/128
  // Impact direction sets the direction of the fall. The yaw of the
  // original prop is preserved when the tumble begins.
  const spin=sideways*(.18+.7*((salt>>2)&63)/63)
  const final=o.theta+spin-yaw
  const a=Math.abs(Math.cos(final)),b=Math.abs(Math.sin(final))
  const down=o.key==='box'?Math.PI:Math.PI*.5
  const rest=(o.key==='box'?h:w*a+d*b)*.5
  const speed=(code>>8)*.25
  o.fall={yaw,down,spin,end,y,at,w,h,d,rest,
    life:clamp(.61+speed*.013,.62,1.07),hop:clamp(.17+speed*.041,.24,1.29)}
}

export function pressure(g,f){
  return clamp(Math.min(46-(g.time-f.at),(55-(g.clock-f.clock))*.84)/15)
}
export function updateLeaks(g){
  if(!g.leaks.size)return
  for(const f of g.leaks){
    const d=g.space.sectors.get(f.owner)
    const rate=pressure(g,f)
    if(!d||!rate||!d.fixtures.includes(f)){
      if(d)d.fixtures=d.fixtures.filter(t=>t!==f)
      g.leaks.delete(f)
    }else if(g.time>f.next&&dist2(g.p,f.p)<24**2&&!g.flight){
      g.sound('gush',f.p,rate*.71)
      f.next=g.time+.681
    }
  }
}

export function spill(g,d,o,id,record,now=false){
  if(!Array.isArray(record)||record.length!==6||!record.every(Number.isFinite)||o.fall&&!now)return
  const [code,x,z,y,at,clock]=record
  const end=[x,z]
  if(!Number.isInteger(code)||code<0||code>65535||dist2(o.p,end)>40**2||Math.abs(y-o.y)>12)return
  const before=o.fall
  if(!now)disable(d,o,g)
  pose(o,code,now?at:-Infinity,end,y,hash(id))
  o.fall.owner=d.key
  if(before)o.fall.from={p:before.end,y:before.y,yaw:before.yaw}
  const f=o.contents
  if(f){
    const cache=g.mission?.cache===f.id
    if(cache&&g.marker&&g.mission.cachePos&&dist2(g.marker,g.mission.cachePos)<.04)g.marker=end.slice()
    if(cache)g.mission.cachePos=end.slice()
    f.p=end;f.y=y+o.fall.rest
    g.space.vicinity.delete(d.containers)
    g.tossing.add(o)
  }
  if(o.key==='hydrant'){
    d.valves??=[]
    d.valves.push(o)
    const tap={p:o.p,y:o.y+.17,at,clock,owner:d.key,next:0,type:'water',name:'Fill bottle at broken hydrant'}
    if(pressure(g,tap)>0){
      d.fixtures.push(tap)
      g.leaks.add(tap)
    }
  }
}

// Throw light props clear of the car, prefer open ground and keep the
// result with the original instance. A load never rerolls its destination.
export function dislodge(g,d,o,code,v){
  const id=streetKey(d,o),u=dir((code&255)*Math.PI/128)
  const from=o.fall?.end||o.p,level=o.fall?.y??o.y
  const right=normal(u),carry=clamp((code>>8)*.117,1.69,6.1)
  const cross=(from[0]-v.p[0])*right[0]+(from[1]-v.p[1])*right[1]
  const side=Math.abs(cross)>.094?Math.sign(cross):(hash(id)&1?1:-1)
  const sp=g.space
  disable(d,o,g)
  let end=from,y=level
  for(const flip of [side,-side,0,side*3,-side*3]){
    const a=Math.abs(flip)===3?add([0,0],right,Math.sign(flip)):unit(add(u,right,flip*.86))
    const q=add(from,a,carry)
    const fraction=sp.cast(from,level+.48,q,level+.48,.289,v.id)
    for(let r=carry*fraction;r>.39;r-=.43){
      if(r*r<dist2(end,from))break
      const p=add(from,a,r)
      if(!sp.get(p)||sp.room(p)||sp.water(p)||dist2(p,o.p)>39**2)continue
      const ground=sp.height(p)
      if(Math.abs(ground-level)>3.8||Math.abs(ground-o.y)>11.9||sp.solid(p,ground,.43,.93,v.id))continue
      end=p;y=ground;break
    }
    if(dist2(end,from)>.47*carry*carry)break
  }
  const record=[code,end[0],end[1],y,g.time,g.clock]
  spill(g,d,o,id,record,true)
  g.breaks.set(id,record)
}
