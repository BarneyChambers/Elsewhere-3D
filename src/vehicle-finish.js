import {wiperAngle} from './vehicle-electrics.js'
import {DynamicDrawUsage,InstancedBufferAttribute,Vector4} from 'three'

// Preserve instancing. Four bytes per car, in bonnet/right/boot/left order,
// drive the same deformation on body, glazing, lamps, hinges and plates.
export function installDamage(geo,capacity){
  const attr=new InstancedBufferAttribute(new Uint8Array(capacity*4),4,true)
  attr.setUsage(DynamicDrawUsage)
  geo.setAttribute('damageZones',attr)
}
export function setDamage(mesh,i,v){
  const a=mesh.geometry.attributes.damageZones
  if(!a)return
  const d=v.dents
  if(d)a.setXYZW(i,d[0],d[1],d[2],d[3])
  else a.setXYZW(i,0,0,0,0)
  if(i===0)a.needsUpdate=true
}
export function springUniforms(){
  return {glassState:{value:new Vector4()},deflection:{value:new Vector4()},wheelMotion:{value:new Vector4()}}
}
export function springPose(mat,v,fit){
  const f=v.flex||[0,0,0,0]
  mat.uniforms.glassState.value.set(wiperAngle(v),v.dents?.[0]||0,0,0)
  mat.uniforms.deflection.value.set(f[0],f[1],f[2],f[3])
  mat.uniforms.wheelMotion.value.set(v.wheelAngle||0,(v.travel||0)/fit.hub,v.steer||0,v.rearTurn??(v.travel||0)/fit.hub)
}

export const chassisVertex=`
#if defined(CABIN) || defined(COACH)
 attribute vec4 damageZones;
 uniform vec4 wheelMotion,deflection;
 varying float crease;
 #ifdef CABIN
 uniform vec4 axleData;
 #endif
 void bendBody(inout vec3 p){
   float edge=mix(damageZones.z,damageZones.x,step(0.,p.x))*smoothstep(1.314,2.26,abs(p.x));
   float flank=mix(damageZones.w,damageZones.y,step(0.,p.z))*smoothstep(.396,.833,abs(p.z));
   flank*=smoothstep(.131,.593,p.y)*(1.-smoothstep(.73,1.625,p.y));
   float fold=sin(p.z*13.83+p.x*6.31+p.y*17.6);
   crease=edge+flank;
   p.x-=sign(p.x)*edge*(.365+.04*fold);
   p.z-=sign(p.z)*flank*(.112+.043*fold);
   p.y+=edge*(.042+.058*fold)+flank*.026*fold;
 }
 void articulatedWheel(inout vec3 p,inout vec3 n,vec3 hub,float influence,bool rotateDisc){
   vec3 delta=p-hub;
   if(rotateDisc){
     float a=hub.x>0.?wheelMotion.y:wheelMotion.w;
     float c=cos(a),s=sin(a);
     mat2 spin=mat2(c,-s,s,c);
     delta.xy=spin*delta.xy;n.xy=spin*n.xy;
   }
   if(hub.x>0.){
     float a=wheelMotion.x*influence;
     mat2 steer=mat2(cos(a),sin(a),-sin(a),cos(a));
     delta.xz=steer*delta.xz;n.xz=steer*n.xz;
   }
   float compression=hub.x<0.?(hub.z<0.?deflection.x:deflection.y):(hub.z<0.?deflection.z:deflection.w);
   p=hub+delta+vec3(0.,compression*influence,0.);
 }
#endif
`

// Coordinates are measured on the glass, so turning the camera never
// dislodges a droplet. The two arcs also define where water gets swept.
export const windshieldFunctions=`
#ifdef GLAZING
 uniform vec4 glassState;
 float bead(vec2 p,float speed,out float glint){
   vec2 grid=floor(p);
   float seed=hash2(grid);
   float life=fract(time*speed*(.235+.381*seed)+seed*47.19);
   vec2 q=fract(p)-mix(vec2(.204),vec2(.796),vec2(seed,hash2(grid+vec2(15.7,69.))));
   q.y+=(life-.47)*.359;
   float r=mix(.036,.173,seed*seed)*smoothstep(.0,.235,life)*(1.-smoothstep(.79,.99,life));
   float s=length(q*vec2(1.28,.928));
   glint=(1.-smoothstep(.01,.069,length(q+vec2(.031,.054))))*step(.092,r);
   return (1.-smoothstep(r*.7,r+.036,s))*smoothstep(.005,.061,r);
 }
 void onGlass(inout vec3 paint,inout float glow,inout float alpha,inout float gloss,float grime){
   float h=rest.y-rails.x;
   float f=clamp(h/(rails.y-rails.x),0.,1.);
   bool wind=rest.x>mix(sideWindows.z,sideWindows.w,f)-.048;
   float rainFilm=max(0.,rain-snow*.63);
   float sparkle=0.,drop=0.,clear=0.,blade=0.,rim=0.;
   vec2 glass=vec2(rest.z,h);
   if(wind){
     glass.y=f*length(vec2(rails.y-rails.x,sideWindows.z-sideWindows.w));
     float angle=glassState.x;
     vec2 along=vec2(-cos(angle),sin(angle));
     float height=length(vec2(rails.y-rails.x,sideWindows.z-sideWindows.w));
     for(int i=0;i<2;i++){
       vec2 p=glass-vec2(i==0?-.061:.516,-.018);
       // Circular swept area and the split metal arm, including its hinge.
       float r=length(p);
       float reach=min(.588,height*.951);
       float ang=atan(p.y,-p.x),u=dot(along,p),v=dot(along.yx*vec2(1.,-1.),p);
       float track=smoothstep(.04,.103,r)*(1.-smoothstep(reach-.009,reach+.004,r))*
         (1.-smoothstep(1.683,1.721,ang));
       clear=max(clear,track*(.55+.44*(1.-smoothstep(.0,1.24,abs(ang-angle)))));
       float arm=1.-smoothstep(.003,.006,abs(v-.038*u));
       float band=1.-smoothstep(.0025,.005,abs(v));
       float rubber=band*step(.069,u)*step(u,reach);
       arm*=step(0.,u)*step(u,.308);
       float joint=1.-smoothstep(.009,.013,length(vec2(u-.289,v-.007)));
       blade=max(blade,max(rubber,max(arm,joint)));
       rim=max(rim,.13*arm*(1.-smoothstep(.0,.004,abs(v-.038*u-.002)))+.05*joint);
     }
   }else glass.x=rest.x;
   if(rainFilm>.008){
     float light;
     drop=bead(glass*35.,.696,light);sparkle+=light;
     if(quality>0){
       drop+=bead(glass*88.+.14,.989,light)*.79;sparkle+=light*.74;
     }
     float water=rainFilm*(1.-clear*.969);
     drop*=water;sparkle*=water;
   }
   float wiped=1.-.9*clear;
   alpha=clamp(.04+.161*grime*wiped+.124*rainFilm*wiped+.43*drop+.45*sparkle,.0,.84);
   paint=mix(vec3(.21,.309,.378),horizon,.163+.664*drop);
   gloss=.119+.22*drop;
   float crack=0.;
   if(wind&&glassState.y>.23){
     vec2 p=glass-vec2(-.164,.175);
     float a=atan(p.y,p.x);
     float ring=length(p)*16.;
     float edge=abs(fract(a*2.069+noise2(floor(p*48.))*.03)-.5);
     float radial=abs(fract(ring+.206*sin(a*6.)+.081*sin(a*19.))-.5);
     crack=(1.-smoothstep(.001,.013,min(edge*max(.62,ring),radial*1.23)))*
       (1.-smoothstep(.33,glassState.y*4.25,ring));
     alpha=max(alpha,crack*.762);
     sparkle+=crack*.68;
   }
   if(sparkle>.014){glow=.51+sparkle*.72;paint=mix(paint,vec3(.93,.98,1.),sparkle);}
   if(blade>.0){
     paint=mix(paint,vec3(.023+rim),blade);
     glow=0.;gloss*=1.-blade;
     alpha=max(alpha,blade);
   }
 }
#endif
`


export const chassisDeform=`
#ifdef CABIN
  // Some source models weld the wheel arch to the tyre. Blend flex at
  // that seam and leave the rotating disc to the separate hub geometry.
  float axis=position.x<0.?axleData.x:axleData.y;
  vec3 hub=vec3(axis,axleData.z,sign(position.z)*(axleData.w-.11));
  float radial=length(position.xy-hub.xy);
  float rubber=(1.-smoothstep(.29,.387,radial))*smoothstep(.45,.60,abs(position.z));
  rubber*=1.-smoothstep(axleData.w-.021,axleData.w+.042,abs(position.z));
  if(vehicleInfo.y>.5&&rubber>0.)articulatedWheel(transformed,objectNormal,hub,rubber,false);
  vec3 body=transformed;
  bendBody(body);
  transformed=mix(body,transformed,rubber);
  crease*=1.-rubber;
#endif
`

export const enamelFinish=`
#ifdef CABIN
 float trimID=floor(fract(vehicleInfo.x)*64.+.5);
 float inset=step(.698,abs(rest.z))*smoothstep(.39,.455,rest.y)*(1.-smoothstep(.814,.89,rest.y))*(1.-smoothstep(1.69,1.841,abs(rest.x)));
 float pin=abs(rest.y-.754);
 float faded=1.-smoothstep(.661,.82,mud);
 if(trimID>=16.){
   // A fresh coat retains the original seams, panel shading and dirt.
   vec3 primer=vec3(dot(body,vec3(.299,.587,.114)));
   albedo=mix(albedo,primer*vc*1.21,enamel*.89);
   shine+=.133*enamel;
   if(trimID==17.){
     float edge=1.-smoothstep(.012,.021,abs(pin-.04));
     albedo=mix(albedo,vec3(.974,.86,.603),edge*inset*faded);
     albedo*=1.-.54*inset*(1.-smoothstep(.006,.015,pin));
   }else if(trimID==18.){
     float roof=step(.79,rest.y)*smoothstep(.51,.84,abs(n.y))*smoothstep(.1,.38,enamel);
     float strip=1.-smoothstep(.081,.093,abs(abs(rest.z)-.138));
     float band=1.-smoothstep(.071,.085,abs(rest.y-.638));
     albedo=mix(albedo,vec3(.952,.849,.65),max(roof*strip,inset*band)*faded);
     albedo*=1.-.66*inset*(1.-smoothstep(.014,.023,abs(rest.y-.639)));
   }
 }else if(trimID>=3.&&trimID<8.){
   float stripe=(1.-smoothstep(.009,.019,pin))*inset*faded;
   albedo=mix(albedo,vec3(.93,.81,.584),stripe*.68);
   albedo*=1.-.45*inset*(1.-smoothstep(.004,.012,abs(pin-.025)));
 }else if(trimID>=8.&&trimID<12.){
   float sill=smoothstep(.68,.77,abs(rest.z))*(1.-smoothstep(.534,.56,rest.y))*smoothstep(.21,.34,rest.y);
   albedo=mix(albedo,vec3(.137,.15,.152),sill*.74);
 }
 if(crease>.002){
   float scraped=smoothstep(.285,.72,crease+mud*.48+noise2(plane*vec2(37.,117.))*.39-.28);
   vec3 metal=mix(vec3(.147,.128,.101),vec3(.659,.669,.6),smoothstep(.42,.655,mud));
   albedo=mix(albedo,metal,scraped*.91);
   spec+=.18*scraped;shine+=.091*scraped;
 }
#endif
`
