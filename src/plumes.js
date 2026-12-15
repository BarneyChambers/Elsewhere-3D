import * as T from 'three'
import {clamp,dist2,random,TAU} from './geo.js'
import {propMesh} from './field-props.js'

// One streaming batch for the hot core, boiling smoke, dust, falling
// cinders and the moving trail. The room and depth passes occlude it.
const cap=704
const vertexShader=`
attribute vec4 centre,shape,ink;
varying vec2 local;
varying vec4 vInk;
varying vec3 detail;
void main(){
  local=position.xy*2.;
  vec2 c=position.xy*shape.xy;
  vec4 p=viewMatrix*vec4(centre.xyz,1.);
  float a=shape.z;
  p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*c;
  detail=vec3(centre.w,shape.w,-p.z);
  gl_Position=projectionMatrix*p;
  vInk=ink;
}`
const fragmentShader=`
uniform sampler2D clouds;
varying vec2 local;
varying vec3 detail;
varying vec4 vInk;
void main(){
  float rr=dot(local,local);
  if(rr>1.)discard;
  vec3 c=vInk.rgb;
  float alpha=vInk.a;
  if(detail.y<-.5){
    alpha*=pow(max(0.,1.-rr),2.);
  }else{
    vec2 p=local*.009+detail.x*vec2(.631,.274);
    vec3 n=texture2D(clouds,p).rgb;
    float tuft=dot(n,vec3(.29,.24,.08))+
      texture2D(clouds,p*3.47).g*.22+texture2D(clouds,p*9.65).r*.117;
    float value=1.-rr+(tuft-.48)*1.42;
    alpha*=smoothstep(.12,.85,value)*(1.-smoothstep(.46,1.,rr));
    if(detail.y>0.){
      float hot=clamp(detail.y+tuft*.67-.415-rr*.43,0.,1.);
      c=mix(c,vec3(1.63,.194,.021),smoothstep(.06,.46,hot));
      c=mix(c,vec3(2.71,1.94,.734),smoothstep(.43,1.,hot));
    }else c*=.52+.84*tuft+.24*local.y;
  }
  alpha*=smoothstep(.08,.66,detail.z);
  gl_FragColor=vec4(c,alpha);
}`

export function blastKick(g,cam){
  const e=g.effects?.blasts.at(-1)
  if(!e||g.photo||g.flight||g.dead)return
  const t=g.time-e.time
  if(t<0||t>.59)return
  const a=.047*e.size*clamp(1-Math.sqrt(dist2(g.p,e.p))/32)*Math.exp(-7.6*t)
  cam.rotation.x+=a*Math.sin(t*43.4)
  cam.rotation.z+=a*.47*Math.sin(t*73.9)
}
export class Plumes{
  constructor(view){
    const geo=new T.InstancedBufferGeometry(),square=new T.PlaneGeometry()
    geo.index=square.index
    geo.setAttribute('position',square.attributes.position)
    for(const name of ['centre','shape','ink']){
      this[name]=new T.InstancedBufferAttribute(new Float32Array(4*cap),4).setUsage(T.DynamicDrawUsage)
      geo.setAttribute(name,this[name])
    }
    const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{clouds:view.uniforms.cloud},transparent:true,depthWrite:false})
    const mesh=this.mesh=new T.Mesh(geo,mat)
    mesh.frustumCulled=mesh.visible=false
    mesh.renderOrder=6
    view.scene.add(mesh)
    this.pieces=new T.InstancedMesh(propMesh('grenade'),view.trimMat,6)
    this.pieces.visible=this.pieces.frustumCulled=false
    this.pieces.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.pivot=new T.Object3D()
    view.scene.add(this.pieces)
    this.samples=new WeakMap()
  }
  // Sample fixed local offsets once so pausing, frame pacing and world
  // rebasing cannot make the particles jump to a different distribution.
  offsets(e){
    if(!this.samples.has(e)){
      const r=random(e.seed)
      this.samples.set(e,Array.from({length:82},(_,i)=>{
        const a=i*2.39996+r(-.38,.38)
        return {x:Math.cos(a),z:Math.sin(a),a:r(0,TAU),s:r(.64,1.34),k:r(),b:r()}
      }))
    }
    return this.samples.get(e)
  }
  puff(x,y,z,noise,w,h,angle,heat,r,g,b,opacity){
    if(this.count>=cap||opacity<=.005||w<=0)return
    const i=this.count++
    this.centre.setXYZW(i,x,y,z,noise)
    this.shape.setXYZW(i,w,h,angle,heat)
    this.ink.setXYZW(i,r,g,b,opacity)
  }
  trail(e,view){
    const x=e.p[0]-view.origin[0],z=e.p[1]-view.origin[1],y=e.y
    if(!e.fast){
      if(this.pieces.count>=6)return
      const p=this.pivot
      p.position.set(x,y,z);p.rotation.set(e.age*10,e.age*7,e.age*5)
      p.updateMatrix()
      p.matrix.elements[15]=2 // rigid instance in the shared world shader
      this.pieces.setMatrixAt(this.pieces.count++,p.matrix)
      this.puff(x,y+.036,z,0,.27,.27,0,-1,1.42,.25,.021,.28+.42*Math.sin(57*e.age)**2)
      return
    }
    for(let i=16;i>0;i--){
      const t=i*.008
      if(t>e.age)continue
      const w=.16+t*5
      this.puff(x-e.v[0]*t,y-e.rise*t+t*.48,z-e.v[1]*t,i,w,w,i,clamp(1-t*19),.43,.399,.38,.52*(1-i/17))
    }
    this.puff(x,y,z,0,.73,.73,0,-1,2.31,.97,.25,.88)
    this.puff(x,y,z,0,.25,.25,0,-1,3,2.48,1.57,1)
  }
  // Use the existing transparent batch and its remaining budget. A puff's
  // age, position and curl depend on world time rather than frame count.
  // No per-stack simulation is retained when a district leaves the view.
  chimney(view,g,s){
    const x=s.p[0]-view.origin[0],z=s.p[1]-view.origin[1]
    const d=Math.hypot(s.p[0]-g.p[0],s.p[1]-g.p[1])
    const far=Math.min(304,view.uniforms.drawLimit.value+14)
    if(d>=far)return
    const wind=view.uniforms.windVelocity.value
    const gust=Math.hypot(wind.x,wind.y)
    const light=.29+.71*view.uniforms.day.value
    const fade=clamp((far-d)/56)*(.81-.273*view.uniforms.rain.value)
    const time=(view.settings.motion===false?0:g.time)+s.phase
    const count=[10,15,20][view.quality]
    for(let i=0;i<count;i++){
      const epoch=time*.139+i/count
      const f=epoch%1,seed=Math.floor(epoch)+s.phase+3.327*i
      const rise=f*(14.3-3.91*f)/(1+.013*gust)
      const bend=f*(.31+f)*1.33
      const w=s.diameter+f*(8.63+.14*gust)
      const dx=wind.x*bend+f*1.51*Math.cos(seed+f*2.84)
      const dz=wind.y*bend+f*1.51*Math.sin(seed+f*2.84)
      const intensity=fade*(1-f)**1.76*clamp(f*23)*3.43/count
      this.puff(x+dx,s.y+.15+rise,z+dz,seed,w,w*1.152,seed+f*1.432,0,
        .95*light,.893*light,.781*light,intensity)
    }
  }
  update(view,g){
    const {mesh,pieces}=this,light=view.uniforms.blastLight.value
    const motion=view.settings.motion!==false
    this.count=pieces.count=0;light.w=0
    for(const e of g.effects.flying)this.trail(e,view)
    let best=0
    for(const e of g.effects.blasts){
      const age=g.time-e.time,d=dist2(e.p,g.p),k=e.size
      if(age<0||age>3.4||d>140**2)continue
      const x=e.p[0]-view.origin[0],z=e.p[1]-view.origin[1],y=e.y
      const heat=Math.exp(-age*4.04)*k*(motion?1:.22)
      if(heat/(4+d)>best){best=heat/(4+d);light.set(x,y+.74,z,heat*7.4)}
      const samples=this.offsets(e)
      const wet=e.wet
      const ambient=.46+.54*view.uniforms.day.value
      // Low ground skirt, expanding dirt and water, then rising plumes.
      for(let i=0;i<15;i++){
        const p=samples[i],t=age*(1.16-p.b*.41),r=(1-Math.exp(-t*6.7))*4.15*k*p.s
        const h=wet?(1.8+p.k*5)*t-t*t*4.1:.22+t*.49
        const w=k*(.71+2.9*t)*p.s
        this.puff(x+p.x*r,e.ground+Math.max(.09,h),z+p.z*r,i+t*.004,w,wet?2*w:.63*w,p.k*.52-.26,0,
          wet?.66:.57,wet?.77:.443,wet?.84:.32,clamp(1-t*1.03)*.63)
      }
      for(let i=15;i<40;i++){
        const p=samples[i],t=age-p.b*.19
        if(t<=0)continue
        const life=t/(1.61+p.k*1.73)
        const radius=k*(1-Math.exp(-t*4.7))*p.s*1.83
        const rise=k*t*(.87+1.12*p.k)
        const w=clamp(t*6)*(2.58+rise*1.32)*k*p.s
        const shade=ambient*(.121+.142*p.b+.185*life)
        this.puff(x+p.x*radius+t*.54,y+rise+.36,z+p.z*radius,i+t*.0026,w,w*1.14,p.a+t*(p.b-.5),0,
          shade,shade*.95,shade*.91,clamp(1-life*life)*.925)
      }
      for(let i=40;i<(view.quality===0?49:57);i++){
        const p=samples[i],t=age-p.k*.09
        if(t<=0)continue
        const life=t/(.34+p.b*.54)
        const r=k*(1-Math.exp(-t*10.2))*p.s*1.57,w=k*(1.33+clamp(t*7)*1.97)*p.s
        this.puff(x+p.x*r,y+.21+t*(2+2*p.k),z+p.z*r,i+t*.014,w,w,p.a+t*1.46,1.27-life*1.16,
          .29,.128,.05,clamp(1-life*life))
      }
      if(age<.28&&motion){
        const span=k*(3.62+age*14)
        this.puff(x,y+.53,z,0,span,span*.92,0,-1,2.4,1.293,.451,clamp(1-age/.28)*.84)
        this.puff(x,y+.49,z,0,span*1.91,.29,0,-1,2.64,1.48,.62,clamp(1-age/.194)*.63)
      }
      for(let i=57;i<82;i++){
        const p=samples[i],r=k*age*(2.54+p.b*5.1)
        const h=y+.54+k*age*(2.8+p.k*7.2)-age*age*7.37
        if(h<e.ground)continue
        this.puff(x+r*p.x,h,z+r*p.z,i,.055*p.s,.23*p.s,p.a+age*2.4,-1,
          2.36,1.05,.173,clamp(1.28-age))
      }
    }
    if(view.tiles)for(const t of view.tiles.values()){
      if(!t.group.visible||!t.d.outlets?.length)continue
      for(const s of t.d.outlets)if(this.count<cap)this.chimney(view,g,s)
    }
    pieces.visible=pieces.count>0
    if(pieces.visible)pieces.instanceMatrix.needsUpdate=true
    mesh.visible=this.count>0
    if(!mesh.visible)return
    mesh.geometry.instanceCount=this.count
    for(const a of [this.centre,this.shape,this.ink]){
      a.clearUpdateRanges();a.addUpdateRange(0,4*this.count);a.needsUpdate=true
    }
  }
}
