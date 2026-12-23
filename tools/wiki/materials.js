import {DepthTexture,DoubleSide,LessEqualCompare,Matrix4,ShaderMaterial,TextureLoader,UnsignedShortType,Vector3} from 'three'
import {weaponMaterial} from '../../src/weapon-finish.js'
import {clothVertex,clothFragment} from '../../src/wardrobe/weave.js'

// Model inspection has no terrain, dynamic shadows, weather or world clock.
// Read the packed surface colour and the same tailoring attributes as the game.
function studyMaterial(cloth,uniforms){
  const vertexShader=(cloth?clothVertex:'attribute vec2 surfaceData;\n')+`
varying vec3 tone,plane,point;
void main(){
  vec3 p=position,n=normal;
  ${cloth?'tailor(p,n,0.);tone=dye;':`uint v=uint(surfaceData.y);
  tone=vec3(float((v>>16u)&255u),float((v>>8u)&255u),float(v&255u))*(1./255.);`}
  plane=normalMatrix*n;
  point=(modelViewMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*vec4(point,1.);
}
`
  const fragmentShader=(cloth?clothFragment:'')+`
varying vec3 tone,plane,point;
void main(){
  vec3 n=normalize(plane);
  if(!gl_FrontFacing)n=-n;
  vec3 base=tone;
  ${cloth?'base=printCloth(base);n=fabricNormal(n,point);':''}
  float key=max(0.,dot(n,normalize(vec3(-.74,1.,.66))));
  float rim=pow(1.-max(0.,n.z),3.)*max(0.,n.x);
  gl_FragColor=vec4(base*(vec3(.57,.65,.71)+key*vec3(.87,.77,.58))+rim*vec3(.71,.46,.23),1.);
}
`
  return new ShaderMaterial({side:DoubleSide,vertexShader,fragmentShader,uniforms,
    defines:cloth?{STATIC_PORTRAIT:1,FOLDED_PRINT:1}:{}})
}

export function finishes(files,redraw){
  const texture=src=>{
    const map=new TextureLoader().load(src,redraw)
    map.flipY=false
    map.anisotropy=4
    return {value:map}
  }
  let cloth,weapon,plain
  return geometry=>{
    const {dye,partData}=geometry.attributes
    if(dye)return cloth??=studyMaterial(true,{fabric:texture(files.fabric),dermis:texture(files.dermis)})
    if(!partData)return plain??=studyMaterial(false,{})
    if(weapon)return weapon
    // WebGL validates every sampler, including the unused outdoor shadow map.
    const depth=new DepthTexture(1,1,UnsignedShortType)
    depth.compareFunction=LessEqualCompare
    depth.needsUpdate=true
    const off={value:0},neutral={value:new Vector3(1,1,1)}
    return weapon=weaponMaterial({sun:neutral,tintSun:neutral,zenith:neutral,
      day:{value:1},inPack:{value:1},rain:off,lightOn:off,directSun:off,quality:off,
      lightMatrix:{value:new Matrix4()},shadowDepth:{value:depth}})
  }
}
