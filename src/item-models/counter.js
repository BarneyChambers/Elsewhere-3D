import {Batch,STRIDE} from '../mesh.js'
import {items} from '../items.js'
import {goodsBatch,faceUp} from './objects.js'

// A small number of sides still reads round at counter height. Retain
// the outline and markings, even on more complicated jars and servings.
class CounterBatch extends Batch{
  constructor(sides){super();this.sides=sides}
  beam(a,b,r,c,t,n=5,top=r,cap=false){
    super.beam(a,b,r,c,t,Math.min(n,this.sides),top,cap)
  }
}

const cache=new Map(),small=new Map()
function prepare(id,compact){
  const item=items[id]
  if(item.costume||item.souvenir||item.slot||item.throwable||item.exclusive)return
  let model
  const budget=(compact?392:510)*3
  for(const sides of compact?[7,6,5,4]:[9,6,5]){
    model=goodsBatch(id,new CounterBatch(sides))
    if(!model?.indices.length)return
    if(model.indices.length<=budget)break
  }
  const {data,indices}=model
  if(indices.length>budget)return
  const flat=faceUp(id)
  let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity,low=Infinity,high=-Infinity
  for(let i=0;i<data.length;i+=STRIDE){
    if(flat){
      for(const j of [i+1,i+4]){
        const y=data[j]
        data[j]=data[j+1];data[j+1]=-y
      }
    }
    const x=data[i],y=data[i+1],z=data[i+2]
    left=Math.min(left,x);right=Math.max(right,x)
    low=Math.min(low,y);high=Math.max(high,y)
    front=Math.min(front,z);back=Math.max(back,z)
  }
  // No shrinking a large crate to fit a small table. Outer bounds
  // leave room for the matching paperwork or equipment on the right.
  if(!(right-left<.36&&high-low<.38&&back-front<.38))return
  for(let i=0;i<data.length;i+=STRIDE){
    data[i]-=(left+right)/2;data[i+1]-=low;data[i+2]-=(front+back)/2
  }
  return model
}

export function counterModel(id,compact=false){
  if(!Object.hasOwn(items,id))return
  if(!cache.has(id))cache.set(id,prepare(id,false))
  const full=cache.get(id)
  if(!full||!compact||full.indices.length<=392*3)return full
  // The occupied side of a home table can include a sewing machine,
  // a clock or a seed tray. Leave space in its budget for those too.
  if(!small.has(id))small.set(id,prepare(id,true))
  return small.get(id)
}

// Rotate the vertices and their normals together, including the small
// random turn of the setting. The same code handles layout and draw.
export function putOnCounter(m,p,u,y,id,compact=false){
  const {data,indices}=counterModel(id,compact)??counterModel(id),base=m.n
  const [a,b]=u
  for(let i=0;i<data.length;i+=STRIDE){
    const x=data[i],z=data[i+2],nx=data[i+3],nz=data[i+5]
    m.vertex([p[0]+a*x-b*z,y+data[i+1],p[1]+b*x+a*z],
      [a*nx-b*nz,data[i+4],b*nx+a*nz],data[i+6],data[i+7],data[i+8],data[i+9])
  }
  for(const index of indices)m.indices.push(base+index)
}
