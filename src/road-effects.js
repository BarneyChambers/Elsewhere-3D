import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {flashesAllowed} from './display-options.js'
import {airborneLight} from './lamp-field.js'
import {MINUTES_PER_SECOND} from './climate.js'
import {BufferGeometry,BufferAttribute,DoubleSide,DynamicDrawUsage,Mesh,Points,ShaderMaterial} from 'three'
import {add,normal,dist,dist2,random,clamp,facing,mix,turn} from './geo.js'
import {runningGear} from './vehicle-surface.js'
import {wheelSteer} from './tyres.js'
import {pressure} from './loose-props.js'
import {roadBed,roadHits,pegMotion,groundRate,poolRadius,poolWetness} from './road-plume.js'
import {poolRim} from './road-water.js'
import {sidecarTyre} from './cycles/contact.js'
import {tyreTransfer,transferFragment} from './tyre-transfer.js'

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
 if(tread.w>2.5&&tread.w<3.5){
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
 ${transferFragment}
 // A peg cuts a groove without a tyre pattern. Packed snow leaves pale
 // shoulders, hard pavement a narrow score with intermittent highlights.
 if(tread.w>3.5){
   float d=abs(x+.16*(fleck-.5));
   float side=smoothstep(.28,.79,d);
   float line=1.-smoothstep(.055,.23,d);
   float flecks=smoothstep(.21,.63,fleck);
   vec3 colour=mix(vec3(.04,.039,.041),vec3(.42,.407,.37),line*flecks);
   if(tread.w>5.5)colour=mix(vec3(.194,.257,.321),vec3(.92,.964,.985),side);
   else if(tread.w>4.5)colour=mix(vec3(.087,.047,.021),vec3(.453,.334,.195),side*flecks);
   float alpha=visibility*tread.z*edge*(.53+.47*flecks);
   gl_FragColor=vec4(colour*(.31+.69*day),alpha);
   return;
 }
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
uniform float screenHeight,day;
${airborneLight}
varying vec3 sprayLight;
attribute vec4 tone;
attribute vec4 profile;
varying vec4 shade;
varying vec2 tuft;
varying vec3 trail;
void main(){
 vec4 q=viewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*q;
 float extent=profile.x;
 trail=vec3(1.,0.,0.);
 // Point coordinates face the eye, so project the velocity in each
 // camera, including reflections. End-on sparks become small embers.
 if((profile.y>1.1&&profile.y<1.5)||(profile.y>2.5&&profile.y<3.5)){
   vec3 axis=mat3(viewMatrix)*vec3(cos(profile.z),profile.w,sin(profile.z));
   vec2 projected=axis.xy+q.xy*(axis.z/max(.22,-q.z));
   float span=length(projected);
   if(span>.0001)trail.xy=projected*vec2(1.,-1.)/span;
   trail.z=clamp(span/length(axis),0.,1.);
   extent*=mix(.39,1.,trail.z);
 }
 gl_PointSize=clamp(screenHeight*projectionMatrix[1][1]*extent/max(.247,-q.z),1.28,192.);
 shade=vec4(tone.xyz,tone.a*smoothstep(.213,.979,-q.z));
 tuft=profile.yz;
 // The hot metal streaks supply their own light.
 bool spark=profile.y>2.5&&profile.y<3.5;
 sprayLight=!spark&&day<.92&&shade.a>.0?vehicleScatter(position):vec3(.0);
}`
const sprayFragment=`
uniform float day;
uniform sampler2D cloud;
varying vec3 sprayLight;
varying vec4 shade;
varying vec2 tuft;
varying vec3 trail;
void main(){
 vec2 q=gl_PointCoord-.5;
 float r=length(q);
 float a=shade.a;
 float lum=.258+.742*day;
 vec3 colour=shade.rgb;
 if(tuft.x<.5){
   float billow=texture(cloud,q*.158+tuft.y).g;
   a*=smoothstep(.192,.729,billow)*(1.-smoothstep(.048,.51,r));
 }else if(tuft.x>3.5){
   float current=texture(cloud,q*vec2(.41,.09)+vec2(0.,tuft.y)).g;
   float arc=length(vec2(q.x*(.97+.73*current),q.y*.87));
   a*=1.-smoothstep(.104,.48,arc);
   lum*=.78+current*.61;
 }else if(tuft.x>2.5){
   float u=dot(q,trail.xy);
   float v=abs(dot(q,vec2(-trail.y,trail.x)));
   float heat=smoothstep(-.44,.29,u);
   float w=mix(.23,.087,trail.z)*(.48+.52*heat);
   float edge=length(vec2(max(0.,abs(u)-.31),v));
   float glow=1.-smoothstep(.35*w,w,edge);
   a*=glow*(.19+.81*heat);
   colour=mix(shade.rgb*.59,vec3(1.46,.94,.38),heat);
   lum=1.;
 }else if(tuft.x>1.1&&tuft.x<1.5){
   float u=dot(q,trail.xy);
   float v=dot(q,vec2(-trail.y,trail.x));
   a*=1.-smoothstep(.13,.46,length(vec2(u,v*(1.+1.6*trail.z))));
   lum*=.87+.25*smoothstep(-.17,.28,u);
 }else if(tuft.x<1.5){
   a*=1.-smoothstep(.19,.469,r);
 }else{
   float cs=cos(tuft.y),sn=sin(tuft.y);
   q=mat2(cs,sn,-sn,cs)*q;
   float flake=max(abs(q.y)*1.5,abs(q.x)+q.y*.56);
   a*=1.-smoothstep(.28,.443,flake);
 }
 gl_FragColor=vec4(colour*(vec3(lum)+sprayLight),a);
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
const dropLimits=[88,148,particles]
const frameLimits=[38,78,126],jetLimits=[176,352,waterLimit]
const density=[.45,.73,1]
const wetRoad=bed=>bed.name==='asphalt'&&bed.wet>.24
const bright=bed=>bed.name==='asphalt'&&bed.wet<=.24
const lightSoil=bed=>bed.name==='gravel'||bed.name==='sand'
const looseColour=bed=>wake[bed.name]||(wetRoad(bed)?water:rubber)

// Allow the outer spray to enter the frame before its source. Ground
// traces survive a camera turn, but never replay a burst we missed.
function inView(view,p,y,radius){
  if(!view.project)return true
  const point=view.project(p,y)
  if(!point)return false
  const pad=Math.min(.56,radius/Math.max(1,point.d??20))
  return Math.abs(point.x-.5)<.5+pad&&Math.abs(point.y-.5)<.5+pad
}

// Drape each edge over the crossfall. The guard at a deck boundary
// keeps a groove or tread from stretching down the side of a bridge.
function trackEdge(space,p,y,k,t){
  const h=space.get(p)?space.height(p,y):y
  return [p[0],(Math.abs(h-y)<.19?h:y)+.016,p[1],k,t]
}
function treadMark(space,p,y,axis,width,travel,ink,surface,kind){
  const edge=sign=>trackEdge(space,add(p,axis,sign*width),y,sign,travel)
  return {left:edge(-1),right:edge(1),p,ink,surface,y,kind}
}

export class RoadEffects{
  constructor(view){
    this.tracks=layer(view,strokes*6+96,{position:3,ink:4},trackVertex,trackFragment)
    this.spray=layer(view,particles+waterLimit,{position:3,tone:4,profile:4},sprayVertex,sprayFragment,true)
    this.clear(null)
  }
  clear(scene){
    this.scene=scene;this.time=-1;this.last=null;this.event=null;this.lens=null
    this.space=scene?.space;this.clock=scene?.clock;this.lastHit=0
    upload(this.tracks,0);upload(this.spray,0)
    this.marks=[];this.drops=[];this.jets=[]
    this.slides=new WeakMap();this.loose=new WeakMap()
    this.wheels=[null,null,null,null]
    this.film=null
    this.burning=null;this.scuffs=[null,null,null,null]
    this.r=random(72157);this.idle=-1;this.smoke=-1;this.throwAt=[0,0,0,0]
  }
  puff(g,p,y,speed,lift,life,size,color,opacity,shape=0,level,wind=0,at=g.time){
    if(!this.motion||!this.allowance)return
    this.allowance--
    const floor=shape?(level??g.space.height(p))+.015:y-1
    const length=shape?Math.hypot(speed[0],speed[1]):0
    const grade=shape&&this.quality?groundRate(g.space,p,floor-.015,speed,length):0
    const up=lift-grade
    const flight=shape?(up+Math.sqrt(up*up+19.62*Math.max(0,y-floor)))/9.81:Infinity
    const streak=shape===3||shape===1&&color===water
    const angle=streak?Math.atan2(speed[1],speed[0]):this.r(-3.14,3.14)
    const driftX=wind*(this.wind.x||0),driftZ=wind*(this.wind.y||0)
    this.drops.push({p,y,speed,lift,life,size,color,opacity,shape,angle,floor,driftX,driftZ,t:at,grade,flight,length,streak})
    if(this.drops.length>this.limit)this.drops.shift()
  }
  crash(g,c,view){
    if(!c.p||dist2(g.p,c.p)>56**2)return
    const visible=this.motion&&inView(view,c.p,c.y??c.level,1.86)
    if(!visible&&c.kind!=='land')return
    const bed=roadBed(g,c.p,c.level??c.y)
    if(!bed||Math.abs(bed.y-(c.level??c.y))>1.75)return
    const r=this.r,power=clamp(c.intensity),detail=density[this.quality]
    if(c.kind==='land'&&bed.name!=='asphalt')this.imprint(g,c,bed,power)
    if(!visible)return
    if(c.kind==='land'){
      const n=Math.ceil((4+power*14)*detail)
      this.contact(g,bed,c.p,c.velocity,power,n,true,c.time)
      return true
    }
    const wind=bed.covered?0:1
    const count=Math.ceil((9+power*24)*detail*(c.pedal?.42:1))
    const hot=this.flashes&&!c.tree&&!c.pedal&&power>.55&&bright(bed)
    const axis=normal(c.out)
    for(let i=0;i<count&&this.allowance;i++){
      const arrow=add([0,0],c.out,r(.67,4.3)*power)
      const speed=add(arrow,axis,r(-6,6)*(.38+.62*power))
      const shape=hot&&i%5===0?3:2
      const color=c.tree?bark[r.int(0,2)]:shape===3?shards[3]:shards[r.int(0,2)]
      this.puff(g,c.p,Math.max(bed.y+.04,c.y+r(-.22,.31)),speed,r(.65,4.82)*(.57+.43*power),
        r(.52,1.57),r(.013,.069),color,.97,shape,bed.y,.015*wind,c.time)
      if(i%5===0&&(bright(bed)||c.tree))this.puff(g,c.p,c.y-.11,speed,r(.27,1.19),r(.56,1.26),
        r(.253,.62),c.tree?bark[2]:rubber,.25+.23*power,0,bed.y,.22*wind,c.time)
    }
    if(!bright(bed))this.contact(g,bed,c.p,add([0,0],c.out,power*5),power,Math.ceil(count*.42),true,c.time)
    return true
  }
  // Even a stationary bike stamps the low support into soft ground.
  // Leave this first dent separate from any score after the rebound.
  imprint(g,c,bed,power){
    const speed=Math.hypot(...c.velocity),snow=bed.name==='snow'
    const u=speed>.9?add([0,0],c.velocity,1/speed):c.axis
    const side=normal(u),width=(snow?.111:.083)*(.51+.49*power)
    const end=k=>{
      const p=add(c.p,u,k*(.051+.091*power))
      const y=g.space.get(p)?g.space.height(p,bed.y):bed.y
      if(Math.abs(y-bed.y)>.13)return
      const edge=j=>trackEdge(g.space,add(p,side,j*width),y,j,k*.13)
      return {p,left:edge(-1),right:edge(1),ink:.42+.38*power}
    }
    const a=end(-1),b=end(1)
    if(!a||!b)return
    this.marks.push({a,b,t:c.time,span:snow?38:26,kind:snow?2:1,cut:true})
    if(this.marks.length>strokes)this.marks.shift()
  }
  // A landing throws material outwards. During a skid most of the ejected
  // material keeps a fraction of the peg's velocity, including yaw motion.
  contact(g,bed,p,vector,power,count,landing,at,prev,budget){
    const r=this.r,wind=bed.covered?0:1
    const snow=bed.name==='snow',wet=wetRoad(bed),loose=lightSoil(bed)
    const hot=this.flashes&&bright(bed)&&power>(landing?.46:.32)
    const turn=r(-3.14,3.14)
    for(let i=0;i<count&&this.allowance;i++){
      // Distribute a long frame over the swept segment, with the correct
      // age at each launch. Slow frames must not bunch all sparks together.
      const fraction=prev?(i+1-prev.credit)/(budget-prev.credit):1
      const from=prev?[mix(prev.p[0],p[0],fraction),mix(prev.p[1],p[1],fraction)]:p
      const floor=prev?mix(prev.y,bed.y,fraction):bed.y
      const born=prev?mix(prev.t,at,fraction):at
      const spark=hot&&(!landing||i%3!==2)
      const shape=spark?3:snow||wet?1:2
      const color=spark?shards[3]:bright(bed)?shards[1]:looseColour(bed)
      const outward=facing(turn+i*2.39996)
      const drift=add([0,0],vector,r(.06,.34))
      const speed=add(drift,outward,r(.39,landing?4.34:1.98)*(.32+.68*power))
      const lift=r(.71,landing?2.93:1.96)*(.41+.59*power)
      this.puff(g,from,floor+.046,speed,lift,r(.22,.52),r(.012,.049),color,.48+.45*power,shape,
        floor,wind*(snow?.32:wet?.073:.014),born)
      if((snow||wet||loose&&bed.wet<.47)&&((prev?.emitted||0)+i)%4===0){
        this.puff(g,from,floor+.066,speed,r(.17,.81),r(.43,.92),r(.13,.42),color,
          (.21+.37*power)*(wet?.72:1),0,floor,wind*(snow?.41:.26),born)
      }
    }
  }
  impacts(g,view){
    const recent=c=>c&&g.time>=c.time&&g.time-c.time<.22
    const hits=roadHits(g)
    const seen=this.lastHit,latest=hits?.at(-1)?.index
    let budget=2+this.quality
    if(latest>seen)for(let i=hits.length-1;i>=0;i--){
      const hit=hits[i]
      if(hit.index<=seen)break
      this.lastHit=latest
      if(!recent(hit)||Math.abs(hit.clock-g.clock)>1+(g.time-hit.time)*this.rate)continue
      if(budget&&this.crash(g,hit,view))budget--
      // A heavy frame can also trigger a cabin jolt from the same strike.
      // Keep the camera response but emit its fragments only once.
      const c=g.carImpact
      if(hit.kind==='strike'&&c?.id===hit.source&&Math.abs(c.time-hit.time)<.06&&dist2(c.p,hit.p)<1.6)this.event=c
    }
    if(this.lens!==g.lensImpact&&recent(g.lensImpact)){
      this.lens=g.lensImpact
      this.crash(g,this.lens,view)
    }
    if(this.event!==g.carImpact&&recent(g.carImpact)){
      this.event=g.carImpact
      this.crash(g,this.event,view)
    }
  }
  // Follow the load-bearing peg, bar or case as it spins around the
  // frame. Sample by distance, so a paused game and a high refresh rate
  // cannot generate more debris. Reuse the tyre and fragment buffers.
  scrape(g,v,visible){
    // At the apex of a rebound angular speed is momentarily zero.
    // The peg is airborne there. Start the cut when contact settles.
    if(v.fall||Math.abs(v.tip||0)<1)return
    const plan=coachPlan(v)
    const contact=pegMotion(v,plan)
    if(!contact)return
    const {p,along,across,velocity:vector}=contact
    const speed=Math.hypot(...vector)
    if(speed<1.3)return
    const prev=this.slides.get(v),length=prev?dist(prev.p,p):0
    if(prev&&length<.24&&g.time-prev.t<.21)return
    const bed=roadBed(g,p,v.y)
    if(!bed||Math.abs(bed.y-v.y)>.51){this.slides.delete(v);return}
    const {y}=bed,wet=wetRoad(bed),snow=bed.name==='snow',rough=bed.name!=='asphalt'
    const strength=clamp(speed/13)*clamp(Math.sqrt(plan.kg/181),.39,1)
    const axis=normal(vector),width=(snow?.091:rough?.065:.033)/speed
    // The rebound can change support from a peg to the handlebar. A
    // line between the two would cut across the middle of the bike.
    const join=prev&&g.time-prev.t<.21&&length<1.6&&Math.abs(y-prev.y)<.39&&prev.surface===bed.name&&
      prev.wet===wet&&prev.flooded===bed.flooded&&
      Math.abs(along-prev.along)<.17&&Math.abs(across-prev.across)<.17
    const travel=join?prev.travel+length:0
    const edge=k=>trackEdge(g.space,add(p,axis,k*width),y,k,travel)
    const mark={p,y,left:edge(-1),right:edge(1),ink:(.23+.49*strength)*(wet&&!rough?.38:1),
      travel,along,across,t:g.time,surface:bed.name,wet,flooded:bed.flooded,credit:0,emitted:0}
    this.slides.set(v,mark)
    if(join&&!bed.flooded){
      this.marks.push({a:prev,b:mark,t:g.time,span:snow?38:rough?26:wet?5:14,kind:snow?2:rough?1:0,cut:true})
      if(this.marks.length>strokes)this.marks.shift()
    }
    if(speed<3.5||!visible)return
    const flow=(2.2+6.5*strength)*density[this.quality]
    const budget=join?prev.credit+length*flow:prev&&g.time-prev.t<.21?0:1
    const count=Math.floor(budget)
    mark.credit=budget-count
    mark.emitted=(join?prev.emitted:0)+count
    if(count)this.contact(g,bed,p,vector,strength,count,false,g.time,join&&prev,budget)
  }
  waterFan(g,v,i,bed,p,axis,width,forward,lateral,speed,power,entry){
    // A leading tread parts the water at its shoulders. Car wheels vent
    // outwards, while one narrow tyre sheds a smaller fan to both sides.
    const r=this.r,rear=i<2,split=width&&i!==1,leading=rear===(forward<0)
    const steer=rear?0:v.wheelAngle||0,c=Math.cos(steer),s=Math.sin(steer)
    const out=[axis[0]*c-axis[1]*s,axis[0]*s+axis[1]*c],u=[out[1],-out[0]]
    const scale=Math.sqrt(power)*(entry?1:.57)*(leading?1:.73)
    const count=entry?4+this.quality*3:2+this.quality
    const hue=looseColour(bed),wind=bed.covered?0:.102
    const lip=add(p,u,Math.sign(forward)*Math.min(.084,speed*.006))
    for(let j=0;j<count&&this.allowance;j++){
      const side=split?j%2?1:-1:i%2?1:-1
      const origin=add(lip,out,side*(width??.115))
      const a=(j+r(.07,.93))/count
      const across=side*scale*(1.67+4.36*a)+lateral*.42
      const advance=forward*(.042+.209*(1-a))
      const launch=add(add([0,0],u,advance),out,across)
      const rise=(.84+2.63*(1-a))*scale*r(.78,1.12)
      this.puff(g,origin,bed.y+.048,launch,rise,.522,r(.017,.039),hue,.53+.44*scale,1,bed.y,wind)
      if(entry&&j<(split?2:1))this.puff(g,origin,bed.y+.078,launch,.57*scale,.28,
        .18+.27*scale,hue,.26+.32*scale,0,bed.y,wind)
    }
  }
  tyre(g,v,state,i,p,axis,travel,step,width){
    const sp=g.space
    const loose=state!==this,rear=i<2
    const load=loose?1:clamp((v.supported?.[i]??.25)*5)
    const bed=load>=.03&&roadBed(g,p,v.y)
    if(!bed||Math.abs(bed.y-v.y)>1.22){
      state.wheels[i]=null
      if(state.film)state.film[i]=null
      return
    }
    const {wet,name:surface}=bed
    const rough=surface!=='asphalt',snow=surface==='snow'
    let slip=rear?v.slip||0:Math.max(v.brake&&!v.handbrake?.73:0,(v.slip||0)*(v.handbrake?.24:.71))
    let speed=g.speed,forward=v.v,lateral=v.lateral||0
    if(loose){
      // A shunted, unattended car has the parking brake on. A sideways
      // slide or yaw can also scrub the front or a sidecar's outrigger.
      const dx=p[0]-v.p[0],dz=p[1]-v.p[1],spin=v.spin||0
      forward-=spin*(dx*axis[0]+dz*axis[1])
      lateral+=spin*(dx*v.u[0]+dz*v.u[1])
      speed=Math.hypot(forward,lateral)
      slip=clamp(Math.abs(lateral)/(speed+.4)+(rear?.76:.04)*clamp(speed/11))
    }
    if(!loose&&width&&v.handbrake&&v.brake)slip=Math.max(slip,clamp((speed-2)/9)*(rear?.74:.42))
    const film=tyreTransfer(state,i,p,bed,travel,g.time,step)
    const carry=film?.ink>.028&&slip<.34&&film.material
    const ink=load*(carry?film.ink*(rear?1:.62):rough?(snow?.674:.412)+.22*slip:clamp((slip-.141)*1.04)*(.748-.314*wet))
    if(!bed.flooded&&!film?.deep&&ink>.028&&(carry||rear||slip>.32||rough&&Math.abs(v.spin)>.08)){
      const w=(width??(rear?.127:.113))*(carry&&carry.kind!==7?1.26:1)
      const kind=carry?carry.kind:snow?2:rough?1:0
      const mark=treadMark(sp,p,bed.y,axis,w,travel,ink,surface,kind)
      let prev=state.wheels[i]
      if(carry&&film.first&&Math.abs(film.y-bed.y)<.43&&dist2(film.p,p)<1.82){
        const start=[(film.p[0]+p[0])*.5,(film.p[1]+p[1])*.5]
        prev=treadMark(sp,start,(film.y+bed.y)*.5,axis,w,(film.travel+travel)*.5,ink,surface,kind)
      }
      if(prev&&prev.kind===kind&&prev.surface===surface&&Math.abs(prev.y-bed.y)<.43&&dist2(prev.p,p)<1.82){
        this.marks.push({a:prev,b:mark,t:g.time,span:carry?carry.span:rough?snow?72:48:wet>.5?13:36,kind})
        if(this.marks.length>strokes)this.marks.shift()
      }
      state.wheels[i]=mark
    }else state.wheels[i]=null
    if(!this.motion||state.hidden||speed<1.68)return
    if(film?.entry){
      const power=load*wet*clamp(speed/18)
      this.waterFan(g,v,i,bed,p,axis,width,forward,lateral,speed,power,true)
      state.throwAt[i]=g.time+.087
      return
    }
    if(speed<3.15||g.time<state.throwAt[i])return
    if(!rough&&wet>.49&&speed>7.2&&rear===(forward<0)){
      const power=load*wet*clamp(speed/28)
      this.waterFan(g,v,i,bed,p,axis,width,forward,lateral,speed,power,false)
      state.throwAt[i]=g.time+(.173-.031*this.quality)*mix(1.4,.77,power)
      return
    }
    const amount=load*clamp(speed/22)*(rough?.86:Math.max(wet*.94,clamp((slip-.378)*1.86)))
    if(amount<.108||!rear&&slip<.5&&!bed.flooded)return
    // Fine mist and individual droplets leave the spinning tyre along
    // different trajectories. Rear tyres raise the main plume.
    const quality=this.quality,r=this.r
    const gap=(.091-.021*quality)*mix(2.4,.82,amount)*(loose?1.37:1)
    const due=state.throwAt[i]
    state.throwAt[i]=(due&&g.time-due<gap?due:g.time)+gap
    const sign=width&&i!==1?(r()<.5?1:-1):i%2?1:-1
    const tangent=add(add([0,0],v.u,forward*r(.051,.121)),axis,sign*r(.62,2.27)+lateral*.22)
    const hue=looseColour(bed)
    const y=bed.y+.112
    const heavy=surface==='mud'||surface==='grass'||lightSoil(bed)&&wet>.41
    const opacity=(.224+.615*amount)*(rear?1:.53)*(heavy?.36:1)
    this.puff(g,p,y,tangent,r(.32,1.11),r(.42,.964),r(.363,.73)*(heavy?.48:1),hue,opacity,
      0,bed.y,bed.covered?0:snow?.42:heavy?.07:.28)
    if(!rough&&wet<.29)return
    const n=quality+(speed>16?2:1)
    for(let j=0;j<n;j++){
      const q=add(tangent,axis,sign*r(.9,3.35))
      this.puff(g,p,y,q,r(.51,3.13)*(heavy?.71:1),r(.203,.548),r(.006,.024)*(heavy?1.58:1),
        hue,.89,rough&&!snow?2:1,bed.y,bed.covered?0:snow?.32:heavy?.012:.071)
    }
  }
  burnout(g,v,fit,side,wind,quality){
    const r=this.r,sp=g.space,intensity=v.burnout
    if(this.burning!==v){this.scuffs.fill(null);this.burning=v}
    for(let i=0;i<4;i++){
      if(fit.single&&i===2||!(v.burnAxles&(1<<(i>>1)))||g.time<this.throwAt[i]||!v.supported[i])continue
      const sign=i%2?1:-1
      const p=add(add(v.p,v.u,fit.axle[i>>1]),side,fit.single&&i===3?0:sign*(fit.z-.11))
      if(!sp.get(p))continue
      const {y,name:surface,wet,covered,flooded}=roadBed(g,p,v.y)
      if(flooded)continue
      const angle=i<2?0:wheelSteer(v.wheelAngle,fit,sign)
      const along=facing(v.yaw+angle),across=normal(along)
      // Refresh a single short contact patch until the car moves.
      const mark=this.scuffs[i],kind=surface==='asphalt'?0:surface==='snow'?2:1
      if(!mark||mark.kind!==kind||dist2(mark.a.p,p)>.23**2){
        const end=x=>{
          const at=add(p,along,x)
          const edge=z=>trackEdge(sp,add(at,across,z*.145),y,z,x)
          return {p:at,left:edge(-1),right:edge(1),ink:.79-.34*wet}
        }
        this.scuffs[i]={a:end(-.163),b:end(.163),t:g.time,span:wet>.5?15:45,kind}
        this.marks.push(this.scuffs[i])
        if(this.marks.length>strokes)this.marks.shift()
      }else mark.t=g.time
      this.throwAt[i]=g.time+(.092-.014*quality)*(.76+.77*(1-intensity))
      if(!this.motion)continue
      const speed=add(add(add([0,0],wind,covered?0:.23),along,r(-2.47,-.51)),across,sign*r(.22,1.45))
      const color=wake[surface]||(wet>.32?water:exhaust)
      this.puff(g,p,y+.117,speed,r(.61,1.54),r(.85,1.56),r(.55,1.12),color,intensity*.81)
      if(wake[surface]||wet>.32){
        for(let j=0;j<quality+1;j++)this.puff(g,p,y+.109,add(speed,along,r(-3,-.66)),
          r(.74,3.57),r(.29,.59),r(.013,.032),color,.95,wake[surface]&&surface!=='snow'?2:1,y)
      }
    }
  }
  emit(g,v){
    const side=normal(v.u),wind=[this.wind.x,this.wind.y],fit=runningGear(v)
    const bike=isBike(v)&&coachPlan(v)
    const lift=v.y+(v.tumble?0:v.ride||0),r=this.r
    const idle=this.motion&&!bike.pedal&&!bike.electric&&!v.tumble&&v.hp>0&&v.fuel>0&&g.speed<12&&g.time>this.idle
    const smoke=this.motion&&!bike&&v.hp<42&&g.time>this.smoke
    if((idle||smoke)&&roadBed(g,v.p,v.y)?.covered)wind.fill(0)
    if(idle){
      const tail=v.military?coachPlan(v).R-.041:-2.206
      const p=bike?add(add(v.p,v.u,bike.rear-.14),side,bike.pegZ):add(add(v.p,v.u,tail),side,-.451)
      const temp=g.degrees??12
      this.puff(g,p,lift+.21+tail*Math.sin(v.pitch||0),add(add([0,0],wind,.18),v.u,-.662),.193,
        r(.43,1.22),r(.21,.46),exhaust,clamp(.31-temp*.014,.043,.52)*(1-g.speed/12))
      this.idle=g.time+r(.085,.176)
    }
    if(smoke){
      const p=add(add(v.p,v.u,1.67),side,r(-.42,.16))
      const bad=1-v.hp/42
      this.puff(g,p,lift+.9+1.66*Math.sin(v.pitch||0),add(add([0,0],v.u,.091*v.v),wind,.247),
        r(1.05,1.81),r(1.2,1.87),r(.396,.994),bad>.47?carbon:rubber,.22+.75*bad)
      this.smoke=g.time+mix(.149,.053,bad)
    }
    if(v.burnout>.16&&v.hp&&v.fuel&&!v.airborne&&!v.tumble){
      this.burnout(g,v,fit,side,wind,this.quality)
      this.wheels.fill(null);this.last=this.film=null
      return
    }
    this.burning=null
    this.roll(g,v,this,fit,bike)
  }
  pushed(g,v,view){
    if(v.tumble||v.airborne||dist2(g.p,v.p)>49**2){
      this.loose.delete(v);this.slides.delete(v)
      return
    }
    const visible=this.motion&&inView(view,v.p,v.y+.28,3.4)
    const bike=isBike(v)&&coachPlan(v)
    if(bike&&!bike.sidecar){
      this.loose.delete(v)
      this.scrape(g,v,visible)
      return
    }
    if(Math.hypot(v.v,v.lateral||0)<.6){this.loose.delete(v);return}
    let state=this.loose.get(v)
    if(!state){
      state={wheels:[null,null,null,null],throwAt:[0,0,0,0]}
      this.loose.set(v,state)
    }
    state.hidden=!visible
    this.roll(g,v,state,runningGear(v),bike)
  }
  roll(g,v,state,fit,bike){
    if(!fit&&!bike)return
    const last=state.last
    if(!last||last.id!==v.id||g.time-last.t>.45||dist2(v.p,last.p)>8**2||v.airborne||v.tumble||state===this&&g.speed<.31){
      state.wheels.fill(null)
      state.film=null
      if(last&&last.id===v.id){
        last.p[0]=v.p[0];last.p[1]=v.p[1]
        last.yaw=v.yaw;last.travel=0;last.t=g.time
      }else{
        state.throwAt.fill(0)
        state.last={id:v.id,p:v.p.slice(),yaw:v.yaw,travel:0,t:g.time}
      }
      return
    }
    const length=dist(v.p,last.p)
    if(length<.258)return
    const count=Math.ceil(length/.542),delta=turn(last.yaw,v.yaw)
    const step=length/count
    for(let k=1;k<=count;k++){
      const a=k/count,u=facing(last.yaw+delta*a),axis=normal(u)
      const p=[mix(last.p[0],v.p[0],a),mix(last.p[1],v.p[1],a)]
      const along=last.travel+a*length
      if(bike){
        this.tyre(g,v,state,0,add(p,u,bike.rear),axis,along,step,bike.width*.5)
        this.tyre(g,v,state,2,add(p,u,bike.front),axis,along,step,bike.frontWidth*.5)
        if(bike.sidecar)this.tyre(g,v,state,1,sidecarTyre(bike,p,u,axis),axis,along,step,bike.width*.5)
        continue
      }
      for(let i=0;i<4;i++){
        if(fit.single&&i===2)continue
        const q=add(add(p,u,fit.axle[i>>1]),axis,fit.single&&i===3?0:(i%2?1:-1)*(fit.z-.11))
        this.tyre(g,v,state,i,q,axis,along,step)
      }
    }
    last.p=v.p.slice();last.yaw=v.yaw;last.travel+=length;last.t=g.time
  }
  // Keep the four closest visible sources. Divide the budget between
  // them so two full-pressure streams cannot hide a nearer water supply.
  chooseJets(g,view){
    const jets=this.jets
    jets.length=0
    if(!g.leaks?.size)return
    for(const f of g.leaks){
      const d=dist2(f.p,g.p)
      if(d>57**2||g.time<=f.at||!pressure(g,f)||!inView(view,f.p,f.y+.54,2.1))continue
      let i=jets.length
      while(i&&d<dist2(jets[i-1].p,g.p))i--
      if(i===4)continue
      jets.splice(i,0,f)
      if(jets.length>4)jets.pop()
    }
  }
  // Reuse the spray buffer. Each droplet follows the same pressure curve
  // across frames, so a paused photo or a slow frame does not pulse the jet.
  fountain(g,origin,n,wind){
    const {position,tone,profile}=this.spray.geometry.attributes
    const dx=wind.x,dz=wind.y
    const detail=this.motion?density[this.quality]:.21
    const end=n+(this.motion?jetLimits[this.quality]:96)
    for(let j=0;j<this.jets.length;j++){
      const f=this.jets[j]
      const limit=n+Math.floor((end-n)/(this.jets.length-j))
      const d=dist2(f.p,g.p)
      const age=g.time-f.at,force=pressure(g,f)
      // Reduced motion keeps the usable water source easy to find,
      // without making its stream flicker or churn.
      const time=this.motion?age:Math.min(age,1.56)
      const x=f.p[0]-origin[0],z=f.p[1]-origin[1]
      const rate=force*(.949+.039*Math.sin(time*8.4)+.012*Math.sin(time*23.8))
      // A continuous core, a misty crown and a wider fan of droplets.
      // The column grows with the leading water at the moment of rupture.
      const reach=Math.min(rate*2.02,time*5.81)
      const steps=Math.ceil((d>20**2?18:31)*(.69+.31*detail))
      for(let i=0;i<steps&&n<limit;i++){
        const u=i/steps,a=2.77*i+time*8.26
        const radius=u*u*.148*rate,drift=radius*.14
        position.setXYZ(n,x+dx*drift+radius*Math.sin(a),f.y+reach*u,z+dz*drift+radius*Math.cos(a))
        const spec=.757+.162*Math.sin(i*.59-time*22.37)
        tone.setXYZW(n,spec*.7,spec*.94,spec*1.12,force*(.82-.43*u))
        profile.setXYZW(n++,(.087+u*.077)*(.56+.44*force),4,i*.023-time*.43,0)
      }
      const height=Math.ceil((d>31**2?77:d>15**2?151:261)*detail)
      for(let i=0;i<height&&n<limit;i++){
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
        profile.setXYZW(n++,spread,foam?0:1,angle,0)
      }
    }
    return n
  }
  draw(view,game){
    const g=game.photo?.game||game,now=g.time
    const [ox,oz]=view.origin
    this.rate=MINUTES_PER_SECOND*Math.max(1,g.climateControl?.rate||1)
    const dt=now-this.time
    const discontinuity=this.space!==g.space||dt<0||g.clock<this.clock-.1||g.clock-this.clock>1+dt*this.rate
    if(this.scene!==g)this.clear(g)
    else if(discontinuity){
      this.clear(g)
      this.time=now
      this.event=g.carImpact;this.lens=g.lensImpact
      this.lastHit=roadHits(g)?.at(-1)?.index||0
    }
    this.clock=g.clock
    this.quality=view.quality??1
    this.motion=view.settings?.motion!==false
    this.flashes=flashesAllowed(view.settings)
    this.wind=view.uniforms.windVelocity.value
    this.limit=dropLimits[this.quality]
    this.allowance=frameLimits[this.quality]
    if(!this.motion)this.drops.length=0
    if(this.drops.length>this.limit)this.drops.splice(0,this.drops.length-this.limit)
    if(!game.photo&&this.time!==now){
      this.impacts(g,view)
      const v=g.vehicles[g.driving]
      if(v)this.emit(g,v)
      else this.last=this.burning=this.film=null
      if(g.rolling?.size)for(const body of g.rolling.values())if(body!==v)this.pushed(g,body,view)
    }
    this.time=now
    this.chooseJets(g,view)
    if(!this.marks.length&&!this.drops.length&&!this.jets.length){
      if(this.tracks.visible)upload(this.tracks,0)
      if(this.spray.visible)upload(this.spray,0)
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
      const {a,b}=mark,kind=mark.kind+(mark.cut?4:0)
      if(dist2(a.p,game.p)>86**2)continue
      const fade=clamp(3*(1-age)),u=a.ink*fade,v=b.ink*fade
      vertex(a.left,u,kind);vertex(a.right,u,kind);vertex(b.right,v,kind)
      vertex(b.right,v,kind);vertex(b.left,v,kind);vertex(a.left,u,kind)
    }
    this.marks.length=m
    for(const f of this.jets){
      if(n+24>position.count||dist2(f.p,g.p)>37**2)continue
      const radius=poolRadius(g,f),alpha=.73*poolWetness(g,f)
      if(!radius||!alpha)continue
      const center=[f.p[0],f.y-.17+.017,f.p[1],0,0]
      const rim=poolRim(g.space,f,radius)
      for(let j=0;j<8;j++){
        vertex(center,alpha,3)
        vertex(rim[j],alpha,3)
        vertex(rim[(j+1)%8],alpha,3)
      }
    }
    upload(this.tracks,n)
    const {position:points,tone,profile}=this.spray.geometry.attributes
    n=m=0
    for(const puff of this.drops){
      const age=now-puff.t,k=age/puff.life
      if(k>=1||age<0||puff.shape===3&&!this.flashes)continue
      const {p,y,speed,lift,size,color,opacity,shape,angle,floor,grade,flight,length,streak}=puff
      const end=age>flight,skip=end?age-flight:0
      const rebound=shape===3?.27*(9.81*flight-lift+grade):0
      // A fragment comes to rest. A spark may skip once with less
      // horizontal momentum. Water vanishes on contact with the deck.
      if(end&&shape!==2&&skip>=rebound/4.905)continue
      this.drops[m++]=puff
      const advect=!shape?age*(1-k*.23):end?flight+(shape===3?.61*skip:0):age
      const y1=end?floor+grade*advect+(shape===3?skip*(rebound-4.905*skip):0):
        y+age*(lift-(shape?4.905*age:0))
      const drift=advect*advect
      points.setXYZ(n,p[0]+speed[0]*advect+puff.driftX*drift-ox,y1,p[1]+speed[1]*advect+puff.driftZ*drift-oz)
      const alpha=opacity*(shape?clamp(4-4*k):clamp(.294+6*k)*(1-k)**1.46)
      tone.setXYZW(n,color[0],color[1],color[2],alpha)
      if(streak){
        const up=end?rebound+.61*grade-9.81*skip:lift-9.81*age
        const forward=Math.max(.13,length*(end?.61:1))
        const span=Math.min(.14,size*.78+Math.hypot(up,forward)*(shape===3?.013:.006))
        profile.setXYZW(n++,span,shape===3?3:1.2,angle,up/forward)
      }else profile.setXYZW(n++,shape?size:size*(.421+1.48*k),shape,angle+(shape?advect*angle*5:.046*k),0)
    }
    if(this.jets.length)n=this.fountain(g,view.origin,n,this.wind)
    this.drops.length=m;upload(this.spray,n)
  }
}
