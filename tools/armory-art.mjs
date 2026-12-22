// Rebuild with "node tools/armory-art.mjs" when the collection changes.
// The pack uses one offline sheet. No render context or shader compilation
// is needed to open inventory or to see a model on the action bar.
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {weapons} from '../src/field-kit.js'
import {propMesh} from '../src/field-props.js'
import {finish} from '../src/weapon-mesh.js'

const tile=144,side=14,pixels=tile*3
const sheet=Buffer.alloc(tile*tile*side*side*4)
const depth=new Float32Array(pixels*pixels)
const image=new Uint8ClampedArray(pixels*pixels*4)

// Orthographic three-quarter view. Tilt long pieces to use the diagonal
// of the square, and look down into the top face of ground equipment.
function project(mesh,number){
  const upright=number>=151&&number<=171,mine=number>=161&&number<=164
  const yaw=mine?.4:upright?.52:.27,pitch=mine?.57:upright?.32:.21
  const angle=mine?.12:upright?-.28:.62
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch)
  const e=Math.cos(angle),f=Math.sin(angle)
  function rotate(src,scale){
    const out=new Float32Array(src.length)
    for(let i=0;i<src.length;i+=3){
      const x=src[i]*scale,y=src[i+1]*scale,z=src[i+2]*scale
      const h=x*b+z*a,v=(x*a-z*b)*d+y*c
      out[i]=h*e-v*f
      out[i+1]=-h*f-v*e
      out[i+2]=(z*b-x*a)*c+y*d
    }
    return out
  }
  const p=rotate(mesh.attributes.position.array,1),n=rotate(mesh.attributes.normal.array,1/127)
  let l=Infinity,r=-Infinity,t=Infinity,bottom=-Infinity
  for(let i=0;i<p.length;i+=3){
    l=Math.min(l,p[i]);r=Math.max(r,p[i]);t=Math.min(t,p[i+1]);bottom=Math.max(bottom,p[i+1])
  }
  const zoom=.86*pixels/Math.max(r-l,bottom-t)
  if(!Number.isFinite(zoom)||zoom<=0)throw Error('Empty model '+number)
  for(let i=0;i<p.length;i+=3){
    p[i]=(p[i]-(l+r)*.5)*zoom+pixels*.5
    p[i+1]=(p[i+1]-(t+bottom)*.5)*zoom+pixels*.5
    p[i+2]*=zoom
  }
  return {p,n}
}

function rasterize(mesh,number){
  depth.fill(-Infinity)
  image.fill(0)
  const {p,n}=project(mesh,number),faces=mesh.index.array
  const colors=mesh.attributes.alloy.array,paint=mesh.attributes.partData.array
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3
    const x0=p[a],y0=p[a+1],x1=p[b],y1=p[b+1],x2=p[c],y2=p[c+1]
    const dx1=x1-x0,dy1=y1-y0,dx2=x2-x0,dy2=y2-y0
    const det=dx1*dy2-dx2*dy1
    if(Math.abs(det)<1e-6)continue
    const xMin=Math.ceil(Math.min(x0,x1,x2)),xMax=Math.max(x0,x1,x2)
    const yMin=Math.ceil(Math.min(y0,y1,y2)),yMax=Math.max(y0,y1,y2)
    const type=paint[4*faces[i]],rim=paint[4*faces[i]+2]/255
    const gloss=type===finish.steel||type===finish.brass?1:type===finish.paint?.56:.26
    for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++){
      const u=((x-x0)*dy2-(y-y0)*dx2)/det,v=((y-y0)*dx1-(x-x0)*dy1)/det,w=1-u-v
      if(u<0||v<0||w<0)continue
      const at=y*pixels+x,z=w*p[a+2]+u*p[b+2]+v*p[c+2]
      if(z<depth[at])continue
      depth[at]=z
      const nx=w*n[a]+u*n[b]+v*n[c],ny=w*n[a+1]+u*n[b+1]+v*n[c+1]
      const nz=w*n[a+2]+u*n[b+2]+v*n[c+2],flip=nz<0?-1:1
      const key=Math.max(0,flip*(.52*nz-.76*ny-.39*nx))
      const spec=Math.max(0,flip*(.866*nz-.439*ny-.24*nx))**28
      const bounce=Math.max(0,flip*(.83*ny+.48*nx+.25*nz))
      const grain=type===finish.wood?.08*Math.sin((y+.71*x)*.37+Math.sin(x*.04)):0
      const diffuse=.69+.94*key+.18*bounce+grain
      const light=8+gloss*(102*spec+22*bounce+38*rim+30*(1-Math.abs(nz))**2+21*key)
      image[at*4]=colors[a]*diffuse*1.04+light
      image[at*4+1]=colors[a+1]*diffuse+light
      image[at*4+2]=colors[a+2]*diffuse*.96+light*(1+.4*bounce)
      image[at*4+3]=255
    }
  }
  // Local contact shadow and a narrow warm rim keep dark grips and thin
  // edges readable on the blue inventory cells at 32 CSS pixels.
  for(let i=3*pixels;i<depth.length-3*pixels;i++){
    const z=depth[i]
    if(z===-Infinity)continue
    const high=depth[i-2*pixels],low=depth[i+2*pixels],left=depth[i-2],right=depth[i+2]
    const shadow=high>z+3||left>z+3?.64:1
    const rim=high===-Infinity||left===-Infinity?113:low===-Infinity||right===-Infinity?58:0
    image[4*i]=image[4*i]*shadow+rim
    image[4*i+1]=image[4*i+1]*shadow+rim*.93
    image[4*i+2]=image[4*i+2]*shadow+rim*.78
  }
}

// Paint the same dark ink and warm paper edge as the inventory drawings.
// Trace only silhouette pixels. Working at 3× keeps the edge round around
// curved grips, muzzles and narrow tools without growing the whole model.
const reach=17
const distances=new Uint16Array(depth.length)
const offsets=[]
for(let v=-reach;v<=reach;v++)for(let u=-reach;u<=reach;u++){
  const square=u*u+v*v
  if(square<=reach*reach)offsets.push([u+pixels*v,square])
}
function outline(){
  distances.fill(65535)
  for(let i=pixels*reach;i<depth.length-pixels*reach;i++){
    if(depth[i]===-Infinity)continue
    if(depth[i+1]!==-Infinity&&depth[i-1]!==-Infinity&&depth[i+pixels]!==-Infinity&&depth[i-pixels]!==-Infinity)continue
    for(const [offset,square] of offsets){
      if(square<distances[i+offset])distances[i+offset]=square
    }
  }
  for(let i=0;i<depth.length;i++){
    if(depth[i]!==-Infinity)continue
    const d=distances[i],at=4*i
    if(d<=49){
      image[at]=44;image[at+1]=36;image[at+2]=31;image[at+3]=255
    }else if(d<=225){
      image[at]=255;image[at+1]=234;image[at+2]=193;image[at+3]=187
    }else if(distances[i-4-7*pixels]<=256){
      image[at]=16;image[at+1]=19;image[at+2]=25;image[at+3]=127
    }
  }
}

for(const id of Object.keys(weapons)){
  const number=Number(id.slice(2)),slot=number-1
  if(!Number.isInteger(slot)||slot<0||slot>=side*side)throw Error('Missing tile '+id)
  const geometry=propMesh(id)
  if(!geometry.attributes.alloy)throw Error('Missing finish '+id)
  rasterize(geometry,number)
  outline()
  geometry.dispose()
  const buffer=await sharp(image,{raw:{width:pixels,height:pixels,channels:4}}).resize(tile,tile).raw().toBuffer()
  const offset=(Math.floor(slot/side)*side*tile+slot%side)*tile*4
  for(let y=0;y<tile;y++)buffer.copy(sheet,offset+side*tile*y*4,y*tile*4,(y+1)*tile*4)
}
const file=fileURLToPath(new URL('../assets/armory.webp',import.meta.url))
const {size}=await sharp(sheet,{raw:{width:side*tile,height:side*tile,channels:4}})
  .webp({quality:82,alphaQuality:88,effort:6,smartSubsample:true}).toFile(file)
console.log('Painted '+Object.keys(weapons).length+' inventory icons · '+Math.round(size/1024)+' KiB')
