import {exhaustFit} from './rig.js'
import {clamp,hash,roll} from '../geo.js'

// Keep parking independent from paint or replacing a model at a pitch.
export function parkSide(v,force=false){
  const [pitch,code]=v.id.split('~')
  const identity=pitch.startsWith('explore/')?pitch+'/'+code?.split('-')[2]:pitch
  const seed=hash(identity+'/parking')
  if(!force&&roll(seed,1)>(v.basket?.21:.396))return 0
  return roll(seed,2)<.5?-1:1
}

// Light contact proxy for the same tyres, footrests, bars, handguards,
// panniers and outriggers used by the mesh. Keep rendering out of the
// physics worker. One point is [along, height, width from the centreline].
function supports(p,side,crank){
  const {kit,barX:x,barY:y,handleW:w,pedal,rr,fr,rear,front,has}=p
  const points=[
    [x,y-.019,w+.069],[x+.049,y-.01,w+.083],
    [p.crank[0]+(pedal?side*p.crankLength*Math.cos(crank):0),
      p.crank[1]-(pedal?.011+side*p.crankLength*Math.sin(crank):.021),
      p.pegZ+(pedal?.047:p.cruiser||p.step?.059:.049)],
    [rear,rr-.02,pedal?Math.max(.069,p.width*.5+.027)+(has('pegs')?.109:.015):Math.max(p.width*.5+.044,p.old||has('thin')?.082:.106)+.043],
    [front,fr-.02,Math.max(pedal?.061:.086,p.frontWidth*.5+(pedal?.027:.038))+(has('pegs')?.131:.022)]
  ]
  if(pedal&&side>0&&p.gears>1)points.push([rear-.043,rr-.168,Math.max(.067,p.width*.5+.015)+.006])
  if(p.cowl){
    const y=[.196,fr+.163,.14,.25][p.style],z=[.23,.202,.244,.223][p.style]
    points.push([front-.121,y+(p.cowl.crown-y)*.221,z*.911])
    if(has('stream')&&p.style!==1){
      const slab=p.style===2
      points.push([rear-.117,slab?.218:.333,slab?.162:.139],[rear+.113,.324,slab?.17:.147])
    }
  }
  if(p.sport&&p.style!==1){
    const w=(has('short')?.199:has('long')?.247:.225)*[1,.877,1.089,1.038][p.style]
    points.push([front-fr-.113,.164,w*.85])
    if(p.style===3)points.push([front+.017,2*fr+.086,w+.132])
  }
  if(p.form==='longtail')points.push([rear-.171,.191,.184],[rear+.442,.191,.184])
  if(p.cargoFork){
    const van=p.style===2
    for(const a of [p.head[0]+.065,Math.min(front-fr-.036,p.stem[0]-.051)]){
      points.push([a,van?.234:.257,van?.269:.259])
      if(!van)points.push([a,.257+[.416,.116,0,.321][p.style],.305])
    }
  }
  if(kit.bars==='Drop')points.push([x-.123,y-.163,w+.076])
  if(kit.mirrors==='Bar end')points.push([x+.037,y+.069,w+(pedal?.145:.16)])
  if(kit.mirrors==='Stalk')points.push([x+.037,y+.133,w+.093])
  if(kit.panniers){
    const rack=Math.max(2*rr+(p.form==='longtail'&&p.style===3&&kit.trunk?.454:.106),
      pedal?0:p.seat+(p.sport||p.offroad?.089:p.step?.017:.036))
    const h=Math.min(rack-.137,rr*2+(pedal?.021:-.033))
    for(const d of [-1,1])points.push([rear+(pedal?.039:-.022)+d*(pedal?.092:p.cruiser?.221:.156),
      h-(pedal?.146:has('skirt')?.1915:.1555),p.width*.5+(pedal?.219:.33)])
  }
  if(kit.cargo==='Roll')points.push([rear-(pedal?-.023:.071),pedal?2*rr+.134:p.seat+.052,pedal?.186:.253])
  if(kit.trunk)points.push([rear-(pedal?.039:.208),Math.max(rr*2+.105,pedal?0:p.seat+.033),pedal?.151:.234])
  if(!pedal){
    points.push([p.crank[0]+.124,p.crank[1]+.028,p.pegZ-.008])
    if(!p.race&&!p.old)points.push([p.sport||p.offroad||p.form==='road'?p.tailX:rear-rr*.56,
      p.sport||p.offroad||p.form==='road'?p.tailH-.104:rr*2,.189])
    if(has('bat')||p.form==='tour'&&p.style===3)points.push([front-.098,p.fr*2+.082,.428])
    if(has('guard')||has('adventure'))points.push([p.seatX+.32,.202,.358],[p.seatX+.176,.18,.277])
    if(has('guard')||has('mx')||has('adventure'))points.push([x+.091,y-.044,w+.099])
    if(p.unit==='flat')points.push([p.seatX+.243,.387,.354])
    if(p.step){
      points.push([rear,p.rr+.034,.245])
      if(p.form==='step')points.push([p.stem[0]+.067,.189,.179],[p.seatX+.096,.189,.179])
    }
    if(p.step||p.cruiser)for(const s of [-1,1])points.push([p.crank[0]+s*(p.step?.107:.092),
      p.crank[1]-.012,p.pegZ+.059])
    if(!p.electric&&p.unit!=='swing'&&(side>0||kit.exhaust==='Twin')){
      const {x,y,z,wide,tipX,tipY}=exhaustFit(p)
      points.push([x-.169,y-.115,z+.024],[x+.19,y-.115,z+.021])
      if(side>0||!has('slash')){
        const t=kit.exhaust==='Short'?.181:kit.exhaust==='High'?.679:.448
        points.push([tipX,tipY,z+wide],[x-.169+(tipX-x+.169)*t,y-.107+(tipY-y+.107)*t,z+wide*.864])
      }
    }
  }
  return points
}

// A wide peg is usually the first part to touch. Find the support line
// between contacts on either side of the centre of mass, allowing a tyre
// or a luggage case to take the weight as the bars come to rest.
const cache=new WeakMap()
function section(p,side,crank){
  const last=cache.get(p)
  if(last?.side===side&&last.crank===crank)return last
  const points=supports(p,side,crank)
  const cx=p.seatX*.36+p.crank[0]*.29
  const profile={side,crank}
  const offroad=p.kit.tyres==='Off road'
  // Project the tread crown, shoulder and sidewall of each lathed tyre
  // onto the support plane, including the wider off-road rubber blocks.
  const tyre=(radius,width,front)=>{
    const d=Math.max(.012,width*.5)
    const t=Math.min(p.pedal?radius*.31:radius*.42,width*(p.pedal?.96:front?.817:.681))
    return (s,r)=>Math.max(0,d*s*.482-r*t*.046,d*s*.89-r*t*.233,d*s-r*t*.423,
      offroad?Math.max(d*s*.857-r*t*.109,.004*r+d*s*.06):0)
  }
  const rearEdge=tyre(p.rr,p.width,false),frontEdge=tyre(p.fr,p.frontWidth,true)
  profile.sample=a=>{
    if(a===profile.at)return profile.pose
    const c=Math.cos(a),s=Math.sin(a)
    let slope=0,lo=-.166,hi=.166
    let h,active,shoe
    for(const pt of points)pt[3]=pt[2]*s-pt[1]*c
    for(let i=0;i<10;i++){
      h=-Infinity
      for(const pt of points){
        const gap=pt[3]-pt[0]*slope
        if(gap>h){h=gap;active=pt[0];shoe=pt}
      }
      const hardware=h
      const radial=Math.sqrt(c*c+slope*slope)
      const back=rearEdge(s,radial)+p.rr*(radial-c)-p.rear*slope
      const front=frontEdge(s,radial)+p.fr*(radial-c)-p.front*slope
      if(h<=Math.min(back,front)&&!slope){h=Math.max(front,back);shoe=null;break}
      if(back>h){h=back;active=p.rear}
      if(front>h){h=front;active=p.front}
      if(i===9){
        if(h-hardware>.012)shoe=null
        break
      }
      if(active>cx)lo=slope
      else hi=slope
      slope=(lo+hi)*.5
    }
    profile.at=a
    const pitch=Math.atan(slope)
    return profile.pose={pitch,height:h*Math.cos(pitch),load:h+cx*slope,
      along:shoe?.[0],across:shoe&&side*(shoe[1]*s+shoe[2]*c)}
  }
  cache.set(p,profile)
  return profile
}
export function tipPose(p,angle,crank=0){
  return section(p,Math.sign(angle),crank).sample(Math.abs(angle))
}
export function restAngle(p,side,crank=0){
  const profile=section(p,side,crank)
  if(profile.angle)return profile.angle
  const cg=p.pedal?.5:p.step?.407:p.offroad?.57:p.cruiser?.436:.49
  let low=Infinity,best
  for(let i=0;i<=64;i++){
    const a=1.065+i*.0075
    const {load,pitch}=profile.sample(a)
    const height=load+cg*Math.cos(a)+.48*(a-1.287)**2+1.34*pitch**2
    if(height<low){low=height;best=a}
  }
  return profile.angle=side*best
}

// The broad face of a fallen bike is off the tyre centre line. Update
// all three extents as it turns, including the space on the empty side.
export function bikeBounds(p,tip=0,crank=0){
  if(p.sidecar)return {w:p.L,d:p.w+p.left,h:p.top,offset:p.offset}
  if(!tip)return {w:p.L,d:2*p.w,h:p.top}
  const s=Math.sin(Math.abs(tip)),c=Math.cos(tip)
  const far=Math.max(p.top*s+.075*c,p.barY*s+p.w*c,p.seat*s+.21*c)
  const near=Math.max(p.width*.5+.049,p.w*c-.39*s)
  const h=tipPose(p,tip,crank).height+Math.max(p.top*c+.116*s,p.barY*c+p.w*s)
  return {w:p.L,d:near+far,h:clamp(h,.294,p.top+.179),offset:Math.sign(tip)*(far-near)/2}
}
