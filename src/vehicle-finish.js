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
  return {deflection:{value:new Vector4()},wheelMotion:{value:new Vector4()}}
}
export function springPose(mat,v,fit){
  const f=v.flex||[0,0,0,0]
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
 if(trimID>=3.&&trimID<8.){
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
