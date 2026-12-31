import {HemisphereLight,DirectionalLight} from 'three'

export function humanLights(scene){
  const sky=new HemisphereLight(0xe0edff,0xa18b73,1.47)
  const sun=new DirectionalLight(0xffefda,2.6)
  sun.position.set(-2,3,2)
  // Keep the reflection (2) and wardrobe (3) on the prepared light
  // counts. Otherwise the first reflected actor links a second shader
  // for each visible material in the middle of a frame.
  for(const light of [sky,sun]){
    light.layers.enable(2)
    light.layers.enable(3)
  }
  scene.add(sky,sun)
  return (u,room)=>{
    const day=u.day.value
    const flash=u.flash.value
    sky.intensity=.28+1.47*day+flash+(room?.27:0)
    sun.intensity=(room?.45:1)*(.28+2.55*u.directSun.value+.45*day)
    sun.position.copy(day>.1?u.sun.value:u.moon.value)
    sun.color.setHex(day>.1?0xffefda:0xb5c9ff)
  }
}

// The game composites display-space colours in a linear offscreen target.
// Convert once here. Studio has its own colour-managed canvas and key light.
const response=`
  if(hmPack>.5){
    vec3 n=normalize(normal);
    vec3 key=normalize(vec3(-.74,1.,.66));
    outgoingLight=diffuseColor.rgb*(vec3(.62,.68,.78)+max(0.,dot(n,key))*vec3(1.1,.94,.73));
    outgoingLight+=pow(1.-max(0.,n.z),3.)*max(0.,n.x)*vec3(.33,.19,.1);
  }else{
    if(hmSight>0. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<hmSight)discard;
    vec3 wp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec3 wn=(vec4(normal,0.)*viewMatrix).xyz;
    if(hmQuality>0 && hmSun>.012){
      vec3 p=(hmLight*vec4(wp+wn*.023,1.)).xyz*.5+.5;
      vec3 edge=abs(p-.5);
      if(max(edge.x,max(edge.y,edge.z))<.497){
        float vis=texture(hmShadow,vec3(p.xy,p.z-.00017));
        outgoingLight*=1.-.52*hmSun*(1.-vis);
      }
    }
    vec3 delta=hmLamp.xyz-wp;
    float d=max(.04,dot(delta,delta));
    float lamp=hmLamp.w*max(.0,dot(wn,delta*inversesqrt(d)))/(1.+.33*d);
    outgoingLight+=diffuseColor.rgb*vec3(1.,.76,.5)*min(1.,lamp);
  }
  outgoingLight=sRGBTransferOETF(vec4(outgoingLight,1.)).rgb;
`
const hdr=`uniform float hmSight, hmPack, hmSun;
uniform int hmQuality;
uniform vec4 hmLamp;
uniform mat4 hmLight;
uniform highp sampler2DShadow hmShadow;
`
export function inWorld(mesh,u,sight){
  const mat=mesh.material
  if(!u?.inPack||mat.userData.hmWorld)return
  const before=mat.onBeforeCompile,key=mat.customProgramCacheKey()+'-world-v1'
  mat.userData.hmWorld=true
  mat.customProgramCacheKey=()=>key
  mat.onBeforeCompile=(shader,renderer)=>{
    before.call(mat,shader,renderer)
    Object.assign(shader.uniforms,{hmSight:sight??{value:0},hmPack:u.inPack,hmShadow:u.shadowDepth,
      hmLight:u.lightMatrix,hmSun:u.directSun,hmQuality:u.quality,hmLamp:u.roomLamp})
    shader.fragmentShader=hdr+shader.fragmentShader.replace('#include <opaque_fragment>',response+'\n#include <opaque_fragment>')
  }
}
