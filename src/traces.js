import {BufferGeometry,BufferAttribute,DoubleSide,DynamicDrawUsage,Points,Mesh,ShaderMaterial,Quaternion,Vector3} from 'three'
import {random,facing,right,add,clamp,dist2} from './geo.js'
import {shelterMask} from './weather.js'
import {airborneLight} from './lamp-field.js'
import {awningMask} from './awning.js'
import {drawPrints,printLimit} from './wild-sign-tracks.js'

const flakesShader=`
uniform float time,snow,screenHeight,day;
uniform vec2 shift,windOffset,windVelocity;
${shelterMask}
${awningMask}
${airborneLight}
varying vec3 flakeLight;
varying float opacity;
void main(){
  float seed=position.y*.15;
  vec3 p=position;
  p.y-=time*(1.31+.43*cos(seed*17.));
  p.xz+=windOffset*.25+windVelocity*.075*sin(seed*27.+time);
  p.x+=sin(time*1.27+seed*213.)*.65;
  p.z+=sin(time*1.5-seed*21.)*.38;
  p.xz-=shift;
  p=mod(p-cameraPosition,vec3(16.,12.,16.))-vec3(8.,4.,8.)+cameraPosition;
  vec4 pos=viewMatrix*vec4(p,1.);
  float d=length(pos.xyz);
  gl_Position=projectionMatrix*pos;
  gl_PointSize=clamp((.009+.0032*cos(147.*seed))*screenHeight*projectionMatrix[1][1]/max(.3,-pos.z),1.45,23.);
  float outside=canopyCount>0&&sheltered(p)?0.:exposed(p);
  opacity=snow*outside*(1.-smoothstep(4.,8.,d))*smoothstep(.27,1.,d)*(.7+.178*sin(3.4*time+seed*217.));
  flakeLight=day<.92&&opacity>.0?vehicleScatter(p):vec3(.0);
}`
const snowFragment=`
varying float opacity;
varying vec3 flakeLight;
uniform float day;
void main(){
 float q=length(gl_PointCoord-.5);
 gl_FragColor=vec4(vec3(.89,.931,.984)*(.52+.48*day)+flakeLight,opacity*(1.-smoothstep(.16,.48,q)));
}`
const wakeVertex=`
uniform float screenHeight;
attribute vec3 life;
varying vec3 profile;
void main(){
  vec4 pos=viewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*pos;
  gl_PointSize=clamp(screenHeight*projectionMatrix[1][1]*life.z/max(.16,-pos.z),1.,187.);
  profile=life;
}`
const wakeShader=`
varying vec3 profile;
uniform sampler2D cloud;
uniform float day,time;
void main(){
  vec2 q=gl_PointCoord-.5;
  float f=length(q);
  float alpha=profile.x;
  if(profile.y<0.){
    float grain=texture(cloud,q*.09+time*vec2(.013,.019)+profile.y).g;
    alpha*=max(0.,grain-.23)*(1.-smoothstep(.011,.48,f));
  }else alpha*=1.-smoothstep(.23,.49,f);
  vec3 tint=profile.y< -2.?vec3(.65,.572,.453):vec3(.824,.893,.909);
  gl_FragColor=vec4(tint*(.44+.56*day),alpha);
}`
const footprintVertex=`
attribute vec3 stamp;
varying vec3 imprint;
void main(){
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  imprint=stamp;
}`
const footprintShader=`
varying vec3 imprint;
uniform float day;
void main(){
  vec2 q=imprint.xy;
  if(imprint.z>=4.){
    // Water carried in from the street transfers along the worn edge,
    // heel and angled tread. The arch leaves lighter interrupted bars.
    float sole=length(vec2((q.x-.077)*1.13,(q.y-.33)*1.74));
    float heel=length(vec2(q.x*1.36,(q.y+.55)*2.63));
    float edge=min(sole,heel);
    float rim=smoothstep(.61,.76,edge);
    float lug=smoothstep(.063,.24,abs(fract(6.*q.y+abs(q.x)*.43)-.5));
    float alpha=(1.-smoothstep(.82,.97,edge))*max(rim,.295+.705*lug);
    vec3 ink=mix(vec3(.046,.077,.098),vec3(.49,.639,.72),rim*smoothstep(.09,.8,q.x));
    gl_FragColor=vec4(ink*(.44+.56*day),alpha*fract(imprint.z));
    return;
  }
  if(abs(imprint.z)>=1.){
    float kind=floor(abs(imprint.z));
    float x=abs(q.x),y=q.y;
    float edge;
    if(kind<1.5){
      // Cloven toes taper forward, with small dewclaws behind.
      float toe=length(vec2((x-.39+.095*y)*(3.05+.73*y),(y-.12)*1.44));
      edge=min(toe,length(vec2((x-.47)*6.4,(y+.73)*7.62)));
    }else if(kind<2.5){
      float pad=length(vec2(x*2.02,(y+.36)*2.64));
      float innerToe=length(vec2((x-.22)*5.13,(y-.56)*3.55));
      float outerToe=length(vec2((x-.66)*5.09,(y-.19)*3.88));
      edge=min(pad,min(innerToe,outerToe));
    }else{
      // A hare lands with its long hind feet ahead of the front pair.
      float back=length(vec2((x-.535+.15*y)*3.43,(y-.4)*2.04));
      float front=length(vec2((x-.18)*5.35,(y+.55+q.x*.51)*4.2));
      edge=min(back,front);
    }
    float cut=1.-smoothstep(.68,1.,edge);
    vec3 soil=imprint.z>0.?vec3(.21,.285,.38):vec3(.104,.073,.044);
    float ridge=smoothstep(.58,.91,edge)*smoothstep(-.3,.3,q.x+.27*q.y);
    gl_FragColor=vec4((soil+vec3(.46)*ridge)*(.36+.64*day),cut*fract(abs(imprint.z)));
    return;
  }
  float sole=length(vec2(q.x*1.13,(q.y-.354)*1.84));
  float heel=length(vec2(q.x*1.34,(q.y+.53)*2.51));
  float arch=length(vec2((q.x+.13)*1.54,(q.y+.093)*1.89));
  float edge=min(min(sole,heel),arch);
  float softness=1.-smoothstep(.61,.992,edge);
  float tread=step(.154,abs(fract(7.*q.y+abs(q.x)*.32)-.5));
  vec3 col=imprint.z>0.?vec3(.21,.26,.33):vec3(.052,.059,.064);
  if(imprint.z>0.)col+=vec3(.63)*smoothstep(.71,1.,edge)*step(0.,q.x);
  gl_FragColor=vec4(col*(.37+.63*day),softness*(.68+.32*tread)*abs(imprint.z));
}`
const stream=n=>new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage)
const indices=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]
const limit=42
export class Traces{
  constructor(view){
    const pass=(geometry,vertexShader,fragmentShader,points=true)=>{
      const material=new ShaderMaterial({uniforms:view.uniforms,transparent:true,
        vertexShader,fragmentShader,depthWrite:false,side:DoubleSide,forceSinglePass:true})
      const mesh=points?new Points(geometry,material):new Mesh(geometry,material)
      mesh.frustumCulled=false;mesh.visible=false
      view.scene.add(mesh)
      return mesh
    }
    const r=random(855),flakes=new BufferGeometry(),p=[]
    for(let i=0;i<3560;i++)p.push(r(0,16),r(0,12),r(0,16))
    flakes.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
    this.flakes=pass(flakes,flakesShader,snowFragment)
    const waking=new BufferGeometry()
    waking.setAttribute('position',stream(192));waking.setAttribute('life',stream(192))
    this.wake=pass(waking,wakeVertex,wakeShader)
    const stamped=new BufferGeometry()
    stamped.setAttribute('position',stream((limit+printLimit)*6));stamped.setAttribute('stamp',stream((limit+printLimit)*6))
    this.marks=pass(stamped,footprintVertex,footprintShader,false)
    this.marks.material.polygonOffset=true;this.marks.material.polygonOffsetFactor=-1
    this.marks.material.polygonOffsetUnits=-2
    this.breath=[];this.ripples=[];this.q=new Quaternion();this.lips=new Vector3()
  }
  clear(scene=null){
    this.breath.length=this.ripples.length=0
    this.last=scene;this.emission=-1
  }
  draw(view,g){
    const {player,quality}=view,[ox,oz]=view.origin
    const outdoor=!g.room&&!g.driving
    const wind=view.uniforms.windVelocity.value
    this.flakes.visible=view.uniforms.snow.value>.011
    this.flakes.geometry.setDrawRange(0,[980,2480,3560][quality])
    const wake=this.wake.geometry,marks=this.marks.geometry
    const {position,life}=wake.attributes
    let k=0,n=0
    // Emit from the animated mouth, retaining world-space positions. A puff
    // hangs in the air when the survivor turns away or sprints through it.
    const scene=g.photo?.game||g
    if(this.last!==scene||this.now>g.time)this.clear(scene)
    this.now=g.time
    const last=this.ripples.at(-1)
    if(!g.photo&&g.swimming&&!g.air&&(!last||g.time-last.t>(g.speed>.31?.237:.55))){
      const side=this.ripples.length?last.side*-1:1
      const strength=clamp(.48+g.speed*.42)
      const p=add(g.p,right(g.yaw),side*(g.immersion>.58?.282:.113))
      this.ripples.push({p: add(p,facing(g.yaw),.25*g.immersion),strength,t:g.time,side})
      if(this.ripples.length>9)this.ripples.shift()
    }
    while(this.ripples.length&&g.time-this.ripples[0].t>2.1)this.ripples.shift()
    const rings=view.uniforms.wakes.value
    let index=0
    for(const r of this.ripples){
      rings[index++].set(r.p[0]-ox,r.p[1]-oz,g.time-r.t,g.photo?.hide?0:r.strength)
    }
    if(index<rings.length)rings[index].w=0
    const chill=clamp((6-g.degrees)/8)
    if(chill&&outdoor&&player.root.visible&&!g.photo&&!g.swimming&&!g.dead&&!player.grip.enabled&&g.time-this.emission>.033){
      const amount=-Math.cos(player.breath)
      if(amount>.19){
        player.head.updateWorldMatrix(true,false)
        const q=this.q.setFromRotationMatrix(player.head.matrixWorld)
        const p=this.lips.copy(player.grip.lip).applyQuaternion(q).add(new Vector3().setFromMatrixPosition(player.head.matrixWorld))
        const dir=new Vector3(0,-.08,1).applyQuaternion(q)
        const v=amount*.61+.17
        this.breath.push({x:p.x+ox,y:p.y,z:p.z+oz,t:g.time,a:chill*amount,
          vx:dir.x*v,vz:dir.z*v,vy:dir.y*v*.49})
        this.emission=g.time
      }
    }
    while(this.breath.length&&this.breath[0].t<g.time-1.17)this.breath.shift()
    if(outdoor&&!g.photo?.hide)for(const b of this.breath){
      if(k>=position.count)break
      const dt=g.time-b.t,h=b.t*157
      const flight=dt*(1.15-.46*dt)
      position.setXYZ(k,b.x-ox+b.vx*flight+dt*(wind.x*.058+Math.sin(h)*.058),
        b.y+b.vy*dt+dt*(.17+Math.cos(h)*.05),b.z-oz+b.vz*flight+dt*(wind.y*.058+Math.cos(h)*.086))
      life.setXYZ(k++,Math.sin(dt*2.681)*b.a*.42,-1-(b.t%1),.036+dt*.268)
    }
    const {position:vertices,stamp}=marks.attributes
    const steps=g.tracks||[]
    for(let i=Math.max(0,steps.length-limit);i<steps.length;i++){
      const f=steps[i],age=g.time-f.t,snow=f.type==='snow'
      if(age<0||dist2(f.p,g.p)>30*30)continue
      // A foot scuff lives only in the existing effects batch. Keep it in
      // world space when the player turns, crosses a sector or pauses.
      if(f.type==='dust'){
        if(!quality||age>=.563)continue
        const phase=age/.563,drift=age*(.054+.11*phase)
        const strength=phase*(1-phase)*(1-phase)
        for(let j=0;j<(quality===2?5:3)&&k<position.count;j++){
          const a=f.angle+f.side*(j-2)*.623
          const trail=(.076+age*.398)*(1+.24*Math.cos(j*2.73+f.t))
          position.setXYZ(k,f.p[0]-ox+wind.x*drift-Math.sin(a)*trail,
            f.y+.026+age*(.22+.21*Math.sin(j*2.8))+.046*Math.sin(phase*3.142),
            f.p[1]-oz+wind.y*drift+Math.cos(a)*trail)
          life.setXYZ(k++,strength*2.045,-3-(f.t%1),.063+age*.569)
        }
        continue
      }
      const damp=f.type==='damp'
      if(damp&&!g.photo&&(g.clock-f.clock>9||g.clock<f.clock))continue
      const alpha=clamp(1-age/(snow?51:damp?5.8:7.4))
      if(!alpha)continue
      const front=facing(f.angle),side=right(f.angle)
      if(!damp&&age<.38&&quality){
        for(let j=0;j<(quality===2?15:9)&&k<position.count;j++){
          const speed=.28+(j*1.474)%1.424
          const lift=age*(speed-4.45*age)
          if(lift<=0)continue
          const a=j*2.399+f.angle+f.t*6.37
          const speed2=(.22+j*.073)*age
          const drift=age*age*(snow?.414:.102)
          position.setXYZ(k,f.p[0]-ox+Math.cos(a)*speed2+wind.x*drift,f.y+lift+.024,
            f.p[1]-oz+Math.sin(a)*speed2+wind.y*drift)
          life.setXYZ(k++,(.38-age)*1.72,1,snow?.017:.01)
        }
      }
      if(!quality&&!snow)continue
      for(let j=0;j<12;j+=2){
        const x=indices[j],z=indices[j+1]
        const q=add(add(f.p,front,.182*z),side,x*.079)
        vertices.setXYZ(n,q[0]-ox,f.y+x*f.sx+z*f.sz+.007,q[1]-oz)
        stamp.setXYZ(n++,x*f.side,z,damp?4+alpha*(5-f.trail)*.16:alpha*(snow?.63:-.47))
      }
    }
    n=drawPrints(g,view.origin,vertices,stamp,n)
    this.wake.visible=k>0;this.marks.visible=n>0
    wake.setDrawRange(0,k);marks.setDrawRange(0,n)
    if(k){upload(position,k);upload(life,k)}
    if(n){upload(vertices,n);upload(stamp,n)}
  }
}

function upload(attribute,count){
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,count*3)
  attribute.needsUpdate=true
}
