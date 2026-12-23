import * as T from 'three'
import {bone} from './weapon-mesh.js'

// One small, tileable finish sheet shared by every weapon. Channels hold
// fine pits, rubbed machining lines, random nicks and a broad stain field.
function patina(){
  const n=256,bytes=new Uint8Array(n*n*4)
  let seed=73862
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for(let y=0;y<n;y++){
    const band=random()
    for(let x=0;x<n;x++){
      const k=(x+y*n)*4
      bytes[k]=random()*255
      bytes[k+1]=(band*.56+random()*.44)*255
      bytes[k+3]=128+Math.sin(.0491*x+2*Math.cos(.0491*y))*46+Math.sin(.07363*y+.02454*x)*39+random()*39
    }
  }
  for(let j=0;j<232;j++){
    const x=random()*n,y=random()*n,a=random()*3.14,length=2+random()**4*42
    for(let i=0;i<length;i++){
      const p=(x+Math.cos(a)*i)&255,q=(y+Math.sin(a)*i)&255
      bytes[4*(p+q*n)+2]=(1-i/length)*213
    }
  }
  const map=new T.DataTexture(bytes,n,n)
  map.generateMipmaps=true;map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true
  return map
}
const vertexShader=`
attribute vec4 partData;
attribute vec3 alloy;
uniform vec4 movement;
uniform vec3 travel;
uniform float spin,inPack;
varying vec3 p,n,v,localN,albedo;
varying vec3 surface;
mat2 rotate(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
void main(){
  vec3 q=position,N=normal;
  int part=int(partData.y);
  float slide=max(movement.x,movement.z);
  if(part==${bone.slide})q.z-=.034*slide;
  if(part==${bone.mag})q+=travel;
  if(part==${bone.bolt})q.z-=.057*slide;
  if(part==${bone.pump})q.z-=.071*slide;
  if(part==${bone.cylinder}){
    mat2 r=rotate(spin+movement.x*1.047);
    q.xy=r*(q.xy-vec2(0.,.046))+vec2(.061*movement.y,.046-.018*movement.y);
    N.xy=r*N.xy;
  }
  if(part==${bone.lever}||part==${bone.hinge}||part==${bone.hammer}){
    vec2 pivot=part==${bone.lever}?vec2(.008,.054):part==${bone.hinge}?vec2(.021,.118):vec2(.05,-.026);
    mat2 r=rotate(part==${bone.lever}?-.93*slide:part==${bone.hinge}?.67*movement.y:.43*movement.x);
    q.yz=r*(q.yz-pivot)+pivot;
    N.yz=r*N.yz;
  }
  if(part==${bone.cover})q.z-=.116*movement.y;
  if(part==11||part==12)q.z+=part==11?travel.x:-travel.x;
  if(part==13&&inPack<.5){
    // Bend about the palm with a circular arc. Gravity is in world
    // space. A trailing wave peaks as the wrist starts to reverse.
    float z=max(0.,q.z-.025),t=z/.70;
    vec2 gravity=-vec2(modelMatrix[0].y,modelMatrix[1].y);
    vec2 bend=gravity*(1.35-1.32*travel.y)+vec2(travel.x*(.61+.49*t),travel.z);
    float strength=max(.001,length(bend)),angle=t*strength;
    vec2 axis=bend/strength;
    float co=cos(angle),si=sin(angle),r=.70/strength;
    float x=dot(axis,q.xy),nx=dot(axis,N.xy);
    q.xy+=axis*(r-x)*(1.-co);
    q.z+=si*(r-x)-z;
    N.xy+=axis*(nx*(co-1.)+si*N.z);
    N.z=co*N.z-si*nx;
  }
  if(part==10){
    mat2 r=rotate(spin);
    q.xy=r*(q.xy-vec2(0.,.071))+vec2(0.,.071);
    N.xy=r*N.xy;
  }
  vec4 world=modelMatrix*vec4(q,1.);
  n=mat3(modelMatrix)*N;localN=normal;
  p=position;v=cameraPosition-world.xyz;
  surface=vec3(partData.x,partData.zw/255.);
  albedo=alloy;
  gl_Position=projectionMatrix*viewMatrix*world;
}`
const fragmentShader=`
uniform sampler2D wearSheet;
uniform vec3 sun,tintSun,zenith;
uniform float inPack,day,rain,lightOn;
uniform float directSun;
uniform mat4 lightMatrix;
uniform int quality;
uniform highp sampler2DShadow shadowDepth;
uniform vec4 movement;
varying vec3 p,n,v,localN,albedo;
varying vec3 surface;
float stripe(float x){return .5+.5*cos(x)*max(0.,1.-fwidth(x)*.32);}
void main(){
  vec3 N=normalize(n),V=normalize(v);
  if(!gl_FrontFacing)N=-N;
  vec3 t=abs(localN);
  vec2 q=t.z>max(t.y,t.x)?p.xy:vec2(p.z,t.x>t.y?p.y:p.x);
  vec4 noise=texture2D(wearSheet,q*6.2+.39*albedo.rb);
  vec4 stain=texture2D(wearSheet,q*1.97+.4+albedo.gr);
  float grit=noise.r-.5,edge=surface.y;
  vec3 base=albedo;
  float gloss=.48,metal=.83;
  int type=int(surface.x+.5);
  if(type==1){
    float j=(p.y+p.x*.45+.0019*sin(p.z*91.)+.003*stain.a)*1840.;
    float lines=stripe(j+noise.a*3.)+stripe(.33*j+stain.a*4.);
    base*=.76+.19*lines+.1*noise.g+.23*grit;metal=.11;gloss=.44;
  }else if(type==3||type==5){
    float a=type==3?2130.:4610.;
    float weave=stripe((q.x+q.y)*a)*stripe((q.x-q.y)*a);
    base*=.72+.67*weave+.28*noise.r;gloss=.16;metal=.04;
  }else if(type==4){gloss=.68;metal=.91;}
  else if(type==6){metal=.46;gloss=.39;}
  else if(type==2||type==8){
    metal=.07;gloss=type==8?.095:.24;
    base*=.93+.17*noise.r+.125*stripe((q.x+q.y*.15)*2810.);
  }
  float wear=clamp((.53*edge*(noise.r+.4*noise.a)+noise.b*.76+stain.b*.43)*metal,0.,.78);
  base=mix(base,vec3(.72,.704,.66),wear);
  base*=.925+grit*.16+(.13*noise.g-.064)*metal+.14*stain.a;
  float studio=inPack;
  vec3 L=normalize(mix(sun,vec3(-.32,.8,.53)*mat3(viewMatrix),studio));
  vec3 H=normalize(L+V),R=reflect(-V,N);
  float nv=max(0.,dot(N,V)),nl=max(0.,dot(N,L)),fresnel=pow(1.-nv,3.);
  float key=mix(.16+.84*day,1.,studio),wet=rain*(1.-studio);
  // Reuse the world depth atlas. Soft sky light still reaches a gun
  // beneath an awning or while the survivor is moving through a doorway.
  if(studio<.5&&quality>0&&directSun>.012){
    vec3 coord=(lightMatrix*vec4(cameraPosition-v+.032*N,1.)).xyz*.5+.5;
    coord.z-=.00023;
    key*=1.-.41*directSun*(1.-texture(shadowDepth,coord));
  }
  vec3 sky=mix(zenith,vec3(.71,.8,.98),studio);
  vec3 tint=mix(tintSun,vec3(1.,.893,.73),studio);
  vec3 env=mix(vec3(.182,.144,.112),sky,smoothstep(-.3,.6,R.y));
  vec3 ref=mat3(viewMatrix)*R;
  float strip=pow(max(0.,1.-abs(ref.y-.54*ref.x-.54)),7.)+.54*pow(max(0.,1.-abs(ref.y+.32)),16.);
  float spec=pow(max(0.,dot(H,N)),mix(18.,113.,gloss));
  vec3 bright=key*(vec3(.64,.683,.735)*(.8+.23*N.y)+tint*(.53*nl+.08));
  vec3 color=base*(bright+vec3(.04,.05,.079)+.42*lightOn*nv);
  color+=key*(gloss+.16*wet)*(.91*tint*spec+env*(.15+.67*fresnel)+vec3(.85,.91,1.)*strip*(.14+.24*metal));
  color+=vec3(.96,.57,.22)*movement.w*(.26+.42*nl);
  if(type==7)color=base*(.82+.38*key);
  gl_FragColor=vec4(color,1.);
}`
export function weaponMaterial(u,finish=patina()){
  const {sun,tintSun,zenith,day,rain,lightOn,inPack}=u
  return new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,uniforms:{
    sun,tintSun,zenith,day,rain,lightOn,inPack,quality:u.quality,
    directSun:u.directSun,lightMatrix:u.lightMatrix,shadowDepth:u.shadowDepth,
    movement:{value:new T.Vector4(0,0,0,0)},travel:{value:new T.Vector3()},spin:{value:0},wearSheet:{value:finish}
  }})
}
export function setMechanism(material,m,flash=0,spin=0){
  const u=material.uniforms
  if(!u?.movement)return
  u.movement.value.set(m?.cycle||0,m?.open||0,m?.cock||0,flash)
  u.travel.value.set(m?.travelX||0,m?.travelY||0,m?.travelZ||0)
  u.spin.value=spin
}

// Tie the teeth and chain to the action clock, including hit pauses.
export function setMelee(material,id,action){
  setMechanism(material)
  if(!action||!material.uniforms?.movement||id!=='fw145'&&id!=='fw146'&&id!=='fw148')return
  const {move,age,kind}=action
  const travel=material.uniforms.travel.value,t=Math.min(1,Math.max(0,age/move.end))
  if(id==='fw148'){
    const phase=(age-move.hit)/move.end
    const pulse=Math.sin(Math.PI*.5*(age<move.hit?age/move.hit:(1-t)/(1-move.hit/move.end)))
    const lag=(kind==='return'?-1:1)*Math.sin(2*Math.PI*phase)*pulse
    travel.set(lag,pulse*pulse,.51*pulse*Math.sin(8*phase))
  }else{
    const cycles=Math.round(move.end*(id==='fw145'?19:12))
    const spin=(t-Math.sin(t*Math.PI*2)/(2*Math.PI))*cycles
    travel.x=id==='fw145'?(spin-Math.round(spin))*.024:Math.sin(spin*Math.PI*2)*.011
  }
}
