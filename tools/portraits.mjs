// A single small texture in bind space lets an animated eyelid or lip
// cross the original model's UV seams without sampling unrelated clothing.
// Bake the frontmost triangle for each texel, interpolating UVs and depth.
import sharp from 'sharp'
import {NodeIO} from '@gltf-transform/core'
import {landmarks} from '../src/portraits.js'

const io=new NodeIO(),size=288,k=size/144
for(const [name,{lips}] of Object.entries(landmarks)){
  const doc=await io.read('assets/characters/'+name+'.glb')
  const mesh=doc.getRoot().listMeshes()[0].listPrimitives()[0]
  const p=mesh.getAttribute('POSITION').getArray(),uv=mesh.getAttribute('TEXCOORD_0').getArray()
  const idx=mesh.getIndices().getArray()
  const paint=mesh.getMaterial().getBaseColorTexture().getImage()
  const {info:{width,height},data}=await sharp(paint).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const color=Buffer.alloc(size*size*3),depth=new Float32Array(size*size).fill(-1e4)
  const point=i=>[k*(p[i*3]*1000-lips[0]+72)-.5,k*(112+lips[1]-p[i*3+1]*1000)-.5,p[i*3+2]*1000]
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    const [ax,ay,az]=point(a),[bx,by,bz]=point(b),[cx,cy,cz]=point(c)
    const det=(cx-ax)*(by-ay)-(bx-ax)*(cy-ay)
    if(!det)continue
    for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)));y<=Math.min(size-1,Math.max(ay,by,cy));y++){
      for(let x=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));x<=Math.min(size-1,Math.max(ax,bx,cx));x++){
        const v=((cx-ax)*(y-ay)-(x-ax)*(cy-ay))/det
        const w=((x-ax)*(by-ay)-(bx-ax)*(y-ay))/det,u=1-v-w
        if(Math.min(u,v,w)<-1e-7)continue
        const z=az*u+bz*v+cz*w,j=y*size+x
        if(z<=depth[j])continue
        depth[j]=z
        const tex=i=>uv[2*a+i]*u+uv[2*b+i]*v+uv[2*c+i]*w
        const s=tex(0)*width-.5,t=tex(1)*height-.5
        const x0=Math.floor(s),y0=Math.floor(t)
        for(let h=0;h<3;h++){
          const at=(x,y)=>data[3*((x0+x+width)%width+((y0+y+height)%height)*width)+h]
          const mix=(a,b,x)=>a+(b-a)*x
          color[j*3+h]=Math.round(mix(mix(at(0,0),at(1,0),s-x0),mix(at(0,1),at(1,1),s-x0),t-y0))
        }
      }
    }
  }
  await sharp(color,{raw:{width:size,height:size,channels:3}}).webp({lossless:true}).toFile('assets/face-'+name+'.webp')
}

