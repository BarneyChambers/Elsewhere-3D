import {Vector3 as V} from 'three'
import {clamp} from './geo.js'
import {disabled} from './injury.js'
import {stairHeight} from './stairs.js'
import {barrier} from './ragdoll-surfaces.js'
import {garments,presets} from './wardrobe/catalogue.js'

const radius=[.19,.193,.16,.151,.124,.136,.079,.151,.124,.136,.079,
  .136,.083,.07,.055,.136,.083,.07,.055]
const point=new V(),along=new V(),across=new V()

// Depth beyond the ribcage in the wardrobe bind frame. A courier case
// and a breathing tank both support the chest, but only when the actor
// rolls onto the pack. Read the stable preset once, never build clothing
// or persist another copy of the outfit in a knockdown record.
const cases={daypack:.202,fieldPack:.229,assaultPack:.242,bedroll:.179,parachute:.181,
  courierBox:.423,eodPack:.379,lifeSupport:.394,powerPack:.328,ammoFrame:.327,scbaPack:.274,
  rebreather:.237,deconPack:.309,rucksack:.304,sashimono:0,bunnyTail:0,devilTail:0,catTail:0,
  featherWings:0,dinoTail:0}
// Fitted shoulder breadth of the four crowd rigs, in library order.
const breadth=[1,.924,1.053,1.021]
const kit=[]
function outerwear(attire){
  const id=attire&1023
  if(kit[id])return kit[id]
  let pack=0,chest=0,helmet=0,box=false
  for(const item of presets.find(p=>p.id===id)?.items||[]){
    const slot=garments[item].slot
    if(slot==='backpack')pack=cases[item]??.284
    if(item==='courierBox')box=true
    if(slot==='chestArmour')chest=item==='heavyPlate'||item==='poweredChest'?.081:.044
    if(slot==='helmet')helmet=.047
    if(item==='eodSuit')chest=.125
    if(item==='fireJacket')chest=.053
  }
  return kit[id]={pack,chest,helmet,box}
}

export function fitContacts(body,z){
  body.radii=radius.map(r=>r*z.scale)
  body.broad=z.model%4===3
  body.kit=outerwear(z.attire)
  body.pack=body.kit.pack*(breadth[(z.model-1)%4]||1)
  body.grade=1
  body.normal=new V(0,1,0)
  if(body.broad)body.radii[2]=.176*z.scale
  body.support=body.radii.slice()
  body.support[2]+=z.scale*body.kit.helmet
  // Outerwear extends farther forward and backward than the leg joints.
  // Give the moving shell clearance without floating above the pavement.
  body.shell=body.radii.map((r,i)=>r+(i===0||i===1||i===3||i===7?.052:.013))
}

export function groundGrade(body,space,position){
  const {normal,stairs:s,sample:q}=body
  normal.set(0,1,0)
  if(body.stairs&&body.pack){
    // On a flight the box may bridge two or three steps. Measure
    // its orientation against the flight but resolve the actual lips.
    const p=body.joints[1],y=body.origin.y
    q[0]=p.x-.22;q[1]=p.z
    const a=stairHeight(s,q,y)
    q[0]=p.x+.22
    const x=(a-stairHeight(s,q,y))/.44
    q[0]=p.x;q[1]=p.z-.22
    const b=stairHeight(s,q,y)
    q[1]=p.z+.22
    const z0=(b-stairHeight(s,q,y))/.44
    if(x*x+z0*z0<1.1)normal.set(x,1,z0).normalize()
  }else if(!body.indoor&&!body.raised){
    // Project a round contact onto the local grade. Merely adding
    // the radius vertically leaves the uphill side under the road.
    const h=space.height(position)
    q[0]=position[0]+.45;q[1]=position[1]
    const x=(h-space.height(q))/.45
    q[0]=position[0];q[1]=position[1]+.45
    const z0=(h-space.height(q))/.45
    if(x*x+z0*z0<.64)normal.set(x,1,z0).normalize()
  }
  const grade=s?1:1/normal.y
  if(body.grade===grade)return
  body.grade=grade
  for(let i=0;i<body.radii.length;i++)body.support[i]=body.radii[i]*grade
  body.support[2]+=body.scale*body.kit.helmet*grade
}

export function fittedSupport(body){
  const {scale,normal,broad,kit,joints,support}=body
  // Project the load-bearing side onto the local ground plane. A
  // rigid case catches a corner before the spine lies fully flat.
  const unit=scale*body.grade
  const axis=along.subVectors(joints[1],joints[0]).normalize()
  const face=across.subVectors(joints[3],joints[7]).cross(axis).normalize().dot(normal)
  const prone=clamp(-face*1.22),back=clamp(face*1.19)
  const flat=clamp((1-Math.abs(axis.dot(normal)))*1.34)
  const pack=body.pack*clamp(face*1.42)
  support[0]=unit*(radius[0]+prone*(.042+kit.chest*.58)+pack*.78)
  support[1]=unit*(radius[1]+prone*(kit.chest+(broad?.036:0))+pack)
  support[5]=support[9]=unit*(radius[5]+flat*.012+back*(broad?.036:.019))
  support[6]=support[10]=unit*(radius[6]+flat*(broad?.036:.024)+back*.008)
  support[13]=support[17]=unit*(radius[13]+flat*.012)
  support[14]=support[18]=unit*(radius[14]+flat*.009)
  return pack
}

// The pack follows the pelvis as the body rolls against a kerb, a
// wall or a planter. Sweep to its back from the torso side. The straps
// give first when a vehicle leaves no room for the full depth.
function bracePack(p,before,walls,r,front,depth,step){
  const q=point.copy(p).addScaledVector(front,-depth)
  const start=along.set(before.x,q.y,before.z)
  let hit=0
  for(const wall of walls)if(q.y<wall.y+wall.h)hit|=barrier(q,start,r,wall)
  if(!hit)return
  q.addScaledVector(front,depth).sub(p)
  p.addScaledVector(q,Math.min(.48,step/(q.length()||1)))
}

// A side-on courier can catch a corner on a windscreen while the
// centre of the case is clear. Follow the same belt and shoulder frame
// as the skinned mount. Only slow loads on a stationary hull need this.
const side=new V(),back=new V(),corner=new V()
function caseSupport(body,car,fraction,dt,iterations){
  const {joints:a,velocity,previous,ground,scale}=body
  if(body.gettingUp||body.slideOff||a[1].y<=car.origin.y+.52||
    velocity[1].lengthSq()>=1.2||velocity[0].lengthSq()>=1.2)return -Infinity
  const axis=along.subVectors(a[1],a[0]).normalize()
  side.subVectors(a[3],a[7]).normalize().lerp(across.subVectors(a[11],a[15]).normalize(),.58)
  back.crossVectors(axis,side).normalize()
  side.crossVectors(back,axis).normalize()
  const lean=side.dot(car.up)
  if(Math.abs(lean)<.6)return -Infinity
  // The lower rail projects farther back than the upper lid. Measure
  // each against the actual panel, ignoring nearly vertical doors.
  const sign=Math.sign(lean),depth=body.pack*scale
  let lift=0
  for(let i=0;i<2;i++){
    corner.copy(a[1]).addScaledVector(side,-sign*.5*depth).addScaledVector(axis,(i?.4:-.31)*depth)
      .addScaledVector(back,(i?.94:1.33)*depth)
    if(!car.project(point.copy(corner),.012,fraction))continue
    point.sub(corner)
    const d=point.lengthSq()
    if(point.y>0&&point.y*point.y>.38*d)lift=Math.max(lift,d/point.y)
  }
  if(lift<=.02)return -Infinity
  // Roll off the corner as the straps take the load. Free a folded
  // shin above the belt before the case can rotate through it.
  const roll=sign*Math.min(lift*.18,dt*.24/iterations)
  a[3].addScaledVector(back,-roll*.6)
  a[7].addScaledVector(back,roll*.6)
  a[11].addScaledVector(back,-roll)
  a[15].addScaledVector(back,roll)
  const knee=lean>0?4:8,ankle=a[knee+1]
  const fold=point.subVectors(ankle,a[0]).dot(axis)-.12*scale
  if(fold>0&&!(disabled[knee]&body.missing)){
    const step=Math.min(fold*.4,dt*3.6/iterations)
    ankle.addScaledVector(axis,-step)
    a[knee].addScaledVector(axis,-step*.68)
  }
  ground[0]=Math.max(ground[0],Math.min(a[0].y+lift*.75,previous[0].y+dt*.262))
  a[0].y=Math.max(a[0].y,ground[0])
  return Math.min(a[1].y+lift,previous[1].y+dt*.35)
}

export function packContact(body,i,front,car,fraction,dt,iterations){
  const {walls,support,ground,previous,scale}=body
  const p=body.joints[i],r=body.radii[i]
  // With the car stopped, let the loaded side bear on the sloping hood.
  // The normal hull projection still keeps the torso clear of each panel.
  if(car&&car.speed<3&&car.up.y>.75){
    let height=i===1&&body.kit.box&&car.speed<=.13?caseSupport(body,car,fraction,dt,iterations):-Infinity
    if(support[i]>r){
      const pad=support[i]-r,base=p.y-pad-.007
      point.set(p.x,base,p.z)
      if(car.project(point,r,fraction)&&point.y>base+.0001)height=Math.max(height,point.y+pad)
    }
    if(height> -Infinity){
      ground[i]=Math.max(ground[i],Math.min(height,previous[i].y+dt*3.85))
      p.y=Math.max(p.y,ground[i])
      return true
    }
  }
  if(walls.length&&!body.stairs&&!body.gettingUp&&!(car&&car.project(p,r+body.pack*scale,fraction,false)))
    bracePack(p,previous[i],walls,r,front,body.pack*scale*(i?.97:.82),dt*4.85/iterations)
  return false
}
