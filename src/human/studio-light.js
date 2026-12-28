import {DirectionalLight,HemisphereLight} from 'three'

// Sky, ground, fill, key and the two rim lights share one fixed shader
// variant. Exposure is relative to the chosen key, including after reset.
const presets={
  Daylight:[[0xe2eeff,0x805e48,1.23],[0xe7f2ff,.87,-2,1.7,4],
    [0xfff1e1,2.52,3.45,4.1,3.9],[0xffd5b0,3.16,3,2,-3],[0xc9eaff,2.36,-4,3,-5]],
  Dusk:[[0xb0c0ed,0x634344,.91],[0x9cbbff,.8,1,3,4],
    [0xffae73,2.92,-5.1,2.1,2.8],[0xa4caff,3.8,4,3,-2.1],[0xff9d5d,4,-3,1,-4]],
  Overcast:[[0xdde8ff,0x9da9af,1.95],[0xeef4ff,.63,3,1,2],
    [0xf4f8ff,1.91,-1.6,5.4,3.5],[0xbfddf7,1.38,3,2,-3],[0xd8eeff,1.35,-4,3,-5]],
  Warm:[[0xffe6ca,0x855546,1.1],[0xffcf99,1,1,.9,4],
    [0xffc589,2.47,-4,3.1,4],[0xffe4ac,3,3,2,-3],[0xffcca1,2,-4,3,-5]],
  Moonlight:[[0xabcdf7,0x433865,.76],[0x819fca,.42,-2,1,3],
    [0xc3dafb,1.8,4,4.4,2.9],[0x91caff,3,3,3,-2],[0xd0e7ff,3.6,-4,2,-3]]
}
export const studioLights=Object.keys(presets)
export function mountLights(scene){
  const ambient=new HemisphereLight()
  const lamps=Array.from({length:4},()=>new DirectionalLight())
  scene.add(ambient,...lamps)
  const key=lamps[1]
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  key.shadow.normalBias=.009
  key.shadow.bias=-.00026
  Object.assign(key.shadow.camera,{left:-1.8,right:1.8,top:2.4,bottom:-1.1,near:2,far:12})
  key.shadow.camera.updateProjectionMatrix()
  let preset='Daylight',strength=1
  function apply(name=preset,power=strength){
    preset=name
    strength=power
    const [sky,...rest]=presets[preset]
    ambient.color.setHex(sky[0])
    ambient.groundColor.setHex(sky[1])
    ambient.intensity=sky[2]
    for(const [i,[color,level,x,y,z]] of rest.entries()){
      const light=lamps[i]
      light.color.setHex(color)
      light.intensity=level*(light===key?strength:1)
      light.position.set(x,y,z)
    }
  }
  apply()
  return {key,apply}
}
