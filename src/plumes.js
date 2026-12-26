import {drawMountTraces} from './mount-traces.js'
import {flashesAllowed} from './display-options.js'
import * as T from 'three'
import {clamp,dist2,hash,random,TAU} from './geo.js'
import {propMesh} from './field-props.js'
import {ordnance} from './ordnance.js'
import {weaponFit} from './weapon-design.js'
import {Forge,finish} from './weapon-mesh.js'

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
  if(shape.w<-1.5){
    // Camera-facing ribbon. The second end lives in the spare sprite
    // attributes. Compute its projected tangent even on head-on shots.
    vec4 endPt=viewMatrix*vec4(shape.xyz,1.);
    vec2 d=p.xy*endPt.z-endPt.xy*p.z;
    vec2 t=d/max(length(d),.000001);
    p=mix(p,endPt,position.x+.5);
    p.xy+=centre.w*(vec2(-t.y,t.x)*position.y+t*position.x*.34);
  }else{
    float a=shape.z;
    p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*c;
  }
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
  float rr=detail.y<-1.5?local.y*local.y:dot(local,local);
  if(rr>1.)discard;
  vec3 c=vInk.rgb;
  float alpha=vInk.a;
  if(detail.y<-1.5){
    float core=1.-smoothstep(.017,.13,rr);
    c+=core*vec3(.71,.79,.69);
    alpha*=mix(.61*(1.-rr)*(1.-rr),1.,core)*(1.-smoothstep(.89,1.,abs(local.x)));
  }else if(detail.y<-.5){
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
function boltGeometry(){
  const b=new Forge(),shaft=[0x6a6151,finish.polymer],fletching=[0xca5d32,finish.paint]
  b.tube(shaft,0,0,-213,214,4.1,9)
  b.turn([0x797c81,finish.steel],0,0,[[209,6],[222,6],[241,.4]],8)
  b.plate(fletching,0,2,[[-205,14],[-205,-14],[-154,-4],[-154,4]],.43)
  b.block(fletching,0,0,-182,22,2,46,.35)
  return b.geometry()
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
    this.props=[]
    this.muzzle=new T.Vector3()
  }
  // Sample fixed local offsets once so pausing, frame pacing and world
  // rebasing cannot make the particles jump to a different distribution.
  offsets(e){
    if(!this.samples.has(e)){
      const r=random(e.seed??hash(e.source))
      this.samples.set(e,Array.from({length:82},(_,i)=>{
        const a=i*2.39996+r(-.38,.38)
        return {x:Math.cos(a),z:Math.sin(a),a:r(0,TAU),s:r(.64,1.34),k:r(),b:r()}
      }))
    }
    return this.samples.get(e)
  }
  puff(x,y,z,noise,w,h,angle,heat,r,g,b,opacity){
    if(opacity<=.005||w<=0)return
    if(this.count>=cap){this.omitted++;return}
    const i=this.count++
    this.centre.setXYZW(i,x,y,z,noise)
    this.shape.setXYZW(i,w,h,angle,heat)
    this.ink.setXYZW(i,r,g,b,opacity)
  }
  ribbon(x,y,z,u,v,w,width,r,g,b,opacity){
    if(opacity<=.005)return
    if(this.count>=cap){this.omitted++;return}
    const i=this.count++
    this.centre.setXYZW(i,x,y,z,width)
    this.shape.setXYZW(i,u,v,w,-2)
    this.ink.setXYZW(i,r,g,b,opacity)
  }
  // Up to six active objects. Held, preview and world props share the
  // same bounded cache. The original grenade still uses its instance batch.
  object(e,view,x,y,z){
    const bolt=e.source==='fw190'
    const source=bolt?null:view.props.get(e.source)
    const geo=bolt?(this.bolt??=boltGeometry()):source.geometry
    const material=bolt?view.props.material:source.material
    let mesh=this.props[this.shown++]
    if(!mesh){
      mesh=new T.Mesh(geo,material)
      view.scene.add(mesh);this.props.push(mesh)
    }
    mesh.visible=true;mesh.geometry=geo;mesh.material=material
    const grounded=e.stage==='set'||e.stage==='jump'
    if(e.stage==='set')y+=-geo.boundingBox.min.y-.073
    mesh.position.set(x,y,z)
    if(grounded)mesh.rotation.set(0,Math.PI-(e.heading||0),0)
    else if(e.fast||ordnance[e.source]?.kind==='lob'){
      mesh.rotation.set(-Math.atan2(e.rise,Math.hypot(...e.v)),Math.atan2(e.v[0],e.v[1]),0,'YXZ')
    }else mesh.rotation.set(e.age*9,e.age*5,e.age*3)
    const pulse=!flashesAllowed(view.settings)?.29:.28+.36*Math.sin(e.age*(grounded?6:24))**2
    if(!bolt)this.puff(x,y+.058,z,0,.179,.179,0,-1,1.34,.32,.087,pulse)
    if(bolt)for(let j=1;j<=5;j++){
      const t=.002*j
      if(e.age<t)break
      this.puff(x-e.v[0]*t,y-e.rise*t,z-e.v[1]*t,0,.027,.027,0,-1,.93,.86,.58,.31)
    }
  }
  zone(e,view,x,y,z){
    const d=ordnance[e.source],burn=!d||d.kind==='fire',gas=d?.kind==='gas'
    const life=d?.length||1.41,radius=d?.radius||1.51
    const fade=clamp(e.age*7)*clamp((life-e.age)*1.5)
    const samples=this.offsets(e),wind=view.uniforms.windVelocity.value
    const count=burn?view.quality?32:17:view.quality?21:13
    const light=.38+.62*view.uniforms.day.value
    for(let i=0;i<count;i++){
      const p=samples[i],f=(p.b+e.age*(burn?1.67:.19))%1
      const k=burn?.47+.51*p.k:clamp(e.age*1.8)*(.17+.72*p.k)
      const u=radius*k*p.x+f*wind.x*.063,v=radius*k*p.z+f*wind.y*.063
      const w=(burn?.61+radius*.23:radius*1.13)*p.s*(.69+f*.46)
      const alpha=fade*Math.sin(Math.PI*f)
      if(burn){
        this.puff(x+u,y+.18+f*.96,z+v,p.k,w,w*1.63,p.x*.19,1.24-f,.48,.19,.051,alpha)
        if(i%3===0)this.puff(x+u,y+1+f*1.6,z+v,p.a,w*1.9,w*2.3,p.a+f*.34,0,.26,.24,.23,alpha*.52)
      }else{
        this.puff(x+u,y+.73+f*1.3,z+v,p.a,w,w*.97,p.a+.23*f,0,
          light*(gas?.63:.77),light*(gas?.72:.76),light*(gas?.31:.72),alpha*.94)
      }
    }
  }
  stream(g,view){
    const fx=g.shotFX
    if(!fx||fx.id!==g.equip.gun||fx.id!=='fw188'&&fx.id!=='fw189')return
    const age=g.time-fx.time,fire=fx.id==='fw188'
    if(age<0||age>(fire?.34:.18))return
    const prop=view.eyeView?.active?view.eyeView.prop:view.props.last
    if(!prop)return
    const at=this.muzzle.fromArray(weaponFit(fx.id).muzzle).applyQuaternion(prop.quaternion).add(prop.position)
    const dx=fx.point.p[0]-view.origin[0]-at.x,dz=fx.point.p[1]-view.origin[1]-at.z,dy=fx.point.y-at.y
    const time=view.settings.motion===false||!flashesAllowed(view.settings)?0:g.time
    const n=fire?view.quality?26:16:29
    let px=at.x,py=at.y,pz=at.z
    for(let i=0;i<=n;i++){
      const f=i/n,wave=Math.sin(f*Math.PI)
      const s=Math.sin(i*(fire?1.23:3.73)+time*32)*wave
      const h=Math.cos(i*(fire?.92:4.2)-time*44)*wave
      if(fire){
        const w=(.192+f*1.05)*(1+s*.16)
        const x=at.x+dx*f+s*.17,y=at.y+dy*f+h*.151+wave*.22+age*.43*wave,z=at.z+dz*f+h*.15
        const alpha=clamp((.34-age)*6)*(1-.41*f)
        if(i&&f<.85)this.ribbon(px,py,pz,x,y,z,w*1.21,2.57,1.28-f,.16,alpha*(1-f))
        this.puff(x,y,z,f+time*.43,w,w*1.43,s,1.13-f*.53,.76,.24,.04,alpha)
        if(i%3===0)this.puff(at.x+dx*f,y+.37,at.z+dz*f,f,w*1.62,w*1.87,h,0,.22,.19,.18,alpha*.34)
        px=x;py=y;pz=z
      }else{
        const alpha=clamp(1-age/.18),x=at.x+dx*f+s*.086,y=at.y+dy*f+h*.115,z=at.z+dz*f+h*.085
        if(i)this.ribbon(px,py,pz,x,y,z,.136,.14,1.23,2.87,alpha)
        if(!i||i===n)this.puff(x,y,z,f,.55,.55,0,-1,.51,1.47,2.79,alpha)
        if(i%5===3)this.ribbon(x,y,z,x+s*.13,y-h*.27,z-s*.24,.051,.32,.94,2.41,alpha*.8)
        px=x;py=y;pz=z
      }
    }
  }
  trail(e,view){
    const x=e.p[0]-view.origin[0],z=e.p[1]-view.origin[1],y=e.y
    if(e.stage==='zone'){this.zone(e,view,x,y,z);return}
    if(ordnance[e.source]||e.source==='fw190'){
      this.object(e,view,x,y,z)
      if(e.source!=='fw174')return
    }
    if(!e.fast){
      if(this.pieces.count>=6){this.skippedPieces++;return}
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
    const flashes=flashesAllowed(view.settings)
    this.count=pieces.count=this.shown=0;light.w=0
    this.omitted=this.skippedOutlets=this.skippedPieces=0
    this.stream(g,view)
    view.peerView?.drawBursts?.(this,view,g)
    for(const e of g.effects.flying)if(dist2(e.p,g.p)<140**2)this.trail(e,view)
    for(let i=this.shown;i<this.props.length;i++)this.props[i].visible=false
    drawMountTraces(this,view,g,cap)
    let best=0
    for(const e of g.effects.blasts){
      const age=g.time-e.time,d=dist2(e.p,g.p),k=e.size
      if(age<0||age>3.4||d>140**2)continue
      const x=e.p[0]-view.origin[0],z=e.p[1]-view.origin[1],y=e.y
      const heat=flashes?Math.exp(-age*4.04)*k:0
      if(heat/(4+d)>best){best=heat/(4+d);light.set(x,y+.74,z,heat*7.4)}
      const samples=this.offsets(e)
      const wet=e.wet
      const ambient=.46+.54*view.uniforms.day.value
      if(e.kind==='flash'||e.kind==='stun'||e.kind==='concuss'){
        if(age<.7){
          const fade=clamp(1-age/.7),flash=e.kind==='flash'
          const r=(1-fade**3)*k*4.3
          if(flashes)this.puff(x,y+.38,z,0,6*k,5*k,0,-1,1.7,1.86,2.42,clamp(1-age/.18))
          for(let i=0;i<28;i++){
            const p=samples[i],w=(.53+age*1.8)*p.s
            this.puff(x+r*p.x,y+.28+age*p.b,z+r*p.z,p.a,w,w*.68,p.a,0,
              flash?.86:.61,flash?.88:.54,flash?.96:.42,fade*(flashes?.8:.25))
          }
        }
        continue
      }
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
      // Keep the skirt and smoke as a location cue without the incandescent core.
      if(!flashes)continue
      for(let i=40;i<(view.quality===0?49:57);i++){
        const p=samples[i],t=age-p.k*.09
        if(t<=0)continue
        const life=t/(.34+p.b*.54)
        const r=k*(1-Math.exp(-t*10.2))*p.s*1.57,w=k*(1.33+clamp(t*7)*1.97)*p.s
        this.puff(x+p.x*r,y+.21+t*(2+2*p.k),z+p.z*r,i+t*.014,w,w,p.a+t*1.46,1.27-life*1.16,
          .29,.128,.05,clamp(1-life*life))
      }
      if(age<.28){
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
      for(const s of t.d.outlets){
        if(this.count<cap)this.chimney(view,g,s)
        else this.skippedOutlets++
      }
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
