import {Color,MeshStandardMaterial,Vector4} from 'three'

// Pigmentation follows the unposed neutral surface. A mark must stay put
// while the jaw, shape or posture changes. Units are metres in HM08 space.
const common=`
varying vec3 vHuman;
uniform vec4 hmDetail,hmMarks,hmAge,hmWeather,hmDamage;
float grain(vec3 p){
  vec3 h=fract(p*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float softNoise(vec3 p){
  vec3 u=fract(p);u=u*u*(3.-2.*u);
  vec3 a=floor(p),x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
  return mix(mix(mix(grain(a),grain(a+x),u.x),mix(grain(a+y),grain(a+x+y),u.x),u.y),
    mix(mix(grain(a+z),grain(a+z+x),u.x),mix(grain(a+z+y),grain(a+z+x+y),u.x),u.y),u.z);
}
float spot(vec3 p,vec3 center,vec3 extent){
  vec3 d=(p-center)/extent;
  return 1.-smoothstep(.05,1.,dot(d,d));
}
`
const layers=`
  vec3 hp=vHuman;
  vec3 hpAbs=vec3(abs(hp.x),hp.yz);
  float cheek=spot(hpAbs,vec3(.046,.702,.126),vec3(.046,.04,.054));
  float chin=spot(hpAbs,vec3(.023,.636,.129),vec3(.06,.044,.056));
  float nose=spot(hpAbs,vec3(.0,.698,.154),vec3(.026,.057,.043));
  float lip=spot(hpAbs,vec3(.002,.667,.15),vec3(.032,.012,.022));
  float warm=cheek*.18+nose*.09+lip*.34;
  vec3 p=hp+hmAge.w;
  float stain=softNoise(p*17.);
  float patchiness=stain*.56+softNoise(p*51.)*.44;
  vec3 skin=diffuseColor.rgb*(1.+vec3(.23,-.17,-.08)*warm*2.);
  skin*=mix(vec3(1.),vec3(.83,.67,.57),hmDamage.w*smoothstep(-.2,.6,hp.y));
  skin*=1.-hmMarks.x*.32*smoothstep(.7,.82,patchiness);
  float scar=abs(hp.x-.022+.24*(hp.y-.72)+.001*stain);
  float cut=(1.-smoothstep(.0007,.002,scar))*spot(hp,vec3(.022,.72,.127),vec3(.028,.056,.058));
  skin=mix(skin,skin*vec3(1.46,1.12,1.07)+.022,cut*max(hmMarks.y,hmDamage.y));
  float bruised=hmDamage.x*spot(hp,vec3(-.045,.71,.114),vec3(.053,.046,.071))*(.55+.45*stain);
  skin=mix(skin,skin*vec3(.56,.28,.52),bruised);
  // The arm design follows the same position attribute on both sides of a UV seam.
  float band=abs(length((hp.xy-vec2(.266,.415))*vec2(1.,.88))-.038);
  float tattoo=(1.-smoothstep(.002,.004,band))*smoothstep(-.02,.025,hp.z);
  tattoo=max(tattoo,spot(hp,vec3(.266,.416,.055),vec3(.013,.025,.05)));
  skin=mix(skin,vec3(.024,.041,.048),hmMarks.z*tattoo*.84);
  float hmPore=0.;
  #ifdef HM_CLOSE
    float footprint=length(fwidth(hp));
    float micro=1.-smoothstep(.00075,.003,footprint);
    vec3 cell=p*221.;
    float freckles=smoothstep(.9-hmDetail.x*.25,.98-hmDetail.x*.24,grain(floor(cell)));
    freckles*=1.-smoothstep(.13,.38,length(fract(cell)-.5));
    skin*=1.-freckles*hmDetail.x*(.16+.44*max(cheek,nose))*micro;
    float mole=spot(hp,vec3(-.041,.68,.13),vec3(.0026,.0025,.023));
    skin*=1.-hmDetail.y*.74*mole;
    float grainValue=softNoise(p*1180.);
    float beard=chin*(1.-lip)*hmDetail.z;
    float hair=smoothstep(.2,.28,abs(hp.x))*hmDetail.w;
    skin*=1.-max(beard,hair*.72)*(.16+.51*grainValue);
    float creases=spot(hpAbs,vec3(.029,.767,.108),vec3(.057,.036,.051))+
      spot(hpAbs,vec3(.057,.73,.12),vec3(.022,.018,.038));
    float wrinkle=pow(.5+.5*cos(hp.y*890.+8.*stain+hp.x*20.),7.)*creases*hmAge.y;
    float stretch=spot(hpAbs,vec3(.118,.135,.075),vec3(.075,.11,.095))*
      pow(.5+.5*sin(hp.x*525.+hp.y*100.+stain*7.),11.)*hmMarks.w;
    skin*=1.+(.21*stretch-.23*wrinkle)*micro;
    hmPore=(grainValue-.5)*hmAge.x*micro;
    skin*=1.+hmPore*.12;
  #endif
  float decay=hmWeather.w;
  float grey=dot(skin,vec3(.299,.587,.114));
  skin=mix(skin,vec3(.78,.84,.62)*grey,decay*.88);
  skin*=1.-decay*(.1+.38*smoothstep(.44,.78,patchiness));
  skin=mix(skin,vec3(.075,.044,.021),hmWeather.y*smoothstep(.27,.77,patchiness));
  float stainMask=smoothstep(.54,.76,patchiness+.21*hmWeather.z);
  skin=mix(skin,vec3(.139,.008,.006),stainMask*hmWeather.z);
  diffuseColor.rgb=skin*(1.-.09*hmWeather.x);
`
const stops=[0xffdcc5,0xefb391,0xce8864,0x985839,0x623724,0x3d2118].map(c=>new Color(c))
const tint=new Color()
export function skinMaterial(map,close=true){
  const mat=new MeshStandardMaterial({map,roughness:.61,name:'HM08 skin'})
  if(close)mat.defines.HM_CLOSE=1
  const params=mat.userData
  for(const name of ['hmDetail','hmMarks','hmAge','hmWeather','hmDamage'])params[name]={value:new Vector4()}
  mat.customProgramCacheKey=()=>close?'hm-skin-1':'hm-skin-1-mid'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,params)
    shader.vertexShader='attribute vec3 hmRest; varying vec3 vHuman;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vHuman=hmRest;')
    shader.fragmentShader=common+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+layers)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.32*hmWeather.x-.077*(nose+lip)+.14*hmPore,.19,.9);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        #ifdef HM_CLOSE
          normal=normalize(normal+vec3(dFdx(hmPore),dFdy(hmPore),0.)*.19);
        #endif`)
      .replace('#include <opaque_fragment>',`
        float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
        outgoingLight+=outgoingLight*vec3(.31,.073,.032)*rim*(1.-hmWeather.w);
        #include <opaque_fragment>`)
  }
  return mat
}
export function skinAppearance(mat,{style:s,morphs:m,seed,state}){
  const u=mat.userData,f=s.tone*(stops.length-1),i=Math.min(stops.length-2,Math.floor(f))
  mat.color.copy(stops[i]).lerp(stops[i+1],f-i).multiply(tint.setHex(s.skinTint))
  mat.color.r*=.93+.14*s.undertone
  mat.color.b*=1.16-.32*s.undertone
  u.hmDetail.value.set(s.freckles,s.moles,s.stubble,s.bodyHair)
  u.hmMarks.value.set(s.birthmarks,s.scars,s.tattoos,s.stretchMarks)
  u.hmAge.value.set(s.pores,Math.min(1,s.wrinkles+Math.max(0,(m.age-35)/80)),s.stubble,(seed%4093)/8191)
  exposeSkin(mat,state,true)
}
export function exposeSkin(mat,state,blood){
  const u=mat.userData
  u.hmWeather.value.set(Math.max(state.wetness,state.sweat*.76),state.dirt,blood?state.blood:0,(state.infection+1)/6)
  u.hmDamage.value.set(state.bruising,state.scarring,state.wear,state.sun)
  u.hmDetail.value.z=Math.max(u.hmAge.value.z,state.beardGrowth)
}
