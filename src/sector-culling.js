import {Box3,Frustum,Matrix4,Vector3} from 'three'
import {RoomShadow} from './room-shadow.js'
import {geometry} from './actors.js'
import {batchSphere} from './mesh.js'

// Surface 91 moves furthest. Its maximum displacement along either
// horizontal axis is .128 * (1.63 + 17.71 * .18) < .62 m in a storm.
// Include a little extra precision margin at long view distances.
export function sectorGeometry(batch,sway=false){
  if(batch.sphere?.length!==7)batch.sphere=batchSphere(batch.data,true)
  const geo=geometry(batch),shape=batch.sphere
  const [x,y,z,,hx,hy,hz]=shape,margin=sway?.75:.03
  geo.boundingBox=new Box3(new Vector3(x-hx-margin,y-hy-.03,z-hz-margin),
                           new Vector3(x+hx+margin,y+hy+.03,z+hz+margin))
  return geo
}

// Long, diagonal sun frusta can pass a sector corner without touching it.
// Check the two extra axes normal to the light ray and a horizontal edge.
function slab(){
  const axis=new Vector3()
  let low,high
  return {
    project(inverse,x,y,z){
      axis.set(x,y,z)
      const m=inverse.elements
      const center=x*m[12]+y*m[13]+z*m[14]
      const radius=Math.abs(x*m[0]+y*m[1]+z*m[2])+Math.abs(x*m[4]+y*m[5]+z*m[6])+.001
      low=center-radius;high=center+radius
    },
    overlaps({min,max}){
      const {x,y,z}=axis
      return x*(x>0?max.x:min.x)+y*(y>0?max.y:min.y)+z*(z>0?max.z:min.z)>=low&&
             x*(x>0?min.x:max.x)+y*(y>0?min.y:max.y)+z*(z>0?min.z:max.z)<=high
    }
  }
}

// Sectors only translate, so each local box is still axis-aligned after a
// rebase. Keep Three's existing sphere check and sort key. Only suppress
// meshes for this render pass, preserving the normal LOD and layer rules.
export function installSectorCulling(scene,tiles,scenery,lamp,roomExtent){
  const room=new RoomShadow(lamp,roomExtent)
  const box=new Box3(),view=new Box3(),clip=new Matrix4(),frustum=new Frustum()
  const hidden=[],acrossX=slab(),acrossZ=slab()
  let mask,ortho,local
  function test(mesh,offset,staticBatch=false){
    if(!mesh||!mesh.visible||!(mesh.layers.mask&mask)||!mesh.geometry.boundingBox)return
    box.copy(mesh.geometry.boundingBox).translate(offset)
    if(view.intersectsBox(box)&&frustum.intersectsBox(box)&&
      (!ortho||acrossX.overlaps(box)&&acrossZ.overlaps(box))&&
      (!local||!staticBatch||room.visible(mesh,offset)))return
    mesh.visible=false
    hidden.push(mesh)
  }
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    local=room.begin(camera)
    mask=camera.layers.mask
    if(!(mask&7))return
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth)
    scenery?.clip(frustum,mask)
    clip.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    view.min.set(-1,-1,camera.reversedDepth?0:-1);view.max.set(1,1,1)
    view.applyMatrix4(clip)
    ortho=camera.isOrthographicCamera
    if(ortho){
      const m=camera.matrixWorld.elements
      acrossX.project(clip,m[9],-m[8],0)
      acrossZ.project(clip,0,-m[10],m[9])
    }
    for(const t of tiles.values()){
      if(!t.group.visible)continue
      const p=t.group.position
      test(t.floor,p);test(t.glass,p)
      // Animated and restored impacts can cross the baked bounds.
      if(t.d.struck||t.d.felled)continue
      test(t.base,p,!t.d.breakage);test(t.near,p,!t.d.breakage)
    }
  }
  scene.onAfterRender=()=>{
    if(local)room.end()
    for(const mesh of hidden)mesh.visible=true
    hidden.length=0
  }
}
