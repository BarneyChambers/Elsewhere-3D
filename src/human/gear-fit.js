import {Vector3,Quaternion} from 'three'
import {Tailor} from '../wardrobe/tailor.js'
import {garments} from '../wardrobe/catalogue.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const mix=(a,b,t)=>a+(b-a)*t
const mm=v=>v.clone().multiplyScalar(1000)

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

  skin(j,x,y,z){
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

  mountPack(start){
    // Luggage patterns flag the rigid frame with a shared lumbar blend.
    // Move those flagged vertices together onto the upper back. Keep both
    // shoulder and belt straps on their own continuous surface weights.
    for(let j=start;j<this.rig.length;j+=4){
      if(this.rig[j]===this.joints.Spine02&&this.rig[j+1]===this.joints.Spine01&&this.rig[j+2]===.78){
        this.rig[j]=this.joints.Spine
        this.rig[j+2]=.1
      }
    }
  }

  fit(j,x,y,z){
    const p=new Vector3()
    if(j==='Head'){
      const {cx,cy,cz,width,upper,lower,depth}=this.skull
      const slot=garments[this.g.id].slot,offset=y-1640
      const frame=slot==='eyewear'
      // Move optical frames to the eye line and preserve space for the nose.
      const clearance=frame?9:slot==='faceCovering'||slot==='respirator'?5:0
      return p.set(cx+x*width,cy+this.shift+offset*(offset>0?upper:lower),cz+depth*z+clearance)
    }
    const seg=this.limbs[j]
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
    return p.set(across*sx+(x-across)*this.scale,base+t*span+this.shift,
      mid+front*sz+(z-front)*this.scale)
  }
}
