import {BufferAttribute,Euler} from 'three'
import {Form,v,signed,ring,mix} from '../infected-form.js'
import {hash} from '../geo.js'
import {materials,patterns as motifs} from './catalogue.js'

export const limit=t=>Math.max(0,Math.min(1,t))
export function tint(color,f){
  const tone=n=>Math.min(255,Math.round((n&255)*f))
  return tone(color>>16)*65536+tone(color>>8)*256+tone(color)
}
const member=/^(Left|Right)(Arm|ForeArm|Hand|UpLeg|Leg|Foot|ToeBase)$/
const normal=v()
const flesh={condition:{},pattern:'plain',quality:1}
const dim=(c,t)=>Math.min(1,c*t/255)

// Pattern dimensions are millimetres. Map canonical cross sections onto the
// inverse binds, independently on each side. Never assume a bone array order.
export class Tailor extends Form{
  constructor(sk,model,lod,seed,blood=true){
    super(sk,model,lod)
    this.seed=seed
    this.blood=blood
    this.finishData=[]
    this.color=[]
    const a=this.anchor
    this.width=Math.abs(a.LeftArm.x-a.RightArm.x)/392
    this.scale=a.neck.y/1430
    this.start(flesh)
  }
  start(item=flesh){
    this.g=item
    this.flex=0
    const c=item.condition
    this.motif=item.id?Math.max(0,motifs.indexOf(item.pattern)):-1
    const mat=materials[item.material]
    this.gloss=limit((1-(mat?.roughness??.85))*.61+(mat?.metalness||0)*.55+(c.wet||0)*.4)
    this.shade=(1-.22*(c.wet||0)-.18*(c.oil||0)-.24*(c.scorched||0)-.46*(c.burned||0)-.15*(c.dirty||0))*
      (.97+.03*(item.quality??1))
    this.fade=limit((c.faded||0)*.33+(c.dusty||0)*.22+(c.worn||0)*.12+(c.deteriorated||0)*.19)
    this.stain=this.blood?c.blood||0:0
    this.dirt=Math.max(c.muddy||0,(c.dirty||0)*.58,c.rusted||0)
    // UV.x controls flex. UV.y offsets the stain field independently
    // of the cloth print, shared rig and current infection stage.
    this.offset=(hash(item.id||'skin',this.seed)>>>0)/4294967296
  }
  fit(j,x,y,z){
    const a=this.anchor,w=this.width,s=this.scale
    if(j==='Head'){
      const size=.57+.43*s
      return v(a.Head.x+x*size,a.Head.y+(y-1539)*size,a.Head.z+(z+54)*size)
    }
    const limb=member.exec(j)
    if(limb){
      const side=limb[1],sign=side==='Left'?1:-1,arm=/Arm|Hand/.test(j)
      const [p,q,r]=arm?['Arm','ForeArm','Hand']:['UpLeg','Leg','Foot']
      const start=arm?1405:938,middle=arm?1110:517,end=arm?860:94
      const high=y>=middle
      const t=limit(high?(start-y)/(start-middle):(middle-y)/(middle-end))
      const center=a[side+(high?p:q)].clone().lerp(a[side+(high?q:r)],t)
      const dx=x-sign*(arm?(high?mix(195,288,t):mix(288,362,t)):(high?mix(94,98,t):mix(98,99,t)))
      const dz=z-(arm?(high?mix(0,-30,t):mix(-30,20,t)):(high?mix(0,16,t):mix(16,0,t)))
      center.x+=dx*w
      center.y+=y>start?(y-start)*s:y<end?(arm?(y-end)*s:-center.y*(1-y/end)):0
      center.z+=dz*s
      if(!arm)center.z-=limit((300-y)/150)*s*34
      return center
    }
    const f=limit((y-990)/440)
    return v(x*w,y<990?y*a.Hips.y/990:mix(a.Hips.y,a.neck.y,(y-990)/440),
      mix(a.Hips.z,a.neck.z+35,f)+z*(.5+.5*w))
  }
  skin(j,x,y,z){
    if(j==='Spine02'||j==='Spine'){
      if(y<1110)return this.bone('Hips','Spine02',limit((y-947)/163))
      return y<1240?this.bone('Spine02','Spine01',(y-1110)/130):this.bone('Spine01','Spine',limit((y-1240)/110))
    }
    const side=j.startsWith('Left')?'Left':'Right'
    if(j.endsWith('Arm')){
      if(y>1340)return this.bone('Spine',side+'Arm',limit(.8+(Math.abs(x)-190)/190-(y-1340)/330))
      if(y<905)return this.bone(side+'ForeArm',side+'Hand',limit((905-y)/85))
      return this.bone(side+'Arm',side+'ForeArm',limit((1178-y)/136))
    }
    if(j.endsWith('Leg')){
      if(y>820)return this.bone(side+'UpLeg','Hips',limit((y-820)/142))
      if(y<172)return this.bone(side+'Leg',side+'Foot',limit((172-y)/72))
      return this.bone(side+'UpLeg',side+'Leg',limit((589-y)/144))
    }
    if(j.endsWith('Foot'))return this.bone(j,side+'ToeBase',limit((z-123)/55))
    return this.bone(j)
  }
  add(j,c,x,y,z,shade=1){
    const p=this.fit(j,x,y,z),joint=this.skin(j,x,y,z)
    const index=this.pin(p,joint,0)
    const f=this.fade,k=this.shade*shade*(1-f)
    this.color.push(dim(c>>16&255,k)+f*.7,dim(c>>8&255,k)+f*.61,dim(c&255,k)+f*.51)
    this.finishData.push(this.motif<0||c===this.g.color?this.motif:0,this.gloss,this.stain,this.dirt)
    this.uv[2*index]=this.flex
    this.uv[2*index+1]=this.offset
    return index
  }
  patch(j,c,points){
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
  tube(j,c,points,radius,n=6){
    const pts=points.map(p=>v(...p))
    let across
    const bands=pts.map((p,i)=>{
      const axis=v().subVectors(pts[i+1]||p,pts[i-1]||p).normalize()
      if(!across||Math.abs(across.dot(axis))>.98)across=Math.abs(axis.y)<.88?v(0,1,0):v(1,0,0)
      const up=v().crossVectors(axis,across).normalize()
      across=v().crossVectors(up,axis).normalize()
      return ring(this.close?n:4,(s,h)=>{
        const a=p.clone().addScaledVector(across,radius*s).addScaledVector(up,radius*h)
        return this.add(j,c,a.x,a.y,a.z)
      })
    })
    super.loft(bands)
  }
  finish(skin=false){
    const geo=super.finish()
    geo.deleteAttribute('dyed')
    geo.setAttribute('dye',new BufferAttribute(Float32Array.from(this.color),3))
    geo.setAttribute('finish',new BufferAttribute(Float32Array.from(this.finishData),4))
    if(skin){
      const indices=new Uint16Array(this.rig.length),weights=new Float32Array(indices.length)
      for(let i=0;i<indices.length;i+=4){
        indices[i]=this.rig[i];indices[i+1]=this.rig[i+1]
        weights[i]=1-this.rig[i+2];weights[i+1]=this.rig[i+2]
      }
      geo.setAttribute('skinIndex',new BufferAttribute(indices,4))
      geo.setAttribute('skinWeight',new BufferAttribute(weights,4))
      geo.deleteAttribute('rigJoints')
    }
    geo.computeBoundingSphere()
    return geo
  }
}
