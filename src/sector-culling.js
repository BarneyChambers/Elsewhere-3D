import {Box3,BufferAttribute,BufferGeometry,DynamicDrawUsage,Frustum,Matrix4,Vector3} from 'three'
import {RoomShadow} from './room-shadow.js'
import {geometry} from './actors.js'
import {batchSphere,blockIndices,panoramaIndices,panoramaShift,panoramaTurn} from './mesh.js'
import {SIZE} from './geo.js'

// Surface 91 moves furthest. Its maximum displacement along either
// horizontal axis is .128 * (1.63 + 17.71 * .18) < .62 m in a storm.
// Include a little extra precision margin at long view distances.
export function sectorGeometry(batch,sway=false){
  if(batch.sphere?.length!==7)batch.sphere=batchSphere(batch.data,true)
  const geo=geometry(batch),shape=batch.sphere
  const [x,y,z,,hx,hy,hz]=shape,margin=sway?.75:.03
  geo.boundingBox=new Box3(new Vector3(x-hx-margin,y-hy-.03,z-hz-margin),
                           new Vector3(x+hx+margin,y+hy+.03,z+hz+margin))
  if(sway&&batch.blocks)batches.set(geo,{bounds:batch.blocks,index:geo.index,data:geo.attributes.position.data,cuts:[]})
  return geo
}

// Bounds are computed by the worker once. Only a single sector translation
// separates them from the current frustum. Reserve room for swaying trees,
// and a further four metres so small camera changes can reuse the same cut.
const slack=4,margin=1.2
const batches=new WeakMap()

function reusable(previous,current,box){
  const {min,max}=box
  for(let k=0;k<24;k+=4){
    const x=current[k]-previous[k],y=current[k+1]-previous[k+1],z=current[k+2]-previous[k+2]
    // The maximum increase in signed distance occurs at a box corner.
    // Every rejected block must still be outside its rejecting plane.
    if(x*(x>0?max.x:min.x)+y*(y>0?max.y:min.y)+z*(z>0?max.z:min.z)+current[k+3]-previous[k+3]>slack)return false
  }
  return true
}
function outside(bounds,i,planes){
  if(bounds[i]===-Infinity)return false
  for(let k=0;k<24;k+=4){
    const x=planes[k],y=planes[k+1],z=planes[k+2]
    if(x*bounds[i+(x>0?3:0)]+y*bounds[i+(y>0?4:1)]+z*bounds[i+(z>0?5:2)]+planes[k+3]<-slack-margin)return true
  }
  return false
}

function releasePart(slot,owner,retiring=false){
  if(!slot.part)return
  owner.bytes-=slot.part.index.array.byteLength
  // A resize must leave the shared buffers alive for other passes.
  // On final disposal the cut may be the only geometry Three ever saw.
  if(!retiring)slot.part.attributes={}
  slot.part.dispose()
  slot.part=null
}

// A cut may be the only geometry Three ever uploaded. Keep the
// selection and the byte count until the source is actually retired.
function releaseUploads(cuts){
  for(const slot of cuts)slot?.part?.dispose()
}

function updateCut(slot,source,bounds,planes,owner,step=blockIndices,limit=source.index.count*owner.fullFraction,maxSize=Infinity){
  slot.planes.set(planes)
  const {selected}=slot,indices=source.index.array
  let count=0,changed=false
  for(let i=0;i<selected.length;i++){
    const keep=outside(bounds,i*6,planes)?0:1
    if(keep!==selected[i])changed=true
    selected[i]=keep
    if(keep)count+=Math.min(step,indices.length-i*step)
  }
  slot.count=count
  if(!changed||!count||count>=limit)return 0
  const capacity=slot.part?.index.count||0
  if(count>capacity){
    releasePart(slot,owner)
    const part=slot.part=new BufferGeometry()
    part.attributes=source.attributes
    part.boundingBox=source.boundingBox
    part.boundingSphere=source.boundingSphere
    // A sun frustum often sees just a street corner. Grow geometrically
    // as it travels, sharing the original vertices even on a resize.
    const size=Math.max(capacity*2,Math.ceil(count*1.25/step)*step)
    const buffer=new indices.constructor(Math.min(indices.length,size,maxSize))
    part.setIndex(new BufferAttribute(buffer,1).setUsage(DynamicDrawUsage))
    owner.bytes+=buffer.byteLength
  }
  // Copy each consecutive run once, preserving triangle order and winding.
  const part=slot.part,index=part.index
  let n=0
  for(let i=0;i<selected.length;){
    if(!selected[i]){i++;continue}
    const start=i*step
    while(i<selected.length&&selected[i])i++
    const run=indices.subarray(start,i*step)
    index.array.set(run,n);n+=run.length
  }
  index.clearUpdateRanges()
  index.addUpdateRange(0,n)
  index.needsUpdate=true
  part.setDrawRange(0,n)
  return count>capacity?index.count:n
}

function sameSurvey(previous,current){
  for(let k=0;k<16;k+=4){
    const x=current[k]-previous[k],y=current[k+1]-previous[k+1],z=current[k+2]-previous[k+2]
    if(x*x+y*y+z*z>panoramaTurn**2||Math.abs(current[k+3]-previous[k+3])>panoramaShift)return false
  }
  return true
}

class SectorCuts{
  constructor(){
    this.bytes=0
    this.planes=new Float64Array(24)
    this.directions=[]
    this.restore=[]
  }
  begin(camera,frustum){
    this.frustum=frustum
    this.layer=camera.layers.mask
    // Reserve the local lamp/beam path for RoomShadow. Do not evict the
    // sun's index when a car turns its headlights on.
    this.active=this.layer===1||this.layer===4||this.layer===2&&camera.isOrthographicCamera
    // Check up to four times as many block tables when a pass skips
    // most of the source. Bound index uploads separately from the scan.
    this.scan=196608*4
    this.budget=196608
    // The sun changes slowly. In a moving view, only upload a replacement
    // if it can eliminate a substantial fraction of a sector.
    this.fullFraction=this.layer===2?.85:.6
    if(!this.active||this.layer===2)return
    // A turn moving the view by more than its slack in one sector would
    // make new uploads obsolete by the next frame. Keep any safe cuts,
    // then fall back to the full mesh until the camera slows down.
    const normal=frustum.planes[5].normal,previous=this.directions[this.layer]
    if(!previous)this.directions[this.layer]=normal.clone()
    else{
      if(previous.distanceToSquared(normal)>(slack/SIZE)**2)this.budget=0
      previous.copy(normal)
    }
  }
  setPanorama(mesh,bounds){
    const source=mesh.geometry,{index,attributes:{position,tone}}=source
    if(!bounds||bounds.length!==6*Math.ceil(index.count/panoramaIndices))return
    const entry=this.skyline={mesh,source,index,position,tone,bounds,cuts:[]}
    source.addEventListener('dispose',event=>{
      if(event.contextLost)return releaseUploads(entry.cuts)
      if(this.skyline===entry)this.skyline=null
      for(const slot of entry.cuts)if(slot)releasePart(slot,this,true)
    })
  }
  cutPanorama(hidden){
    const {layer,skyline,planes}=this
    if(!skyline||layer!==1&&layer!==4)return
    const {mesh,source,index,position,tone,bounds,cuts}=skyline
    if(!mesh.visible||!(mesh.layers.mask&layer)||mesh.geometry!==source||
      index!==source.index||position!==source.attributes.position||tone!==source.attributes.tone||
      index.version||position.version||tone.version||source.drawRange.count!==Infinity||source.drawRange.start)return
    // The renderer only rebases the panorama. Leave an unexpected transform
    // or a distant stale survey intact until a replacement arrives.
    const m=mesh.matrixWorld.elements
    if(m[0]!==1||m[5]!==1||m[10]!==1||m[1]||m[2]||m[4]||m[6]||m[8]||m[9]||
      Math.max(Math.abs(m[12]),Math.abs(m[13]),Math.abs(m[14]))>65536)return
    // horizonVertex biases clip Z near the terrain seam. Reject only at
    // the four side planes, never at a geometric near or far plane.
    planes.fill(0,16)
    for(let i=0,k=0;i<4;i++,k+=4){
      const {normal:{x,y,z},constant}=this.frustum.planes[i]
      planes[k]=x;planes[k+1]=y;planes[k+2]=z
      planes[k+3]=constant+x*m[12]+y*m[13]+z*m[14]
      if(!Number.isFinite(planes[k+3]))return
    }
    let slot=cuts[layer]
    if(slot?.cooldown)slot.cooldown--
    const maxSize=1<<20,limit=Math.min(index.count*.8,maxSize)
    if(!slot||!sameSurvey(slot.planes,planes)){
      // Keep a full draw during rapid pans and jumps. At most one index
      // upload (up to 4 MiB) every twelve visits per camera.
      if(!this.budget||slot?.cooldown)return
      if(!slot)slot=cuts[layer]={planes:new Float64Array(24),selected:new Uint8Array(bounds.length/6)}
      slot.cooldown=12
      // Share the original sort sphere, including when the first ever
      // draw uses a cut and Three has not yet derived it from the mesh.
      if(!source.boundingSphere)source.computeBoundingSphere()
      updateCut(slot,source,bounds,planes,this,panoramaIndices,limit,maxSize)
    }
    if(!slot.count){
      mesh.visible=false
      hidden.push(mesh)
    }else if(slot.count<limit){
      this.restore.push(mesh,source)
      mesh.geometry=slot.part
    }
  }
  visible(mesh,offset){
    if(!this.active)return true
    const source=mesh.geometry,batch=batches.get(source)
    if(!batch||source.index!==batch.index||source.attributes.position.data!==batch.data||
      batch.data.version||batch.index.version||source.drawRange.count!==Infinity||source.drawRange.start)return true
    const planes=this.planes
    for(let i=0,k=0;i<6;i++,k+=4){
      const {normal,constant}=this.frustum.planes[i]
      planes[k]=normal.x;planes[k+1]=normal.y;planes[k+2]=normal.z
      planes[k+3]=constant+normal.dot(offset)
    }
    let slot=batch.cuts[this.layer]
    if(!slot||!reusable(slot.planes,planes,source.boundingBox)){
      // A turn can uncover many sectors at once. Fall back to the complete
      // source until we can afford a replacement, never a stale view.
      if(this.budget<=0||this.scan<=0)return true
      this.scan-=source.index.count
      if(!slot){
        slot=batch.cuts[this.layer]={planes:new Float64Array(24),selected:new Uint8Array(batch.bounds.length/6)}
        if(!batch.owner){
          batch.owner=this
          source.addEventListener('dispose',event=>{
            if(event.contextLost)return releaseUploads(batch.cuts)
            for(const cut of batch.cuts)if(cut)releasePart(cut,batch.owner,true)
            batches.delete(source)
          })
        }
      }
      this.budget-=updateCut(slot,source,batch.bounds,planes,this)
    }
    if(!slot.count)return false
    if(slot.count>=source.index.count*this.fullFraction)return true
    this.restore.push(mesh,source)
    mesh.geometry=slot.part
    return true
  }
  end(){
    const a=this.restore
    for(let i=0;i<a.length;i+=2)a[i].geometry=a[i+1]
    a.length=0
  }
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
  const room=new RoomShadow(lamp,roomExtent),cuts=new SectorCuts()
  const box=new Box3(),view=new Box3(),clip=new Matrix4(),frustum=new Frustum()
  const hidden=[],acrossX=slab(),acrossZ=slab()
  let mask,ortho,local
  function test(mesh,offset,staticBatch=false){
    if(!mesh||!mesh.visible||!(mesh.layers.mask&mask)||!mesh.geometry.boundingBox)return
    box.copy(mesh.geometry.boundingBox).translate(offset)
    if(view.intersectsBox(box)&&frustum.intersectsBox(box)&&
      (!ortho||acrossX.overlaps(box)&&acrossZ.overlaps(box))&&
      (!staticBatch||(local?room:cuts).visible(mesh,offset)))return
    mesh.visible=false
    hidden.push(mesh)
  }
  function restorePass(){
    if(local)room.end()
    cuts.end()
    for(const mesh of hidden)mesh.visible=true
    hidden.length=0
  }
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    // A failed draw can skip Three's onAfterRender. Never cull the next
    // camera against a previous camera's temporary index or visibility.
    if(hidden.length||cuts.restore.length||room.restore.length)restorePass()
    local=room.begin(camera)
    mask=camera.layers.mask
    if(!(mask&7))return
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth)
    scenery?.clip(frustum,mask)
    cuts.begin(camera,frustum)
    cuts.cutPanorama(hidden)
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
  scene.onAfterRender=cuts.restorePass=restorePass
  return cuts
}
