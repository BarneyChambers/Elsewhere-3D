import {BufferAttribute,DataTexture,FloatType,RGBAFormat} from 'three'
import {designs} from './infected-designs.js'
import {head,trunk} from './injury.js'
import {scale} from './geo.js'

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

// Four lower corners, an octagonal shoulder and a folded four-point
// top. The same sixteen indexed vertices as the old straight cylinder.
// The lower pigment also shades the seam where cloth meets the brim.
const crown=[
  ...rings[4].map(([x,z])=>[x*.78,z*.78,0]),
  ...rings[8].map(([x,z])=>[x,z,.485]),
  ...rings[4].map(([x,z])=>[x*.698,z*.698,1])
]
function shapeCrown(data,index,design,eye,z0,x,y,z,w,h,d,color,shape){
  const soft=['knit','scrub','beret','wrap','net','puff','hood','lamp','hoodmask','flat'].includes(design.head)
  const peaked=['police','peaked','master','captain','cap'].includes(design.head)
  const side=design.id.charCodeAt(design.id.length-1)%2?1:-1
  const dark=scale(color,soft?.62:.74),rim=scale(color,1.045)
  for(const [u,v,t] of crown){
    const r=t===1?shape||1:t===0?1:peaked?1.079:.994
    const press=soft?(side*u*17+v*9-11)*t:peaked?v*11*t:0
    data[index++]=(x+u*w*r*.5+(soft?side*18*t:0))*.001
    data[index++]=(eye+y+(t-.5)*h+press)*.001
    data[index++]=(z0+z+v*d*r*.5+t*(peaked?18:-9))*.001
    data[index++]=t===0?dark:t===1?rim:color
  }
}

function joinCrown(indices,base,normals,weights,bone,spine,column,lod){
  if(lod===2){
    for(let j=0;j<4;j++){
      const a=base+j,b=base+(j+1)%4
      indices.push(a,a+4,b,b,a+4,b+4)
    }
  }else{
    for(let i=0;i<4;i++){
      const j=(i+1)%4,a=base+i,b=base+j,u=base+4+2*i,v=base+4+2*j
      indices.push(a,u,u+1, a,u+1,b, b,u+1,v)
      indices.push(a+12,u+1,u, a+12,b+12,u+1, b+12,v,u+1)
    }
  }
  const top=base+(lod===2?4:12)
  indices.push(base,base+1,base+2,base,base+2,base+3,top,top+2,top+1,top,top+3,top+2)
  for(let j=0;j<crown.length;j++){
    const [x,z,t]=crown[j]
    if(lod===2&&t>0&&t<1)continue
    const y=t===0?-.38:t===1?1.53:.24,r=1/Math.hypot(x,y,z)
    normals.push(x*r,y*r,z*r)
    weights.push(bone,spine,-(column+j),head)
  }
  return lod===2?8:16
}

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
          if(part===0){shapeCrown(data,index,design,eye,z0,x,y,z,w,h,d,color,shape);return}
          const round=n===8,angle=round?0:shape,c=Math.cos(angle),s=Math.sin(angle)
          const pivot=joint==='Head'
          if(joint==='Hips'&&design.onBack)color=-color
          for(let end=0;end<2;end++){
            const r=round&&end?shape||1:1
            for(const [a,b] of rings[n]){
              const u=a*w*r*.5,v=h*(end-.5)
              const px=x+u*c-v*s,py=y+u*s+v*c,pz=z+b*d*r*.5
              data[index++]=px*(pivot?1:sx)*.001
              const sag=round?Math.min(14,w*.049)*(-.61*b+.37*a*a)-3*a:0
              data[index++]=(pivot?eye+py+sag:py*sy)*.001
              data[index++]=(pivot?z0+pz:pz*sz+dz)*.001
              data[index++]=round&&!end?scale(color,.69):color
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
    if(part===0){count+=joinCrown(indices,count,normals,weights,bone,spine,starts[0],lod);continue}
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
