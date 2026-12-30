import {BufferGeometry,Group,Skeleton,SkinnedMesh,Sphere,Texture} from 'three'
import {humanLights,inWorld} from './lighting.js'
import {outfitMaterial,equipmentMaterial} from './outfit-materials.js'
import {skinMaterial} from './skin.js'

// A detailed actor can replace the fallback rig several frames after arrival.
// Prepare the same program keys without decoding anyone's appearance or
// retaining a player, a pose, or any of the optional wardrobe textures.
export function humanSample(world){
  const group=new Group(),empty=new BufferGeometry(),rig=new Skeleton()
  // A non-null map selects USE_MAP. It needs no image for an empty draw.
  const map=new Texture()
  const materials=[skinMaterial(map,true),skinMaterial(map,false),
    ...['cloth','eyes','mouth','hair'].map(name=>outfitMaterial(name,map)),equipmentMaterial()]
  // Light counts are part of the program key. Keep these lights local to
  // this group so the dashboard and instanced outfits keep their own keys.
  humanLights(group)
  for(const material of materials){
    const mesh=new SkinnedMesh(empty,material)
    mesh.bind(rig)
    mesh.boundingSphere=new Sphere()
    mesh.frustumCulled=false
    inWorld(mesh,world)
    group.add(mesh)
  }
  return group
}
