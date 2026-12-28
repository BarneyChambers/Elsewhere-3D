import {BufferAttribute,DynamicDrawUsage} from 'three'

// Fitted batches always have local contiguous XYZ floats and an index.
// Accumulate in the same triangle order and precision as BufferGeometry.
export function garmentNormals(index,p,out=new Float32Array(p.length)){
  out.fill(0)
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
    const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2]
    const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    out[a]+=nx;out[a+1]+=ny;out[a+2]+=nz
    out[b]+=nx;out[b+1]+=ny;out[b+2]+=nz
    out[c]+=nx;out[c+1]+=ny;out[c+2]+=nz
  }
  for(let i=0;i<out.length;i+=3){
    const x=out[i],y=out[i+1],z=out[i+2]
    const inv=1/(Math.sqrt(x*x+y*y+z*z)||1)
    out[i]=x*inv;out[i+1]=y*inv;out[i+2]=z*inv
  }
  return out
}

export function updateNormals(geometry){
  const {position,normal}=geometry.attributes
  const values=garmentNormals(geometry.index.array,position.array,normal?.array)
  if(!normal)geometry.setAttribute('normal',new BufferAttribute(values,3).setUsage(DynamicDrawUsage))
  // Discard a pending narrow blink or breathing upload. The new cut can
  // touch every vertex and bind pose normals must reach the next draw.
  const attribute=geometry.attributes.normal
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,values.length)
  attribute.needsUpdate=true
}
