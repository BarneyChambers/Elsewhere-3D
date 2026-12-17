import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {BufferGeometry,BufferAttribute,DoubleSide,DynamicDrawUsage,Mesh,Points,ShaderMaterial} from 'three'
import {add,normal,dist,dist2,random,clamp,facing,mix,turn} from './geo.js'
import {vehicleFit} from './vehicle-surface.js'
import {wheelSteer} from './tyres.js'
import {pressure} from './loose-props.js'
import {roadContact} from './road-grip.js'

// World positions stay in double precision until rebased for the current
// view. No per-wheel meshes or render targets. The two small buffers have
// fixed upper bounds even with many hours of driving in the same save.
const strokes=720,particles=208,waterLimit=594
const trackVertex=`
attribute vec4 ink;
varying vec4 tread;
varying float visibility;
void main(){
 vec4 q=viewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*q;
 tread=ink;
 visibility=1.-smoothstep(37.,78.,-q.z);
}`
const trackFragment=`
uniform float day;
uniform float time;
uniform sampler2D cloud;
varying vec4 tread;
varying float visibility;
void main(){
 float x=tread.x,y=tread.y;
 if(tread.w>2.5){
   vec2 axis=vec2(.083,.146);
   float noise=texture(cloud,tread.xy*.23).g;
   float edge=1.-smoothstep(.734,1.04,length(tread.xy)+.37*(noise-.4));
   float wave=sin(47.*length(tread.xy-axis)-time*13.+noise*2.);
   float echo=sin(length(tread.xy+axis.yx)*53.-time*14.7);
   float light=pow(max(0.,wave*echo),6.)*(.163+.87*noise);
   vec3 pool=mix(vec3(.043,.101,.142),vec3(.51,.738,.866),.52*noise+light);
   gl_FragColor=vec4(pool*(.27+.73*day),edge*tread.z*visibility);
   return;
 }
 float edge=1.-smoothstep(.68,.997,abs(x));
 float fleck=texture(cloud,vec2(x*.054,y*.37)).r;
 float rib=1.-smoothstep(.07,.161,abs(fract(x*1.8)-.5));
 float bars=1.-smoothstep(.19,.34,abs(fract(y*8.+.313*abs(x))-.5));
 float print=1.-.27*rib-.194*bars;
 float alpha=visibility*tread.z*edge*print*(.47+.83*fleck);
 vec3 rubber=vec3(.027,.023,.026);
 if(tread.w>.5)rubber=vec3(.087,.061,.033);
 if(tread.w>1.5)rubber=mix(vec3(.252,.315,.401),vec3(.877,.932,.969),smoothstep(.59,.91,x));
 gl_FragColor=vec4(rubber*(.35+.65*day),alpha);
}`
const sprayVertex=`
uniform float screenHeight;
attribute vec4 tone;
attribute vec3 profile;
varying vec4 shade;
varying vec2 tuft;
void main(){
 vec4 q=viewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*q;
 gl_PointSize=clamp(screenHeight*projectionMatrix[1][1]*profile.x/max(.247,-q.z),1.28,192.);
 shade=vec4(tone.xyz,tone.a*smoothstep(.213,.979,-q.z));
 tuft=profile.yz;
}`
const sprayFragment=`
uniform float day;
uniform sampler2D cloud;
varying vec4 shade;
varying vec2 tuft;
void main(){
 vec2 q=gl_PointCoord-.5;
 float r=length(q);
 float a=shade.a;
 float lum=.258+.742*day;
 if(tuft.x<.5){
   float billow=texture(cloud,q*.158+tuft.y).g;
   a*=smoothstep(.192,.729,billow)*(1.-smoothstep(.048,.51,r));
 }else if(tuft.x>3.5){
   float current=texture(cloud,q*vec2(.41,.09)+vec2(0.,tuft.y)).g;
   float arc=length(vec2(q.x*(.97+.73*current),q.y*.87));
   a*=1.-smoothstep(.104,.48,arc);
   lum*=.78+current*.61;
 }else if(tuft.x<1.5){
   a*=1.-smoothstep(.19,.469,r);
 }else{
   float cs=cos(tuft.y),sn=sin(tuft.y);
   q=mat2(cs,sn,-sn,cs)*q;
   float flake=max(abs(q.y)*1.5,abs(q.x)+q.y*.56);
   a*=1.-smoothstep(.28,.443,flake);
   if(tuft.x>2.5)lum=1.;
 }
 gl_FragColor=vec4(shade.rgb*lum,a);
}`
function layer(view,limit,attributes,vert,frag,sprites=false){
  const geometry=new BufferGeometry()
  for(const [name,size] of Object.entries(attributes)){
    const a=new BufferAttribute(new Float32Array(limit*size),size).setUsage(DynamicDrawUsage)
    geometry.setAttribute(name,a)
  }
  const material=new ShaderMaterial({vertexShader:vert,fragmentShader:frag,uniforms:view.uniforms,
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    polygonOffset:!sprites,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  const mesh=sprites?new Points(geometry,material):new Mesh(geometry,material)
  mesh.visible=false;mesh.frustumCulled=false
  mesh.renderOrder=sprites?4:0
  view.scene.add(mesh)
  return mesh
}
function upload(mesh,count){
  mesh.visible=count>0
  mesh.geometry.setDrawRange(0,count)
  if(count)for(const a of Object.values(mesh.geometry.attributes)){
    a.clearUpdateRanges()
    a.addUpdateRange(0,count*a.itemSize)
    a.needsUpdate=true
  }
}
const water=[.639,.734,.801],frost=[.867,.908,.959],grit=[.337,.248,.136],
  rubber=[.397,.395,.383],exhaust=[.687,.698,.691],carbon=[.081,.074,.066],
  shards=[[.051,.048,.042],[.417,.472,.5],[.621,.738,.824],[1.42,.498,.091]],
  bark=[[.213,.145,.091],[.413,.261,.149],[.786,.627,.406]]
const wake={snow:frost,gravel:[.517,.425,.331],grass:[.287,.291,.099],sand:[.767,.605,.376],mud:grit}

export class RoadEffects{
  constructor(view){
    this.tracks=layer(view,strokes*6+96,{position:3,ink:4},trackVertex,trackFragment)
    this.spray=layer(view,particles+waterLimit,{position:3,tone:4,profile:3},sprayVertex,sprayFragment,true)
    this.clear(null)
  }
  clear(scene){
    this.scene=scene;this.time=-1;this.last=null;this.event=null;this.lens=null
    this.marks=[];this.drops=[]
    this.wheels=[null,null,null,null]
    this.burning=null;this.scuffs=[null,null,null,null]
    this.r=random(72157);this.idle=-1;this.smoke=-1;this.throwAt=[0,0,0,0]
  }
  puff(g,p,y,speed,lift,life,size,color,opacity,shape=0){
    const floor=shape?g.space.height(p)+.015:y-1
    const angle=this.r(-3.14,3.14)
    this.drops.push({p,y,speed,lift,life,size,color,opacity,shape,angle,floor,t:g.time})
    if(this.drops.length>particles)this.drops.shift()
  }
  crash(g,c){
    const r=this.r
    for(let i=0;i<9+Math.ceil(c.intensity*24);i++){
      const arrow=add([0,0],c.out,r(.67,4.3)*c.intensity)
      const speed=add(arrow,normal(c.out),r(-6,6)*(.38+.62*c.intensity))
      const shape=!c.tree&&i%5===0&&c.intensity>.55?3:2
      const color=c.tree?bark[r.int(0,2)]:shape===3?shards[3]:shards[r.int(0,2)]
      this.puff(g,c.p,c.y+r(-.22,.31),speed,r(.65,4.82),r(.52,1.57),r(.013,.069),color,.97,shape)
      if(i%4===0)this.puff(g,c.p,c.y-.17,speed,r(.27,1.19),r(.56,1.26),r(.282,.726),c.tree?bark[2]:rubber,.58)
    }
  }
  tyre(g,v,i,p,axis,travel,wind,quality,width){
    const sp=g.space
    const load=clamp((v.supported?.[i]??.25)*5)
    if(!sp.get(p)||load<.03){this.wheels[i]=null;return}
    const rear=i<2,speed=g.speed,wet=clamp(((g.wet||0)-.19)*1.49)
    const surface=roadContact(sp,p,g.packSnow>.48,wet>.78,v.y).name
    const rough=surface!=='asphalt',snow=surface==='snow'
    const slip=rear?v.slip:Math.max(v.brake&&!v.handbrake?.73:0,v.slip*(v.handbrake?.24:.71))
    const ink=load*(rough?(snow?.674:.412)+.22*slip:clamp((slip-.141)*1.04)*(.748-.314*wet))
    const prev=this.wheels[i]
    if(ink>.028&&(rear||slip>.32)){
      const w=width??(rear?.127:.113)
      const edge=sign=>{
        const at=add(p,axis,sign*w)
        const y=sp.get(at)?sp.height(at,v.y):sp.height(p,v.y)
        return [at[0],y+.016,at[1],sign,travel]
      }
      const mark={left:edge(-1),right:edge(1),p,ink}
      if(prev&&dist2(prev.p,p)<1.82){
        this.marks.push({a:prev,b:mark,t:g.time,span:rough?snow?72:48:wet>.5?13:36,kind:snow?2:rough?1:0})
        if(this.marks.length>strokes)this.marks.shift()
      }
      this.wheels[i]=mark
    }else this.wheels[i]=null
    if(speed<3.15||g.time<this.throwAt[i])return
    const amount=load*clamp(speed/22)*(rough?.86:Math.max(wet*.94,clamp((slip-.378)*1.86)))
    if(amount<.108||!rear&&slip<.5)return
    // Fine mist and individual droplets leave the spinning tyre along
    // different trajectories. Rear tyres raise the main plume.
    this.throwAt[i]=g.time+(.091-.021*quality)*mix(2.4,.82,amount)
    const sign=i%2?1:-1,r=this.r
    const tangent=add(add([0,0],v.u,v.v*r(.051,.121)),axis,sign*r(.62,2.27)+v.lateral*.22)
    const side=add(tangent,wind,.165)
    const hue=wake[surface]||(wet>.271?water:rubber)
    const y=sp.height(p,v.y)+.112
    this.puff(g,p,y,side,r(.32,1.11),r(.42,.964),r(.363,.73),hue,(.224+.615*amount)*(rear?1:.53))
    if(!rough&&wet<.29)return
    const n=quality+(speed>16?2:1)
    for(let j=0;j<n;j++){
      const q=add(tangent,axis,sign*r(.9,3.35))
      this.puff(g,p,y,q,r(.51,3.13),r(.203,.548),r(.006,.024),hue,.89,rough&&!snow?2:1)
    }
  }
  burnout(g,v,fit,side,wind,quality){
    const r=this.r,sp=g.space,intensity=v.burnout
    const wet=clamp(((g.wet||0)-.19)*1.49)
    if(this.burning!==v){this.scuffs.fill(null);this.burning=v}
    for(let i=0;i<4;i++){
      if(!(v.burnAxles&(1<<(i>>1)))||g.time<this.throwAt[i]||!v.supported[i])continue
      const sign=i%2?1:-1
      const p=add(add(v.p,v.u,fit.axle[i>>1]),side,sign*(fit.z-.11))
      if(!sp.get(p))continue
      const y=sp.height(p,v.y),surface=roadContact(sp,p,g.packSnow>.48,wet>.78,y).name
      const angle=i<2?0:wheelSteer(v.wheelAngle,fit,sign)
      const along=facing(v.yaw+angle),across=normal(along)
      // Refresh a single short contact patch until the car moves.
      const mark=this.scuffs[i]
      if(!mark||dist2(mark.a.p,p)>.23**2){
        const end=x=>{
          const at=add(p,along,x)
          const edge=z=>{
            const q=add(at,across,z*.145)
            return [q[0],(sp.get(q)?sp.height(q,v.y):y)+.017,q[1],z,x]
          }
          return {p:at,left:edge(-1),right:edge(1),ink:.79-.34*wet}
        }
        this.scuffs[i]={a:end(-.163),b:end(.163),t:g.time,span:wet>.5?15:45,
          kind:surface==='asphalt'?0:surface==='snow'?2:1}
        this.marks.push(this.scuffs[i])
        if(this.marks.length>strokes)this.marks.shift()
      }else mark.t=g.time
      this.throwAt[i]=g.time+(.092-.014*quality)*(.76+.77*(1-intensity))
      const speed=add(add(add([0,0],wind,.23),along,r(-2.47,-.51)),across,sign*r(.22,1.45))
      const color=wake[surface]||(wet>.32?water:exhaust)
      this.puff(g,p,y+.117,speed,r(.61,1.54),r(.85,1.56),r(.55,1.12),color,intensity*.81)
      if(wake[surface]||wet>.32){
        for(let j=0;j<quality+1;j++)this.puff(g,p,y+.109,add(speed,along,r(-3,-.66)),
          r(.74,3.57),r(.29,.59),r(.013,.032),color,.95,wake[surface]?2:1)
      }
    }
  }
  emit(view,g,v){
    const w=view.uniforms.windVelocity.value
    const side=normal(v.u),wind=[w.x,w.y],fit=vehicleFit[v.model||0]
    const bike=isBike(v)&&coachPlan(v)
    const lift=v.y+(v.tumble?0:v.ride||0),r=this.r
    if(!bike.pedal&&!bike.electric&&!v.tumble&&v.hp>0&&v.fuel>0&&g.speed<12&&g.time>this.idle){
      const p=bike?add(add(v.p,v.u,bike.rear-.14),side,bike.pegZ):add(add(v.p,v.u,-2.206),side,-.451)
      const temp=g.degrees??12
      this.puff(g,p,lift+.21-2.206*Math.sin(v.pitch||0),add(add([0,0],wind,.18),v.u,-.662),.193,
        r(.43,1.22),r(.21,.46),exhaust,clamp(.31-temp*.014,.043,.52)*(1-g.speed/12))
      this.idle=g.time+r(.085,.176)
    }
    if(!bike&&v.hp<42&&g.time>this.smoke){
      const p=add(add(v.p,v.u,1.67),side,r(-.42,.16))
      const bad=1-v.hp/42
      this.puff(g,p,lift+.9+1.66*Math.sin(v.pitch||0),add(add([0,0],v.u,.091*v.v),wind,.247),
        r(1.05,1.81),r(1.2,1.87),r(.396,.994),bad>.47?carbon:rubber,.22+.75*bad)
      this.smoke=g.time+mix(.149,.053,bad)
    }
    if(v.burnout>.16&&v.hp&&v.fuel&&!v.airborne&&!v.tumble){
      this.burnout(g,v,fit,side,wind,view.quality)
      this.wheels.fill(null);this.last=null
      return
    }
    this.burning=null
    if(!this.last||this.last.id!==v.id||dist2(v.p,this.last.p)>8**2||v.airborne||v.tumble||g.speed<.31){
      this.wheels.fill(null)
      this.last={id:v.id,p:v.p.slice(),yaw:v.yaw,travel:0}
      return
    }
    const length=dist(v.p,this.last.p)
    if(length<.258)return
    const count=Math.ceil(length/.542),delta=turn(this.last.yaw,v.yaw)
    for(let k=1;k<=count;k++){
      const a=k/count,u=facing(this.last.yaw+delta*a),axis=normal(u)
      const p=[mix(this.last.p[0],v.p[0],a),mix(this.last.p[1],v.p[1],a)]
      if(bike){
        const along=this.last.travel+a*length
        this.tyre(g,v,0,add(p,u,bike.rear),axis,along,wind,view.quality,bike.width*.5)
        this.tyre(g,v,2,add(p,u,bike.front),axis,along,wind,view.quality,bike.frontWidth*.5)
        if(bike.sidecar)this.tyre(g,v,1,add(add(p,u,bike.rear+.308),axis,bike.sideZ+.396),axis,along,wind,view.quality,bike.width*.5)
        continue
      }
      for(let i=0;i<4;i++){
        const q=add(add(p,u,fit.axle[i>>1]),axis,(i%2?1:-1)*(fit.z-.11))
        this.tyre(g,v,i,q,axis,this.last.travel+a*length,wind,view.quality)
      }
    }
    this.last.p=v.p.slice();this.last.yaw=v.yaw;this.last.travel+=length
  }
  // Reuse the spray buffer. Each droplet follows the same pressure curve
  // across frames, so a paused photo or a slow frame does not pulse the jet.
  fountain(g,origin,n,wind){
    const {position,tone,profile}=this.spray.geometry.attributes
    const dx=wind.x,dz=wind.y
    for(const f of g.leaks){
      const d=dist2(f.p,g.p)
      if(d>57**2)continue
      const time=g.time-f.at,force=pressure(g,f)
      if(force<=0)continue
      const x=f.p[0]-origin[0],z=f.p[1]-origin[1]
      const rate=force*(.949+.039*Math.sin(time*8.4)+.012*Math.sin(time*23.8))
      // A continuous core, a misty crown and a wider fan of droplets.
      // The column grows with the leading water at the moment of rupture.
      const reach=Math.min(rate*2.02,time*5.81)
      const steps=d>20**2?18:31
      for(let i=0;i<steps&&n<particles+waterLimit;i++){
        const u=i/steps,a=2.77*i+time*8.26
        const radius=u*u*.148*rate,drift=radius*.14
        position.setXYZ(n,x+dx*drift+radius*Math.sin(a),f.y+reach*u,z+dz*drift+radius*Math.cos(a))
        const spec=.757+.162*Math.sin(i*.59-time*22.37)
        tone.setXYZW(n,spec*.7,spec*.94,spec*1.12,force*(.82-.43*u))
        profile.setXYZ(n++,(.087+u*.077)*(.56+.44*force),4,i*.023-time*.43)
      }
      const height=d>31**2?77:d>15**2?151:261
      for(let i=0;i<height&&n<particles+waterLimit;i++){
        const wide=i%4===2,foam=i%5===0
        const angle=i*2.39996
        const arc=(wide?3.71:7.16)*(.94+.12*Math.sin(199*i))*Math.sqrt(rate)
        const life=.204*arc
        const t=(time+life*((i*.42371)%1))%life
        if(t>time)continue
        const r=.041+t*(wide?2.12:.29+.342*Math.cos(i*.147))
        const y=arc*t-4.905*t*t
        const spread=foam?.073+t*.112:wide?.021:.025+.023*(1-t/life)
        position.setXYZ(n,x+Math.cos(angle)*r+dx*t*t*.025,f.y+y,z+Math.sin(angle)*r+dz*t*t*.025)
        const c=.88+.116*Math.cos(i*.53+time*3)
        tone.setXYZW(n,c*.73,c*.916,c*1.09,force*(foam?.35:wide?.79:.64))
        profile.setXYZ(n++,spread,foam?0:1,angle)
      }
    }
    return n
  }
  draw(view,game){
    const g=game.photo?.game||game,now=g.time
    const [ox,oz]=view.origin
    if(this.scene!==g||now<this.time)this.clear(g)
    if(!game.photo&&this.time!==now){
      const v=g.vehicles[g.driving]
      if(v)this.emit(view,g,v)
      else this.last=null
      if(g.lensImpact&&this.lens!==g.lensImpact&&now-g.lensImpact.time<.22){
        this.lens=g.lensImpact
        this.crash(g,this.lens)
      }
      if(g.carImpact&&this.event!==g.carImpact&&now-g.carImpact.time<.22){
        this.event=g.carImpact
        this.crash(g,this.event)
      }
    }
    this.time=now
    if(!this.marks.length&&!this.drops.length&&!g.leaks?.size){
      this.tracks.visible=this.spray.visible=false
      return
    }
    const {position,ink}=this.tracks.geometry.attributes
    let n=0,m=0
    const vertex=(q,alpha,kind)=>{
      position.setXYZ(n,q[0]-ox,q[1],q[2]-oz)
      ink.setXYZW(n++,q[3],q[4],alpha,kind)
    }
    for(const mark of this.marks){
      const age=(now-mark.t)/mark.span
      if(age>=1)continue
      this.marks[m++]=mark
      const {a,b,kind}=mark
      if(dist2(a.p,game.p)>86**2)continue
      const fade=clamp(3*(1-age)),u=a.ink*fade,v=b.ink*fade
      vertex(a.left,u,kind);vertex(a.right,u,kind);vertex(b.right,v,kind)
      vertex(b.right,v,kind);vertex(b.left,v,kind);vertex(a.left,u,kind)
    }
    this.marks.length=m
    if(g.leaks?.size)for(const f of g.leaks){
      if(n+24>position.count||dist2(f.p,g.p)>37**2)continue
      const radius=1.67*clamp((g.time-f.at)*.57),alpha=.73*clamp(pressure(g,f)*4)
      const pool=(x,z)=>{
        const p=[f.p[0]+x*radius,f.p[1]+z*radius]
        const y=g.space.get(p)?g.space.height(p):f.y-.17
        vertex([p[0],y+.017,p[1],x,z],alpha,3)
      }
      for(let j=0;j<8;j++){
        pool(0,0)
        for(let k=j;k<=j+1;k++)pool(Math.cos(k*.785398)*1.14,Math.sin(k*.785398)*1.14)
      }
    }
    upload(this.tracks,n)
    const {position:points,tone,profile}=this.spray.geometry.attributes
    n=m=0
    for(const puff of this.drops){
      const age=now-puff.t,k=age/puff.life
      if(k>=1)continue
      this.drops[m++]=puff
      const {p,y,speed,lift,size,color,opacity,shape,angle,floor}=puff
      const y1=y+lift*age-(shape?6.31*age*age:0)
      const end=shape&&y1<floor
      if(end&&shape!==2)continue
      const start=end?(lift+Math.sqrt(lift*lift+25.24*Math.max(0,y-floor)))/12.62:age
      const advect=shape?start:age*(1-k*.23)
      points.setXYZ(n,p[0]+speed[0]*advect-ox,Math.max(floor,y1),p[1]+speed[1]*advect-oz)
      const alpha=opacity*(shape?clamp(4-4*k):clamp(.294+6*k)*(1-k)**1.46)
      tone.setXYZW(n,color[0],color[1],color[2],alpha)
      profile.setXYZ(n++,shape?size:size*(.421+1.48*k),shape,angle+(shape?start*angle*5:.046*k))
    }
    if(g.leaks?.size)n=this.fountain(g,view.origin,n,view.uniforms.windVelocity.value)
    this.drops.length=m;upload(this.spray,n)
  }
}
