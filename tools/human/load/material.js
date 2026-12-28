import {DoubleSide,Group,MeshBasicMaterial,ShaderMaterial,Vector2} from 'three'
import {streetColour,vertex} from '../../../src/shaders.js'
import {uniformCloth} from '../../../src/infected-designs.js'
import {clothFragment} from '../../../src/wardrobe/weave.js'
import {noiseTexture} from '../../../src/textures.js'

// Reuse the production instance vertex program, two-row horde addressing,
// body variation and costume shader. A simple studio fragment isolates the
// character draw from the world's shadow, reflection and fog passes.
const fragment=`
varying vec3 vn, vc, rest, vp;
varying vec2 st;
varying float cutaway;
uniform sampler2D cloud;
${streetColour}
float sat(float x){return clamp(x,0.,1.);}
float noise2(vec2 p){
  vec2 f=fract(p);
  return textureLod(cloud,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r;
}
#ifdef INFECTED
  flat varying int uniformRow, cutPanel;
  varying vec2 cutInfo, outerwear;
  varying float identity, crowdCoverage;
  uniform highp sampler2D wardrobe;
  uniform float bloodOn;
  ${uniformCloth}
#elif defined(TAILORED)
  ${clothFragment}
#else
  uniform sampler2D coat;
#endif
void main(){
  if(cutaway>.5)discard;
  vec3 ink=vc;
  vec3 n=normalize(vn);
  if(!gl_FrontFacing)n=-n;
  #ifdef INFECTED
    if(uniformRow>=0)ink=uniformDye();
    ink*=.824+.176*smoothstep(.0,.461,rest.y);
  #elif defined(TAILORED)
    ink=printCloth(vc);
    n=fabricNormal(n,vp);
  #elif !defined(DISTANT)
    ink*=texture2D(coat,st).rgb;
  #endif
  #ifdef CITIZEN
    ink=streetDye(ink,rest);
  #endif
  float sun=max(0.,dot(n,normalize(vec3(-.43,.74,.81))));
  float edge=max(0.,dot(n,normalize(vec3(.7,.61,-.53))));
  gl_FragColor=vec4(ink*(vec3(.63,.68,.72)+vec3(.58,.54,.48)*sun)+vec3(.12,.17,.18)*edge,1.);
}
`

export function loadView(clips,mesh){
  const uniforms={time:{value:0},windVelocity:{value:new Vector2()},shift:{value:new Vector2()},
    poses:{value:null},cloud:{value:noiseTexture()}}
  return {uniforms,scene:new Group(),player:{clips,mesh},trimMat:new MeshBasicMaterial(),
    material(extra={}){
      return new ShaderMaterial({uniforms:{...uniforms,...extra},vertexShader:vertex,
        fragmentShader:fragment,side:DoubleSide})
    }}
}
