import {isBike} from './cycles/catalogue.js'
import {classics} from './classics.js'
import {clamp,dist2,right,facing,tile,SIZE} from './geo.js'
const engineNotes=[.972,1.035,.924,.874,...classics.map(v=>v.pitch)]

export const centre={gain:1,pan:0,cutoff:18000,distance:0,obstructed:false}

export function spatial(g,p,sourceY,critical=false,wallContact=false){
  if(!g?.p||!p)return centre
  const px=p[0]-g.p[0],pz=p[1]-g.p[1],horizontal=Math.hypot(px,pz)
  const height=Number.isFinite(sourceY)?sourceY-g.y-(wallContact?1.21:0):0
  const distance=Math.hypot(horizontal,height)
  if(distance<.08)return centre
  const yaw=g.camYaw,look=facing(yaw),dx=px/(horizontal||1),dz=pz/(horizontal||1)
  const behind=clamp(-dx*look[0]-dz*look[1])
  const offset=clamp((px*Math.cos(yaw)+pz*Math.sin(yaw))/Math.max(1.32,horizontal),-1,1)
  const vertical=Math.abs(height)>1.96&&Math.abs(height)>.34*horizontal
  let obstructed=false,glass=false
  // One ray in the simulation's rebased space. This covers closed doors,
  // solid walls and upper-floor slabs. Never scan the full horde for occlusion.
  if(distance>1.38&&distance<37&&g.space?.cast){
    const ear=g.y+(g.crouch?.95:1.51),source=g.y+height+1.21
    // A tap on this wall reaches the room. Only a different obstacle
    // before the last few centimetres should muffle it.
    const end=wallContact?1-.164/Math.max(1,horizontal):.998
    const panes=distance<24?[]:false
    const cut=g.space.cast(g.p,ear,p,source,.018,g.driving||undefined,false,panes)
    obstructed=cut<end
    if(!obstructed&&panes)glass=panes.some(h=>h.t<end&&!g.brokenPanes?.[h.id])
  }
  const cab=!!g.driving&&!isBike(g.vehicles?.[g.driving])&&distance>1.28
  let cutoff=17200/(1+.054*Math.max(0,distance-3)+2.2*behind)
  if(cab)cutoff=Math.min(cutoff,2380)
  if(vertical)cutoff=Math.min(cutoff,height>0?2870:1540)
  if(obstructed)cutoff=Math.min(cutoff,vertical?785:1190)
  if(glass)cutoff=Math.min(cutoff,2680)
  if(critical)cutoff=Math.max(cutoff,2540)
  const attenuation=1/(1+Math.max(0,distance-1.7)*.174)
  const gain=attenuation*(obstructed?(critical?.76:.376):glass?.674:1)*(cab?.67:1)*(1-.108*behind)
  return {distance,obstructed:obstructed||glass,pan:offset*(obstructed?.48:.857),cutoff,gain}
}

// A distant bell and a bird need stable direction as the camera turns,
// without per-voice collision rays or the falloff of arm's-length foley.
export function distant(g,p){
  const dx=p[0]-g.p[0],dz=p[1]-g.p[1],distance=Math.hypot(dx,dz)
  const pan=(dx*Math.cos(g.camYaw)+dz*Math.sin(g.camYaw))/Math.max(3,distance)
  const cover=g.room?.32:g.driving&&!isBike(g.vehicles?.[g.driving])?.42:1
  return {distance,pan:pan*.80,cutoff:cover<1?2010:14200/(1+distance*.019),
    gain:cover/(1+.019*Math.max(0,distance-12)),obstructed:cover<1}
}

// Pick an audible representative on each flank, and a separate closest
// moving actor for ground contact. At most three actors acquire voices,
// regardless of whether 6 or 250 are pursuing.
export function closestThreats(g){
  let left,rightActor,moving,leftD=30**2,rightD=30**2,moveD=16**2,count=0
  let closest,near=Infinity,within=0,dx=0,dz=0
  const axis=right(g.camYaw)
  for(const z of g.enemies||[]){
    if(z.hp<=0||!(z.alert>0||z.attack>0))continue
    const distance=dist2(g.p,z.p)
    if(distance>=54**2)continue
    if(distance<near){closest=z;near=distance}
    within++
    const x=z.p[0]-g.p[0],v=z.p[1]-g.p[1]
    dx+=x/(distance+16);dz+=v/(distance+16)
    if(distance>=30**2)continue
    count++
    if(z.speed>.64&&distance<moveD){moving=z;moveD=distance}
    if(axis[0]*x+axis[1]*v<0){
      if(distance<leftD){left=z;leftD=distance}
    }else if(distance<rightD){rightActor=z;rightD=distance}
  }
  const pan=(axis[0]*dx+axis[1]*dz)/Math.max(Math.hypot(dx,dz),within*.03,.05)
  return {left,right:rightActor,moving,count,within,closest,distance:Math.sqrt(near),pan}
}

// Probe a small compass rose only when the streaming tile has a shoreline.
// Cardinal probes plus diagonals avoid swapping channels at road crossings.
export function shore(g){
  if(g.swimming)return {p:g.p,gain:1}
  if(!g.space?.get)return null
  const local=g.space.get(g.p)
  if(!local?.shore){
    // Water can be just over a 128 m stream boundary. Restrict the extra
    // probes to tiles within earshot of that boundary.
    let nearby=false
    for(let i=tile(g.p[0]-20);i<=tile(g.p[0]+20);i++)
      for(let j=tile(g.p[1]-20);j<=tile(g.p[1]+20);j++)
        if(g.space.get([i*SIZE,j*SIZE])?.shore)nearby=true
    if(!nearby)return null
  }
  for(const range of [3.1,9.3,19.8]){
    let dx=0,dz=0,count=0
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,x=Math.cos(a)*range,z=Math.sin(a)*range
      if(g.space.water([g.p[0]+x,g.p[1]+z])){count++;dx+=x;dz+=z}
    }
    if(count)return {p:[g.p[0]+dx/count,g.p[1]+dz/count],gain:1/(1+range*.093)}
  }
  return null
}

export function hearth(g){
  let best=17**2,fire=null
  for(const f of g.structures||[]){
    if(f.type!=='fire'||f.until<=g.clock)continue
    const d=dist2(g.p,f.p)
    if(d<best){best=d;fire=f}
  }
  return fire
}

export function drivingMix(car,acceleration=0){
  if(!car)return null
  const lateral=car.lateral||0,speed=Math.hypot(car.v||0,lateral)
  const running=!car.tumble&&car.hp>0&&car.fuel>0
  if(!running&&speed<.21)return null
  const reverse=car.gear===-1||car.v<-.03
  const clutch=clamp((car.shift||0)/.114)
  const load=clamp(car.load??Math.max(0,acceleration)/8)*(1-.68*clutch)
  // Older saves can appear before the first powertrain tick. Use this
  // estimate only until the simulation supplies the tachometer reading.
  const band=reverse?1:speed<5.2?1:speed<10.4?2:3
  const estimated=1080+speed*[0,249,161,123][band]+load*183
  const rpm=clamp(car.rpm||estimated,690,7400)
  const character=(engineNotes[car.model]||1)*(reverse?1.047:1)
  const cross=clamp((rpm-1120)/1510)
  const moving=clamp(speed/18),tone=clamp(rpm/6200)
  const material=Object.hasOwn(surfaces,car.surface)?surfaces[car.surface]:surfaces.asphalt
  const [family,volume,pitch,lowpass,rubber]=material
  const measured=Number.isFinite(car.slip)||Number.isFinite(car.skid)
  const slip=measured?Math.max(car.slip||0,car.skid||0,Math.abs(lateral)*.072):
    car.brake||Math.abs(car.steer)>.86?.804:0
  const slide=car.airborne||car.tumble?0:Math.max(car.burnout||0,clamp(Math.max(slip,car.handbrake?.65:0)-.084)*clamp((speed-2.8)/4.4))
  return {speed,running,rpm,load,rate:clamp(rpm/1290*character,.56,2.714),highRate:clamp(rpm/2400*character,.46,3.112),
    motor:(.208+.064*load)*Math.sqrt(1-cross),drive:(.128+.133*load+.067*tone)*Math.sqrt(cross),
    cutoff:917+tone*1338+load*1036+(reverse?247:0),family,road:car.airborne||car.tumble?0:.178*clamp(speed/12)**.714*volume,
    roadRate:(.714+.6*moving)*pitch,roadCut:lowpass*(.69+.31*moving),squeal:slide*rubber*.24,
    skid:slide>.127,slide,pan:clamp(lateral*.043,-.45,.45)}
}

// Contact recording, level, playback speed, filter cutoff and tyre bite.
const surfaces={
  asphalt:['tyre',1,1,3970,1], gravel:['gravel',1.22,1.12,6210,.23],
  grass:['gravel',.88,.81,1230,.106], snow:['gravel',.813,.766,1890,.238],
  sand:['gravel',.94,.96,2290,.114], mud:['gravel',1.03,.746,2680,.144]
}

// Three nearby motors are enough to locate passing traffic. Keep each
// voice with its own car as their distance order changes on the street.
export function trafficMix(g){
  if(!g.traffic?.cars?.size||g.flight||g.pilot||g.helm)return []
  const voices=[]
  for(const v of g.traffic.cars.values()){
    if(v.parked||dist2(g.p,v.p)>48**2||Math.abs(g.y-v.y)>13)continue
    const {distance:d,pan,cutoff,gain}=distant(g,v.p)
    const approach=((g.p[0]-v.p[0])*v.u[0]+(g.p[1]-v.p[1])*v.u[1])*v.v/Math.max(d,1)
    // The driver fights a faltering engine while creeping forward.
    // Modulate the existing voice, retaining road speed for Doppler.
    const rev=v.getaway&&v.signal===2?.61*Math.max(0,Math.sin(4.75*g.time))**2:0
    const moving=clamp(Math.abs(v.v)/16+rev)
    const level=gain*(.029+.095*moving)*(1-d/48)**2/(1+.053*d)
    if(level<.0025)continue
    const rate=(.68+.52*moving)*(engineNotes[v.model]||1)*clamp(339/(339-approach),.88,1.14)
    voices.push({id:v.id,pan,rate,gain:level,cutoff:Math.min(cutoff,1070+1850*moving)})
  }
  return voices.sort((a,b)=>b.gain-a.gain).slice(0,3)
}
