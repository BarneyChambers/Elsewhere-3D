import {BufferAttribute,DataTexture,FloatType,RGBAFormat} from 'three'
import {designs} from './infected-designs.js'
import {head,trunk} from './injury.js'

// The only changing per-instance datum is the row number in crossPose.w.
// A blank row keeps actors from older saves in their original clothes.
const firstRow=Object.fromEntries(designs.map(({id},i)=>[id,i*4+1]))
export const costumeRow=(id,model)=>Object.hasOwn(firstRow,id)?firstRow[id]+model:0

// Four fittings in crowd.library order. Eye height and depth, then torso
// width, shoulder height, depth and forward offset, all in millimetres.
const fits=[
  [1640,-12,1,1,1,0],[1443,-45,.91,.89,1.08,4],
  [1643,1,1.07,1,1.21,-4],[1680,4,1.04,1.02,1.14,11]
]
// Head, upper spine and pelvis have independent pivots. A tall back case
// follows the spine instead of tipping forward with the pelvis on a crawl.
const pieces=[
  ['Head',8,1,1,1],['Head',8,1,1,1],['Head',4,4,2,1],
  ['Spine',4,6,3,1],['Hips',4,5,2,1]
]
let width=1
const starts=pieces.map(([,n,count])=>{
  const offset=width
  width+=2*n*count
  return offset
})
const corners=n=>Array.from({length:n},(_,i)=>{
  const angle=(i+.5)*2*Math.PI/n,d=1/Math.cos(Math.PI/n)
  return [Math.cos(angle)*d,Math.sin(angle)*d]
})
const rings={4:corners(4),8:corners(8)}

// RGB24 fits exactly in a float. One vertex fetch per accessory vertex
// supplies its complete bind position, pigment and optional spine override.
export function costumeTexture(){
  const data=new Float32Array(width*4*(1+designs.length*4))
  for(const design of designs){
    for(let model=0;model<fits.length;model++){
      const [eye,z0,sx,sy,sz,dz]=fits[model]
      const base=costumeRow(design.id,model)*width
      data.set(design.palette,base*4)
      design.draw(...pieces.map(([joint,n,limit],part)=>{
        let count=0
        return (x,y,z,w,h,d,color,shape=0)=>{
          if(count>=limit)throw Error('Costume exceeds mesh budget '+design.id)
          let index=(base+starts[part]+2*n*count++)*4
          const round=n===8,angle=round?0:shape,c=Math.cos(angle),s=Math.sin(angle)
          const pivot=joint==='Head'
          if(joint==='Hips'&&design.onBack)color=-color
          for(let end=0;end<2;end++){
            const r=round&&end?shape||1:1
            for(const [a,b] of rings[n]){
              const u=a*w*r*.5,v=h*(end-.5)
              const px=x+u*c-v*s,py=y+u*s+v*c,pz=z+b*d*r*.5
              data[index++]=px*(pivot?1:sx)*.001
              data[index++]=(pivot?eye+py:py*sy)*.001
              data[index++]=(pivot?z0+pz:pz*sz+dz)*.001
              data[index++]=color
            }
          }
        }
      }))
    }
  }
  const texture=new DataTexture(data,width,1+designs.length*4,RGBAFormat,FloatType)
  texture.needsUpdate=true
  return texture
}

// Reserve indexed prism vertices inside each existing body mesh. Negative
// weights mark the shared costume columns. Never join two injury regions.
export function fitCostumes(geo,bones,lod){
  const before=geo.attributes.position.count
  let count=before
  const indices=Array.from(geo.index.array)
  const normals=[],weights=[]
  const spine=bones.findIndex(b=>b.name==='Spine01')
  for(let part=0;part<pieces.length;part++){
    const [joint,n,...budget]=pieces[part]
    const bone=bones.findIndex(b=>b.name===joint)
    const step=lod===2&&n===8?2:1,sides=n/step
    for(let item=0;item<budget[lod];item++){
      for(let j=0;j<sides;j++){
        const a=count+j,b=count+(j+1)%sides
        indices.push(a,a+sides,b,b,a+sides,b+sides)
        if(j>0&&j<sides-1)indices.push(count,a,b,count+sides,b+sides,a+sides)
      }
      for(let k=0;k<2;k++)for(let j=0;j<n;j+=step){
        const [x,z]=rings[n][j],y=k?.73:-.73,r=1/Math.hypot(x,y,z)
        normals.push(x*r,y*r,z*r)
        weights.push(bone,spine,-(starts[part]+n*(2*item+k)+j),joint==='Head'?head:trunk)
      }
      count+=sides*2
    }
  }
  for(const name of ['position','normal','rigJoints','uv','dyed']){
    const attr=geo.attributes[name]
    if(!attr)continue
    const next=new Float32Array(count*attr.itemSize)
    if(attr.isInterleavedBufferAttribute){
      const {array,stride}=attr.data
      for(let i=0,a=attr.offset,b=0;i<before;i++,a+=stride){
        for(let j=0;j<attr.itemSize;j++)next[b++]=array[a+j]
      }
    }else next.set(attr.array)
    if(name==='normal')next.set(normals,before*3)
    if(name==='rigJoints')next.set(weights,before*4)
    geo.setAttribute(name,new BufferAttribute(next,attr.itemSize))
  }
  geo.setIndex(indices)
}
