import {Box3,BufferGeometry,BufferAttribute} from 'three'

// A downward room lamp projects a wide cone. Only surfaces inside the
// current floor and roomExtent receive that light (bulbLight in shaders).
// The box encloses every segment from the source to those receivers,
// including PCF taps, normal bias, the feather at the walls and storm sway.
function envelope(region,light,extent){
  const p=light.position
  const floor=light.userData.roomFloor??p.y-2.33
  region.min.set(Math.min(extent.x,p.x)-1.1,floor-.27,Math.min(extent.y,p.z)-1.1)
  region.max.set(Math.max(extent.z,p.x)+1.1,p.y+.1,Math.max(extent.w,p.z)+1.1)
}

function release(slot,retiring=false){
  if(!slot.part)return
  // Keep shared buffers on a lamp change. If only the cut reached
  // WebGL, it must release those buffers when its source retires.
  if(!retiring)slot.part.attributes={}
  slot.part.dispose()
  slot.part=null
}

// Reject only triangles whose three vertices share an outside half-space.
// In particular a long roof, wall or landing can cross the whole room
// without a single corner in it. Preserve winding and submission order.
function retain(slot,limit){
  const {source,bounds,keep}=slot,idx=source.index.array
  const {array:v,stride}=source.attributes.position.data
  const {min:a,max:b}=bounds
  const end=Math.min(idx.length,slot.next+limit*3)
  let n=slot.count
  for(let i=slot.next;i<end;i+=3){
    const l=idx[i]*stride,m=idx[i+1]*stride,r=idx[i+2]*stride
    if(Math.min(v[l],v[m],v[r])>b.x||Math.max(v[l],v[m],v[r])<a.x||
       Math.min(v[l+2],v[m+2],v[r+2])>b.z||Math.max(v[l+2],v[m+2],v[r+2])<a.z||
       Math.min(v[l+1],v[m+1],v[r+1])>b.y||Math.max(v[l+1],v[m+1],v[r+1])<a.y)continue
    keep[n++]=idx[i];keep[n++]=idx[i+1];keep[n++]=idx[i+2]
  }
  const used=(end-slot.next)/3
  slot.count=n;slot.next=end
  if(end===idx.length){
    slot.keep=null
    if(n&&n<idx.length*.9){
      const part=slot.part=new BufferGeometry()
      part.attributes=source.attributes
      part.boundingSphere=source.boundingSphere
      part.boundingBox=source.boundingBox
      part.setIndex(new BufferAttribute(keep.slice(0,n),1))
    }
  }
  return used
}

export class RoomShadow{
  constructor(light,extent){
    this.light=light;this.extent=extent
    this.cache=new WeakMap()
    this.region=new Box3()
    this.local=new Box3()
    this.restore=[]
  }
  begin(camera){
    if(!this.light||camera!==this.light)return false
    envelope(this.region,camera,this.extent)
    // Amortise a city sector over successive frames after entering a house.
    // Until a cut is complete we draw the original mesh.
    this.budget=24576
    return true
  }
  // The sector group only translates. Cache in its local coordinates so
  // a world origin rebase does not invalidate the selection.
  visible(mesh,offset){
    const source=mesh.geometry,box=this.local.copy(this.region)
    box.min.sub(offset);box.max.sub(offset)
    if(!box.intersectsBox(source.boundingBox))return false
    if(source.index.count<6144||box.containsBox(source.boundingBox))return true
    let slot=this.cache.get(source)
    if(!slot){
      slot={source,bounds:new Box3()}
      source.addEventListener('dispose',event=>{
        if(event.contextLost)slot.part?.dispose()
        else release(slot,true)
      })
      this.cache.set(source,slot)
    }
    const data=source.attributes.position.data
    if(slot.data!==data.version||slot.index!==source.index.version||
       box.min.distanceToSquared(slot.bounds.min)>1e-8||box.max.distanceToSquared(slot.bounds.max)>1e-8){
      if(!this.budget)return true
      release(slot)
      slot.bounds.copy(box)
      slot.data=data.version;slot.index=source.index.version
      slot.next=slot.count=0
      slot.keep=new source.index.array.constructor(source.index.count)
    }
    if(slot.keep&&this.budget)this.budget-=retain(slot,this.budget)
    if(slot.keep)return true
    if(!slot.count)return false
    if(slot.part){
      this.restore.push(mesh,source)
      mesh.geometry=slot.part
    }
    return true
  }
  end(){
    const list=this.restore
    for(let i=0;i<list.length;i+=2)list[i].geometry=list[i+1]
    list.length=0
  }
}
