import * as T from 'three'
import {add,clamp,dist2,facing,hash,random,TAU} from './geo.js'
import {arms,firstJoint,head,limbs} from './injury.js'
import {SkinSeams} from './skin-seams.js'
import {crowdRow} from './infected-costumes.js'

import {uploadInstances} from './instance-upload.js'

export const fragmentLimit=16
const limit=768
const Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1)
const m=new T.Matrix4(),q=new T.Quaternion(),v=new T.Vector3(),scale=new T.Vector3(),tint=new T.Color()
const point=new T.Vector3(),axis=new T.Vector3(),rotation=new T.Quaternion(),matrix=new T.Matrix4()
const capColor=0x600a08,lightRed=0x9c100a,deepRed=0x390707

// A shared pool for droplets, the torn cloth at joints and small fragments.
// The other pass lays irregular, lit stains tangent to the local ground.
function batch(view,flat){
  const geometry=flat?new T.PlaneGeometry(2,2):new T.IcosahedronGeometry(1,1)
  const material=new T.ShaderMaterial({
    uniforms:view.uniforms,side:T.DoubleSide,transparent:flat,depthWrite:!flat,
    polygonOffset:flat,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      varying vec3 dye,n;
      varying vec2 st;
      void main(){
        dye=instanceColor;
        st=uv*2.-1.;
        n=normalize(mat3(instanceMatrix)*normal);
        vec3 p=position;
        ${flat?'':`
          p*=.86+.32*sin(dot(p,vec3(71.2,15.6,38.1)));
          p.x*=.76;
        `}
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec3 dye,n;
      varying vec2 st;
      uniform vec3 sun;
      uniform float day;
      void main(){
        float diffuse=max(0.,dot(normalize(n),sun));
        float light=.19+day*(.41+.49*diffuse);
        float rim=1.;
        float alpha=1.;
        ${flat?`
          float a=atan(st.y,st.x);
          float r=length(st)+.067*sin(9.*a+2.)+.042*sin(15.*a+1.)+.075*sin(6.*a)+.04*sin(25.*a);
          if(r>.82)discard;
          rim=.64+smoothstep(.33,.72,r)*.52;
          alpha=.96-.45*smoothstep(.72,.84,r);
        `:`
          rim+=.19*pow(diffuse,8.);
        `}
        gl_FragColor=vec4(dye*rim*light,alpha);
      }
    `
  })
  const mesh=new T.InstancedMesh(geometry,material,limit)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0,tint)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false;mesh.layers.enable(2)
  mesh.count=0;mesh.visible=false
  view.scene.add(mesh)
  return mesh
}
function emit(mesh,color){
  const i=mesh.count
  if(i>=limit){mesh.omitted++;return}
  mesh.count++
  mesh.setMatrixAt(i,m)
  mesh.setColorAt(i,tint.setRGB((color>>16)/255,((color>>8)&255)/255,(color&255)/255))
}
function blob(mesh,p,r,h,color,direction){
  if(direction)q.setFromUnitVectors(Y,direction)
  else q.identity()
  m.compose(p,q,scale.set(r,h,r))
  emit(mesh,color)
}
function stain(mesh,origin,d,r){
  if(r<.006)return
  point.set(d.p[0]-origin[0],d.y+.021,d.p[1]-origin[1])
  q.setFromUnitVectors(Z,d.normal).multiply(rotation.setFromAxisAngle(Z,d.spin))
  m.compose(point,q,scale.set(r,r*d.width,1))
  emit(mesh,d.color)
}
function surface(g,p,y,spin,width,color){
  const h=g.space.ground(p,y)
  if(Math.abs(h-y)>.95||g.space.water(p))return null
  const dx=g.space.ground([p[0]+.18,p[1]],h)-h
  const dz=g.space.ground([p[0],p[1]+.18],h)-h
  const normal=new T.Vector3(-clamp(dx,-.09,.09),.18,-clamp(dz,-.09,.09)).normalize()
  return {p,y:h,spin,width,color,normal}
}
function drops(g,e,r){
  const burst=!!(e.loss&head),large=e.down||e.loss
  const qty=burst?52:large?32:15,out=[]
  for(let i=0;i<qty;i++){
    const spin=r(0,TAU),side=r(-1,1),u=facing(spin)
    const cut=burst&&i<12||e.loss&&i<5
    const power=r(.5,1.15)*(e.power+.47)
    const bias=(i%4?1:-.52)*power
    const spread=power*(burst?2.18:1.17)
    const vel=[bias*e.dir[0]+u[0]*spread,bias*e.dir[1]+u[1]*spread]
    const up=r(-.78,burst?4.2:large?2.78:1.91)
    let t=(up+Math.sqrt(Math.max(0,up*up+19.62*(e.y-e.base))))/9.81
    const end=add(e.p,vel,t)
    const ground=g.space.ground(end,e.base)
    if(Math.abs(ground-e.base)<.74)t=(up+Math.sqrt(Math.max(0,up*up+19.62*(e.y-ground))))/9.81
    const radius=cut?r(.019,.054):r(.004,.018)
    const mark=i%3===0?surface(g,add(e.p,vel,t),e.base,spin,r(.37,.95),i%2?deepRed:capColor):null
    out.push({vel,up,t,radius,mark,delay:r(0,large?.16:.063)+(e.loss&&i>qty*.78?.14:0),
      color:cut&&side>.63?0x994233:side>.42?lightRed:side<-.5?deepRed:capColor,cut})
  }
  return out
}
function anchor(layout,frame,j,dest){
  const k=layout.lookup[j]
  return dest.copy(layout.joints[k].bind).applyMatrix4(matrix.fromArray(frame,k*16))
}
function separate(g,e,bit,r,live){
  const {frame,yaw,p}=e.segment,layout=live.rigs[(e.model-1)%4]
  const start=firstJoint[bit],a=anchor(layout,frame,start,new T.Vector3())
  const b=anchor(layout,frame,start+2,new T.Vector3())
  const center=a.clone().lerp(b,.56)
  const initial=new T.Quaternion().setFromAxisAngle(Y,Math.PI-yaw)
  const along=b.clone().sub(a).normalize().applyQuaternion(initial)
  const planar=facing(r(0,TAU))
  const flat=new T.Vector3(planar[0],0,planar[1])
  const end=new T.Quaternion().setFromUnitVectors(along,flat).multiply(initial)
  const root=center.clone().multiplyScalar(e.scale).applyQuaternion(initial)
  const base=add(p,[root.x,root.z]),y=e.base+root.y
  const dir=[r(-1.1,1.1)+e.dir[0]*.67,r(-1.1,1.1)+e.dir[1]*.67]
  const u=r(1.21,2.96),duration=(u+Math.sqrt(u*u+19.62*Math.max(.1,root.y-.105)))/9.81
  const offset=add(base,dir,duration)
  const reach=clamp(g.space.cast(base,y,offset,e.base+.13,.11))
  const destination=add(base,dir,reach*duration)
  const floor=g.space.ground(destination,e.base)
  const foot=surface(g,destination,e.base,r(0,TAU),.67,deepRed)
  return {bit,base,y,dir,reach,duration,u,center,initial,end,flat,floor,foot,roll:r(-3.4,3.4)}
}

export class WoundView{
  constructor(view){
    this.seams=new SkinSeams(view)
    this.pieces=batch(view,false)
    this.marks=batch(view,true)
    this.records=new WeakMap()
  }
  begin(){
    this.pieces.count=this.marks.count=0
    this.pieces.omitted=this.marks.omitted=0
  }
  caps(live,z,matrix,geometry){
    this.scratch??=new Float32Array(live.stride)
    this.seams.add(geometry,live.freeze(z,this.scratch),matrix,z.missing)
  }
  detached(e,part,age,crowd,origin,row,seed){
    const {base,dir,reach,y,duration,u,floor,bit,flat}=part
    const t=Math.min(duration,age),f=clamp(t/duration)
    const bounce=Math.max(0,age-duration)
    const r=clamp((14-age)/1.75)
    if(!r)return
    const p=add(base,dir,Math.min(t,duration*reach))
    const lift=.078*Math.abs(Math.sin(18*bounce))*Math.exp(-6*bounce)
    const h=y+u*t-4.905*t*t
    const final=floor+(bit&arms?.091:.128)*e.scale
    const z=h+(final-(y+u*duration-4.905*duration*duration))*f*f+lift
    const root=point.set(p[0]-origin[0],z,p[1]-origin[1])
    q.slerpQuaternions(part.initial,part.end,f)
    q.premultiply(rotation.setFromAxisAngle(flat,part.roll*Math.sin(Math.PI*f)+lift))
    const size=e.scale*r
    root.sub(v.copy(part.center).applyQuaternion(q).multiplyScalar(size))
    m.compose(root,q,scale.setScalar(size))
    const a=m.elements
    a[3]=row;a[7]=0;a[11]=-(1+(63^bit)+((hash(e.id)>>>8)/16777216)*.99999)
    const b=crowd.bands[((e.model-1)%4)*3+1],i=b.count++
    b.geometry.attributes.crossPose.setXYZW(i,0,0,0,crowdRow(e,(e.model-1)%4,seed))
    b.geometry.attributes.bodyFrame.setXYZW(i,0,0,0,0)
    b.geometry.attributes.facade.setXYZW(i,0,0,0,0)
    b.geometry.attributes.opening.setXYZW(i,0,0,0,0)
    b.setMatrixAt(i,m);b.setColorAt(i,crowd.tint[e.model-1])
    this.seams.add(b.geometry,e.segment.frame,m,bit)
    if(bounce>0&&part.foot)stain(this.marks,origin,part.foot,.247*r)
  }
  sync(view,g,crowd){
    const list=g.effects.impacts,origin=view.origin
    let count=0
    if(crowd.bloodOn.value)for(let i=list.length-1;i>=0;i--){
      const e=list[i],age=g.time-e.at
      if(age<0||age>33||dist2(g.p,e.p)>58**2)continue
      let fx=this.records.get(e)
      if(!fx){
        const r=random(e.seed)
        fx={spray:drops(g,e,r),parts:[]}
        if(e.segment)for(const bit of limbs)if(e.loss&bit)fx.parts.push(separate(g,e,bit,r,crowd.live))
        this.records.set(e,fx)
      }
      const fade=clamp((33-age)/3)
      if(age<14&&fx.parts.length&&count<fragmentLimit){
        const row=crowd.live.writeFrozen(e.segment.frame)
        if(row>=0)for(const part of fx.parts){
          if(count>=fragmentLimit)break
          this.detached(e,part,age,crowd,origin,row,g.seedInt)
          count++
        }
      }
      for(const a of fx.spray){
        const t=age-a.delay
        if(t<0)continue
        if(t>=a.t){
          if(a.mark)stain(this.marks,origin,a.mark,fade*(.023+3.13*a.radius))
          continue
        }
        const h=e.y+a.up*t-4.905*t*t
        point.set(e.p[0]-origin[0]+a.vel[0]*t,h,e.p[1]-origin[1]+a.vel[1]*t)
        axis.set(a.vel[0],a.up-9.81*t,a.vel[1]).normalize()
        blob(this.pieces,point,a.radius,a.radius*(a.cut?1.57:4.25),a.color,axis)
      }
      if(e.down&&age>.66){
        if(fx.pool===undefined){
          const z=g.enemies.find(a=>a.id===e.id)
          if(z?.ragdoll&&!z.ragdoll.sleeping&&age<2.97)continue
          const spine=z?.ragdoll?.joints[1]
          const p=spine?[spine.x,spine.z]:z?.p.slice()||e.p
          fx.pool=surface(g,p,e.base,e.seed%13,.73,deepRed)
          fx.since=age
        }
        if(fx.pool)stain(this.marks,origin,fx.pool,fade*(.19+.459*clamp((age-fx.since)/1.69)))
      }
    }
    this.seams.flush(crowd.bloodOn.value)
    for(const mesh of [this.pieces,this.marks]){
      mesh.visible=mesh.count>0
      if(!mesh.count)continue
      uploadInstances(mesh.instanceMatrix,mesh.count)
      uploadInstances(mesh.instanceColor,mesh.count)
    }
  }
}
