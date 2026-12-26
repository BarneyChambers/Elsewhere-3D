import {BufferAttribute,DataUtils,Euler,Float16BufferAttribute} from 'three'
import {Form,v,signed,ring,mix} from '../infected-form.js'
import {widthAt,torsoDepth,limbScale} from './physique.js'
import {hash} from '../geo.js'
import {patterns as motifs} from './catalogue.js'
import {surface,paintDye,packDye} from './refinish.js'

export const limit=t=>Math.max(0,Math.min(1,t))
export function tint(color,f){
  const tone=n=>Math.min(255,Math.round((n&255)*f))
  return tone(color>>16)*65536+tone(color>>8)*256+tone(color)
}
// Resolve the joint names once per side. A close fit can visit the
// same limb a few thousand times during a synchronous mesh build.
const members=Object.create(null)
for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1
  for(const arm of [true,false]){
    const near=side+(arm?'Arm':'UpLeg'),mid=side+(arm?'ForeArm':'Leg')
    const tip=side+(arm?'Hand':'Foot'),toe=side+'ToeBase'
    const limb={sign,arm,near,mid,tip,toe,foot:false}
    members[near]=members[mid]=limb
    members[tip]=arm?limb:{...limb,foot:true}
    if(!arm)members[toe]=limb
  }
}
const ramp=(y,low,high)=>limit((y-low)/(high-low))
const stations=[997,1080,1153,1245,1320,1385]
const stationPoint=(a,d,y)=>{
  const t=(y-a[1])/(d[1]-a[1])
  return [mix(a[0],d[0],t),y,mix(a[2],d[2],t)]
}
// Subdivide large patches where the torso changes slope. Otherwise a tie
// or lapel spanning two bones cuts straight through the chest on a stride.
function sections(points,y){
  const low=[],high=[]
  let a=points.at(-1)
  for(const d of points){
    if((a[1]-y)*(d[1]-y)<0){
      const p=stationPoint(a,d,y)
      low.push(p)
      high.push(p)
    }
    if(d[1]<=y)low.push(d)
    if(d[1]>=y)high.push(d)
    a=d
  }
  return [low,high]
}
const normal=v()
const flesh={condition:{},pattern:'plain',quality:1}

// Pattern dimensions are millimetres. Map canonical cross sections onto the
// inverse binds, independently on each side. Never assume a bone array order.
export class Tailor extends Form{
  constructor(sk,model,lod,seed,blood=true,person){
    super(sk,model,lod)
    this.seed=seed
    this.blood=blood
    this.person=person
    this.headJoint=this.bone('Head')
    this.reserve(this.count(8704,2536,842))
    // This pattern uses continuous dye colours instead of panel numbers.
    this.ink=null
    const a=this.anchor
    this.width=Math.abs(a.LeftArm.x-a.RightArm.x)/392
    this.scale=a.neck.y/1430
    this.breadth=.48+.52*this.width
    this.start(flesh)
  }
  // Write directly to typed storage, including vertices whose UV or
  // expression weight is zero. Elaborate equipment can exceed the hint.
  reserve(size){
    const grow=(previous,Type,n)=>{
      const values=new Type(size*n)
      if(previous)values.set(previous)
      return values
    }
    this.capacity=size
    this.finishData=grow(this.finishData,Float32Array,4)
    this.texels=grow(this.texels,Uint16Array,2)
    this.color=grow(this.color,Float32Array,3)
    if(this.close)this.lids=grow(this.lids,Float32Array,2)
  }
  pin(p,weights,part,shade,x,y){
    if(this.points.length>=this.capacity)this.reserve(this.capacity*2)
    return super.pin(p,weights,part,shade,x,y)
  }
  start(item=flesh){
    this.g=item
    this.flex=0
    this.motif=item.id?Math.max(0,motifs.indexOf(item.pattern)):-1-(item.loss||0)*.25
    surface(this,item,this.blood)
    this.run=this.refinish?.start(item,this.points.length)
    // UV.x controls flex. UV.y offsets the stain field independently
    // of the cloth print, shared rig and current infection stage.
    this.offset=(hash(item.id||'skin',this.seed)>>>0)/4294967296
  }
  fit(j,x,y,z){
    const a=this.anchor,w=this.width,s=this.scale,p=this.person?.physique
    if(j==='Head'){
      const size=.57+.43*s
      return v(a.Head.x+x*size,a.Head.y+(y-1539)*size,a.Head.z+(z+54)*size)
    }
    const limb=members[j]
    if(limb){
      const {sign,arm,near,mid,tip}=limb
      if(limb.foot){
        const at=a[j]
        return v(at.x+(x-sign*99)*this.breadth,y*(.61+.39*s),at.z+(z-34)*s)
      }
      const start=arm?1405:938,middle=arm?1110:517,end=arm?860:94
      const high=y>=middle
      const t=limit(high?(start-y)/(start-middle):(middle-y)/(middle-end))
      const center=v().lerpVectors(a[high?near:mid],a[high?mid:tip],t)
      const dx=x-sign*(arm?(high?mix(195,288,t):mix(288,362,t)):(high?mix(94,98,t):mix(98,99,t)))
      const dz=z-(arm?(high?mix(0,-30,t):mix(-30,20,t)):(high?mix(0,16,t):mix(16,0,t)))
      const girth=p?limbScale(p,arm,y):1
      if(p){
        // Preserve the grip and foot paths. Move the limb roots with the
        // new shoulder and pelvis, tapering the offset toward each wrist.
        const nearRoot=ramp(y,arm?914:558,start)
        const reach=arm?195*(this.breadth*p.shoulder-w):94*(this.breadth*p.hip-w)
        center.x+=sign*nearRoot*reach
        if(arm)center.x+=sign*38*p.fat*ramp(y,862,1015)*ramp(y,1390,1200)
      }
      let reach=dx*(arm&&y<=860||!arm&&y<=149?w:this.breadth)*girth
      if(arm&&y>860){
        // Radius lies across the upper arm, not across the screen.
        const tilt=.29*ramp(y,860,945)*ramp(y,1390,1220)
        center.y+=sign*reach*tilt
        reach*=Math.sqrt(1-tilt*tilt)
      }
      center.x+=reach
      center.y+=y>start?(y-start)*s:y<end?(arm?(y-end)*s:-center.y*(1-y/end)):0
      center.z+=dz*s*girth
      if(!arm){
        center.y-=ramp(y,200,94)*(center.y-y*(.61+.39*s))
        center.z-=limit((300-y)/150)*s*34
      }
      return center
    }
    const f=limit((y-990)/440)
    const girth=p?widthAt(p,y):1
    const depth=p?torsoDepth(p,this.person.female,x,y,z):z
    return v(x*this.breadth*girth,y<990?y*a.Hips.y/990:mix(a.Hips.y,a.neck.y,(y-990)/440),
      mix(a.Hips.z,a.neck.z+35,f)+depth*(.57+.43*w))
  }
  skin(j,x,y,z){
    if(j==='Spine02'||j==='Spine'||j==='Hips'&&y>947){
      if(y<1110)return this.bone('Hips','Spine02',limit((y-947)/163))
      // The upper sternum follows the base of the neck as the spine
      // folds forward. Fade out before reaching the arm sockets. Use
      // the same weights on the collar, skin and any chest attachments.
      if(y>1350){
        const t=ramp(y,1350,1512)
        return this.bone('Spine','neck',t*(.42+.58*t)*ramp(Math.abs(x),173,64))
      }
      return y<1240?this.bone('Spine02','Spine01',(y-1110)/130):this.bone('Spine01','Spine',limit((y-1240)/110))
    }
    if(j==='Head')return this.headJoint
    const limb=members[j]
    if(!limb)return this.bone(j)
    const {near,mid,tip,arm}=limb
    if(j===tip)return arm?this.bone(j):this.bone(j,limb.toe,limit((z-123)/55))
    if(arm){
      if(y>1340)return this.bone('Spine',near,limit(.8+(Math.abs(x)-190)/190-(y-1340)/330))
      if(y<905)return this.bone(mid,tip,limit((905-y)/85))
      return this.bone(near,mid,limit((1178-y)/136))
    }
    if(j===limb.toe)return this.bone(j)
    if(y>820)return this.bone(near,'Hips',limit((y-820)/142))
    if(y<172)return this.bone(mid,tip,limit((172-y)/72))
    return this.bone(near,mid,limit((589-y)/144))
  }
  add(j,c,x,y,z,shade=1){
    const p=this.fit(j,x,y,z),joint=this.skin(j,x,y,z)
    const index=this.pin(p,joint,0,1,this.flex,this.offset)
    if(this.lids&&j==='Head'){
      // The signed second channel distinguishes slack infected jaws
      // from speech. Keep the upper lip and nose fixed.
      const f=this.person
      const jaw=f?limit((1640-62*f.length-y)/12)*limit((z-19)/44)*
        limit((72-Math.abs(x))/42)*limit((y-1480)/48):0
      this.lids[index*2]=0
      this.lids[index*2+1]=f?.loss?-jaw:jaw
    }
    this.paint(c,shade)
    return index
  }
  paint(c,shade){
    const f=this.fade,k=this.shade*shade*(1-f)
    const i=this.points.length-1
    if(this.run){
      const j=i-this.run.first
      this.run.color[j]=c
      this.run.light[j]=shade
    }
    paintDye(this.color,3*i,c,k,f)
    this.finishData[4*i]=this.motif<0||c===this.g.color?this.motif:0
    this.finishData[4*i+1]=this.gloss
    this.finishData[4*i+2]=this.stain
    this.finishData[4*i+3]=this.dirt
  }
  // Use only standalone colour operations with numeric arguments. A
  // closure here could retain the entire builder on the player.
  decorate(fn,...args){
    fn(this.color,...args)
    if(this.run)this.run.edits.push({fn,args})
  }
  metal(i,gloss){
    this.finishData[4*i+1]=gloss
    this.refinish?.metal(i)
  }
  // Normalised coordinates use four bytes per vertex. Zero selects
  // the procedural finish, leaving hair and face data independent.
  print(index,u,v){
    this.texels[index*2]=Math.round(u*65535/3072)
    this.texels[index*2+1]=Math.round(v*65535/2048)
  }
  skinPrint(index,x,y,region=-1,u=0){
    if(this.close&&region>=0){
      // Skin and fabric use disjoint interpretations of this attribute.
      // The second half selects one of five continuous anatomical panels.
      // Keep the joint parameter continuous through the elbow and knee.
      this.texels[2*index]=Math.round((.5+.1*(region+.04+.92*limit(u)))*65535)
      this.texels[2*index+1]=Math.round(limit(y/1600)*65535)
    }else if(!this.far)this.print(index,768+x*2.04,2028-1.19*y)
  }
  patch(j,c,points){
    if(j==='Spine02'&&points[0][2]>50){
      let low=Infinity,high=-Infinity
      for(const p of points){low=Math.min(low,p[1]);high=Math.max(high,p[1])}
      if(high-low>102){
        for(const y of stations)if(y>low+13&&y<high-13){
          const [a,d]=sections(points,y)
          this.panel(j,c,a)
          points=d
        }
      }
    }
    this.panel(j,c,points)
  }
  panel(j,c,points){
    if(points.length<3)return
    const ids=points.map(p=>this.add(j,c,...p))
    const [a,b,d]=ids.map(i=>this.points[i])
    normal.subVectors(b,a).cross(v().subVectors(d,a)).normalize()
    this.fan(ids,normal)
  }
  box(j,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const spin=new Euler(rx,ry,rz)
    const p=Array.from({length:8},(_,i)=>{
      const a=v((i&1?.5:-.5)*w,(i&2?.5:-.5)*h,(i&4?.5:-.5)*d).applyEuler(spin)
      return [x+a.x,y+a.y,z+a.z]
    })
    for(const face of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]])
      this.patch(j,c,face.map(i=>p[i]))
  }
  loft(j,c,rows,n=12,power=1,caps=3,skip){
    const sides=this.close?n:Math.max(4,Math.ceil(n*(this.far?.32:.65)/2)*2)
    const bands=rows.map(([y,w,d,x=0,z=0,color=c],i)=>ring(sides,(s,h,k)=>
      this.add(j,color,x+signed(s,power)*w,y,z+signed(h,power)*d,i===0?.86:1)))
    return super.loft(bands,caps,skip&&((r,k)=>skip(r,k,sides)))
  }
  ball(j,c,x,y,z,w,h,d,n=10){
    const count=this.count(6,4,3)
    this.loft(j,c,Array.from({length:count+1},(_,i)=>{
      const a=(i/count-.5)*3,scale=Math.cos(a)
      return [y+h*Math.sin(a),w*scale,d*scale,x,z]
    }),n)
  }
  tube(j,c,points,radius,n=6,mount){
    if(j==='Spine02'){
      const path=[points[0]]
      for(let k=1;k<points.length;k++){
        const a=points[k-1],d=points[k]
        if(Math.max(a[2],d[2])>45&&Math.abs(a[1]-d[1])>105){
          const low=Math.min(a[1],d[1]),high=Math.max(a[1],d[1])
          for(let i=0;i<stations.length;i++){
            const y=stations[a[1]<d[1]?i:stations.length-i-1]
            if(y>low+12&&y<high-12)path.push(stationPoint(a,d,y))
          }
        }
        path.push(d)
      }
      points=path
    }
    const pts=points.map(p=>v(...p))
    let across
    const bands=pts.map((p,i)=>{
      const axis=v().subVectors(pts[i+1]||p,pts[i-1]||p).normalize()
      if(!across||Math.abs(across.dot(axis))>.98)across=Math.abs(axis.y)<.88?v(0,1,0):v(1,0,0)
      const up=v().crossVectors(axis,across).normalize()
      across=v().crossVectors(up,axis).normalize()
      return ring(this.close?n:4,(s,h)=>{
        const a=p.clone().addScaledVector(across,radius*s).addScaledVector(up,radius*h)
        if(!mount)return this.add(j,c,a.x,a.y,a.z)
        const {origin,right,up:axis,out,weights}=mount
        const fitted=origin.clone().addScaledVector(right,a.x).addScaledVector(axis,a.y).addScaledVector(out,a.z)
        const index=this.pin(fitted,weights,0,1,this.flex,this.offset)
        this.paint(c,1)
        return index
      })
    })
    super.loft(bands)
    return bands
  }
  finish(skin=false,deferBounds=false){
    const geo=super.finish(false)
    // Instanced wardrobe bodies only. Bone IDs and region masks are
    // small exact integers. The single 0..1 blend loses less than 1/2048.
    // Player skinning and the CPU contact palette retain full precision.
    if(!skin){
      const joints=new Float16BufferAttribute(this.rig.length,4)
      for(let i=0;i<this.rig.length;i++)joints.array[i]=DataUtils.toHalfFloat(this.rig[i])
      geo.setAttribute('rigJoints',joints)
    }
    // Signed normalized bytes. Lids span ±16 mm (≤0.064 mm rounding
    // error). The other component is a signed unit jaw influence.
    // On fingers these two bytes store a hinge offset over ±96 mm.
    if(this.lids){
      const motion=new Int8Array(2*this.points.length)
      for(let i=0;i<motion.length;i+=2){
        if(!this.lids[i]&&!this.lids[i+1])continue
        motion[i]=Math.round(127*Math.max(-1,Math.min(1,this.lids[i]/.016)))
        motion[i+1]=Math.round(127*this.lids[i+1])
      }
      geo.setAttribute('faceMotion',new BufferAttribute(motion,2,true))
    }
    const n=this.points.length
    geo.setAttribute('fabricUV',new BufferAttribute(this.texels.slice(0,n*2),2,true))
    // Cut and shade in floating point first, then upload normalised dye.
    // Four components keep every element aligned for native GPU fetches
    // on drivers without a three-channel byte format. GLSL uses RGB.
    const dye=new Uint8Array(n*4)
    packDye(dye,this.color,0,n)
    geo.setAttribute('dye',new BufferAttribute(dye,4,true))
    geo.setAttribute('finish',new BufferAttribute(this.finishData.slice(0,n*4),4))
    if(skin){
      const indices=new Uint16Array(this.rig.length),weights=new Float32Array(indices.length)
      for(let i=0;i<indices.length;i+=4){
        indices[i]=this.rig[i];indices[i+1]=this.rig[i+1]
        weights[i]=1-this.rig[i+2];weights[i+1]=this.rig[i+2]
      }
      geo.setAttribute('skinIndex',new BufferAttribute(indices,4))
      geo.setAttribute('skinWeight',new BufferAttribute(weights,4))
    }
    if(!deferBounds)geo.computeBoundingSphere()
    return geo
  }
}
