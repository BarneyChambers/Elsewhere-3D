import {Vector3,Quaternion} from 'three'
import {Tailor} from '../wardrobe/tailor.js'
import {garments,materials} from '../wardrobe/catalogue.js'
import {ClothSurface} from './gear-surface.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const mix=(a,b,t)=>a+(b-a)*t
const mm=v=>v.clone().multiplyScalar(1000)
const pendants=new Set(['tie','cravat','cross','silverChain','pearls','lanyard'])
const spectacles=new Set(['spectacles','readers','shades','aviators','safetyGlasses'])
const respirators=new Set(['surgicalMask','halfMask','gasMask','scbaMask','balaclava'])

// The authored patterns use a shared millimetre frame relative to the eye
// line. A custom face can move the bridge, ear plane and crown independently.
export function skull(p){
  const at=(i,axis)=>1000*p[i*3+axis]
  const cx=(at(5399,0)+at(11998,0))*.5
  const cy=(at(14650,1)+at(14658,1)+at(14722,1)+at(14730,1))*.25
  const top=at(881,1),chin=at(791,1),back=at(962,2)
  let tip=at(5320,2)
  for(let i=0;i<13380;i++){
    const y=at(i,1)
    if(y>cy-72&&y<cy+33&&Math.abs(at(i,0)-cx)<46)tip=Math.max(tip,at(i,2))
  }
  const cz=(back+tip)*.5
  return {cx,cy,cz,width:Math.abs(at(11998,0)-at(5399,0))/155,
    upper:(top-cy)/127,lower:(cy-chin)/114,depth:(tip-back)/223}
}

function segment(src,dst,start,end){
  const origin=new Vector3(...src)
  const forward=new Vector3(...dst).sub(origin),length=forward.length()
  forward.normalize()
  const delta=mm(end).sub(mm(start)),unit=delta.clone().normalize()
  return {origin,forward,length,delta,start:mm(start),rotation:new Quaternion().setFromUnitVectors(forward,unit),
    radius:clamp(delta.length()/length,.73,1.4)}
}

function limbs(pose){
  const segments={}
  for(const s of [-1,1]){
    const key=s>0?'Left':'Right',id=s>0?'l':'r'
    const arm=pose.at['upperarm_'+id],elbow=pose.at['lowerarm_'+id],hand=pose.at['hand_'+id]
    const hip=pose.at['thigh_'+id],knee=pose.at['calf_'+id],foot=pose.at['foot_'+id]
    segments[key+'Arm']=segment([s*195,1405,0],[s*288,1110,-30],arm.bind,elbow.bind)
    segments[key+'ForeArm']=segment([s*288,1110,-30],[s*362,860,20],elbow.bind,hand.bind)
    segments[key+'UpLeg']=segment([s*94,938,0],[s*98,517,16],hip.bind,knee.bind)
    segments[key+'Leg']=segment([s*98,517,16],[s*99,94,0],knee.bind,foot.bind)
  }
  return segments
}

// Measure the combined body and actual fitted top, filtering out arm/hand
// samples via their skin palette. A strip on a heavy coat must sit farther
// forward than the identical strap worn over a T-shirt.
function shell(pose,rig,outfit){
  const n=13,base=pose.at.pelvis.bind.y,span=pose.at.neck_01.bind.y-base
  const stations=Array.from({length:n},()=>({width:0,front:-Infinity,rear:Infinity}))
  const torso=pose.nodes.map(j=>/^(pelvis|spine_|thigh_|clavicle_|neck_)/.test(j.name))
  function sample(points,indices){
    if(!points)return
    for(let i=0,k=0;i<points.length;i+=3,k+=4){
      if(!torso[indices[k]])continue
      const t=(points[i+1]-base)/span
      if(t<-.31||t>1.05)continue
      const bin=Math.round((t+.25)*9.6)
      const x=Math.abs(points[i])*1000,z=points[i+2]*1000
      for(let j=Math.max(0,bin-1);j<=Math.min(n-1,bin+1);j++){
        const a=stations[j]
        a.width=Math.max(a.width,x)
        a.front=Math.max(a.front,z);a.rear=Math.min(a.rear,z)
      }
    }
  }
  sample(pose.positions,rig?.indices)
  const cloth=outfit?.group?.getObjectByName('HM08 cloth')?.geometry.attributes
  if(cloth?.skinIndex)sample(cloth.position.array,cloth.skinIndex.array)
  const around=stations.map((a,k)=>{
    if(a.width<1)return {width:150,z:0,radius:120}
    const radius=(a.front-a.rear)*.5,z=(a.rear+a.front)*.5
    return {width:clamp(a.width+6,80,325),z,radius:clamp(radius+8,60,240)}
  })
  return {around,base:1000*base,span:1000*span}
}

export class GearPattern extends Tailor{
  constructor(pose,seed,{rig,outfit,lod=0,blood=true}){
    super(pose.reference,0,Math.min(2,lod),seed,blood,{width:1,physique:{neck:1}})
    this.shift=-1000*pose.minY
    this.sections=shell(pose,rig,outfit)
    this.surface=new ClothSurface(pose,outfit)
    this.skull=skull(pose.positions)
    this.limbs=limbs(pose)
    this.toPalette=new Uint16Array(pose.reference.bones.length)
    for(const [index,j] of pose.nodes.entries())if(j.src){
      this.toPalette[pose.reference.bones.indexOf(j.src)]=index
      const anchor=this.anchor[j.src.name]
      anchor.copy(j.bind).multiplyScalar(1000)
      anchor.y+=this.shift
    }
    this.scale=this.sections.span/510
  }

  paint(c,shade){
    super.paint(c,shade)
    // This merged equipment mesh has no cloth-print selector. Carry the
    // metal fraction in its place alongside the tailor's gloss channel.
    this.finishData[(this.points.length-1)*4]=materials[this.g.material]?.metalness??0
  }

  // The wardrobe draws its own ring normals. The merged Three mesh
  // recomputes them from each triangle. A fan rooted on the front rim
  // would pull the entire lid into one vertex and invert its shading.
  loft(j,c,rows,n,power,caps=3,skip){
    if(!caps||j!=='Head'&&this.g.id!=='footballPads')return super.loft(j,c,rows,n,power,caps,skip)
    const bands=super.loft(j,c,rows,n,power,0,skip)
    for(const top of [false,true]){
      if(!(caps&(top?2:1)))continue
      const row=top?rows.length-1:0,band=bands[row]
      const [y,,,x=0,z=0,color=c]=rows[row]
      const center=this.add(j,color,x,y,z,top?1:.86)
      for(let k=0;k<band.length;k++){
        const a=band[k],b=band[(k+1)%band.length]
        this.triangles.push(center,top?b:a,top?a:b)
      }
    }
    return bands
  }

  // The source tailor expects a regular panel grid. These garments have
  // arbitrary triangles and UV seams, so find the loaded surface directly.
  add(j,c,x,y,z,shade=1){
    if(j==='Hips'&&this.g.id==='championship'){
      // Centre the title plate on the waist between the vest and trunks.
      // The inherited belt extended across the hip crease while running.
      x*=this.far?.964:.94
      z+=clamp(z/91,-1,1)*(this.far?7:3)
      y=1044+(y-990)*.61
    }
    const i=super.add(j,c,x,y,z,shade)
    if(j!=='Spine02'||this.far||y<1040||y>1422)return i
    const id=this.g.id,slot=garments[id].slot
    const scarf=id==='scarf'&&y<1396&&z>105
    const neck=pendants.has(id)&&z>80
    const sling=slot==='shoulderBag'&&Math.abs(z)>83
    const strap=slot==='backpack'&&this.hero&&!this.armour&&z>55&&z<151&&Math.abs(x)>75
    if(!neck&&!sling&&!strap&&!scarf)return i
    const point=this.points[i],sign=Math.sign(z)
    const hit=this.surface.hit(point.x,point.y-this.shift,sign)
    if(!hit)return i
    const relief=scarf?z-149:neck?clamp(z-132,-4,25):0
    point.z=hit.depth+sign*((sling?11:strap?13:7)+relief)
    this.surface.stitches.push([i,hit])
    return i
  }

  skin(j,x,y,z){
    if(this.device)return this.bone('Spine')
    if(j==='Spine02'||j==='Spine'||j==='Hips'&&y>950){
      // The HM08 upper spine covers most of the rib cage. Match its shorter
      // lumbar segments or straps trail behind when the wearer crouches.
      if(y<1080)return this.bone('Hips','Spine02',clamp((y-955)/139,0,1))
      if(y<1140)return this.bone('Spine02','Spine01',(y-1080)/83)
      if(y<1240)return this.bone('Spine01','Spine',(y-1140)/100)
      return this.bone('Spine','neck',clamp((y-1380)/116,0,1)*clamp(1-Math.abs(x)/116,0,1))
    }
    return super.skin(j,x,y,z)
  }

  mountPlate(start){
    const {base,span}=this.sections
    this.plate={vertices:this.points.length,count:this.triangles.length}
    let rear=Infinity
    for(let i=start/4;i<this.points.length;i++){
      const p=this.points[i],height=(p.y-this.shift-base)/span
      if(height>.24&&height<.84&&Math.abs(p.x)<130*this.scale)rear=Math.min(rear,p.z)
    }
    if(Number.isFinite(rear))this.plateRear=rear
  }

  seatPack(start,frame,front){
    if(!this.surface.cloth?.attributes.skinIndex)return false
    // The back of a fitted shirt can sit well forward of the hips. Seat
    // the rigid frame on that actual surface and let tall packs tilt about
    // the ribs. Exclude straps, which keep their own shoulder weights.
    const {base,span}=this.sections,offset=start/4
    const points=new Float32Array(3*(this.points.length-offset)),faces=[]
    const rigid=new Uint8Array(this.points.length)
    for(const i of frame){
      rigid[i]=1
      const j=3*(i-offset),p=this.points[i]
      points[j]=p.x*.001
      points[j+1]=(p.y-this.shift)*.001
      points[j+2]=p.z*.001
    }
    for(let i=0;i<this.triangles.length;i+=3){
      const a=this.triangles[i],b=this.triangles[i+1],c=this.triangles[i+2]
      if(rigid[a]&&rigid[b]&&rigid[c])faces.push(a-offset,b-offset,c-offset)
    }
    const pivot=base+span*.65,pads=[]
    for(let k=2;k<=21;k++)for(const x of [0,span*.12,-span*.12]){
      const y=base+span*k*.04
      const hit=this.surface.ray(faces,x,y,1,0,1,2,points)
      if(!hit||hit.depth<front-64)continue
      const cloth=this.surface.hit(x,y,-1)
      if(cloth)pads.push({height:y-pivot,gap:cloth.depth-hit.depth})
    }
    if(pads.length<3)return false
    // Translate until the first pad reaches the cloth. Pick the smallest
    // pitch that gives the upper back good support, preserving case depth.
    let best=-Infinity,dz=0,sine=0
    for(let i=-6;i<=13;i++){
      const pitch=i*.02
      let advance=Infinity
      for(const pad of pads)advance=Math.min(advance,pad.gap-pitch*pad.height)
      const score=advance-32*Math.abs(pitch)
      if(score>best){
        best=score
        sine=pitch
        dz=clamp(advance-6,-128,115)
      }
    }
    const cos=Math.sqrt(1-sine*sine)
    for(const i of frame){
      const p=this.points[i]
      const y=p.y-pivot-this.shift,z=p.z-front
      p.z=front+z*cos+y*sine+dz
      p.y=pivot+this.shift+y*cos-z*sine
    }
    return true
  }

  mountPack(start){
    // Luggage patterns flag the rigid frame with a shared lumbar blend.
    // Move those flagged vertices together onto the upper back. Keep both
    // shoulder and belt straps on their own continuous surface weights.
    const {base,span,around}=this.sections
    const rear=this.plateRear??Math.min(...around.slice(5,11).map(s=>s.z-s.radius+8))
    const frame=[]
    let front=-Infinity
    // Interpolating the frame weights onto a buckle can change the last
    // floating-point bit. Keep its corners on the same rigid support.
    for(let j=start;j<this.rig.length;j+=4){
      if(this.rig[j]===this.joints.Spine02&&this.rig[j+1]===this.joints.Spine01&&Math.abs(this.rig[j+2]-.78)<1e-6){
        this.rig[j]=this.joints.Spine
        this.rig[j+2]=.1
        const p=this.points[j/4],height=(p.y-this.shift-base)/span
        frame.push(j/4)
        if(height>.24&&height<.84&&Math.abs(p.x)<130*this.scale)front=Math.max(front,p.z)
      }
    }
    if(Number.isFinite(front)){
      if(this.plateRear===undefined&&this.seatPack(start,frame,front))return
      const dz=clamp(rear-front-4,-128,65)
      for(const i of frame)this.points[i].z+=dz
    }
  }

  fit(j,x,y,z){
    const p=new Vector3()
    if(this.device)return this.device(p,x,y,z)
    if(j==='Head'){
      const {cx,cy,cz,width,upper,lower,depth}=this.skull
      const id=this.g.id,offset=y-1640
      // Position rims just in front of the brows and close the temples
      // onto the ears. Respirators turn under the shorter HM08 chin.
      if(spectacles.has(id)){
        const bridge=clamp(1-Math.abs(x)/80,0,1)
        x*=1-.19*bridge
        z-=(5+9*bridge)*clamp(z/88,0,1)
      }else if(respirators.has(id)&&z>0){
        const lowerLip=clamp((-offset-20)/45,0,1)
        const chin=clamp((-offset-75)/42,0,1)
        z-=(3+9*lowerLip+26*chin)*clamp(z/96,0,1)
      }
      return p.set(cx+x*width,cy+this.shift+offset*(offset>0?upper:lower),cz+depth*z)
    }
    // Some authored cuffs name the upper limb even below the elbow.
    // Switch axes at the joint and keep a rigid shield on one forearm.
    const seg=this.limbs[y<1110&&j.endsWith('Arm')&&!j.endsWith('ForeArm')?j.replace('Arm','ForeArm'):j]
    if(seg){
      p.set(x,y,z).sub(seg.origin)
      const axial=p.dot(seg.forward)
      p.addScaledVector(seg.forward,-axial).applyQuaternion(seg.rotation).multiplyScalar(seg.radius)
      p.add(seg.start).addScaledVector(seg.delta,axial/seg.length)
      p.y+=this.shift
      return p
    }
    const {around,base,span}=this.sections,t=(y-990)/440
    const f=clamp((t+.25)*9.6,0,around.length-1.0001),index=Math.floor(f)
    const a=around[index],b=around[index+1],u=f-index
    const w=mix(a.width,b.width,u),r=mix(a.radius,b.radius,u),mid=mix(a.z,b.z,u)
    const sx=clamp(w/171,.72,1.52),sz=clamp(r/124,.65,1.66)
    // Rigid accessories outside the shell keep their thickness. Inner
    // webs and strap paths stretch with each sampled torso section.
    const front=clamp(z,-123,123),across=clamp(x,-172,172)
    const shoulder=clamp((y-1320)/130,0,1)*clamp((Math.abs(x)-35)/75,0,1)
    return p.set(across*sx+(x-across)*this.scale,base+(t-.054*shoulder)*span+this.shift,
      mid+front*sz+(z-front)*this.scale)
  }
}
