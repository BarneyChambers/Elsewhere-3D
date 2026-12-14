import {DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter} from 'three'
import {roll} from './geo.js'

// Reusable periodic *density*, with no projected view, baked lighting or
// colour. Four independent bands are advected and lit in the shaders. This
// avoids evaluating a long chain of noise octaves per pixel and per pass.
export function densityField(n=512){
  const sum=new Float32Array(n*n*4)
  const lattice=new Float32Array(256*256)
  for(let i=0;i<lattice.length;i++)lattice[i]=roll(31241,i)-.5
  const basis=new Float32Array(n),left=new Int32Array(n),right=new Int32Array(n)
  function octave(k,w,h,amount,key){
    const a=(key*131)&255,b=(key*67)&255
    for(let x=0;x<n;x++){
      const u=(x+.5)*w/n,i=Math.floor(u),s=u-i
      left[x]=(i+a)&255
      right[x]=((i+1)%w+a)&255
      basis[x]=s*s*(3-2*s)
    }
    for(let y=0;y<n;y++){
      const v=(y+.5)*h/n,j=Math.floor(v),s=v-j,blend=s*s*(3-2*s)
      const row=((j+b)&255)*256,next=(((j+1)%h+b)&255)*256
      for(let x=0,i=y*n*4+k;x<n;x++,i+=4){
        const l=left[x],r=right[x]
        const bottom=lattice[row+l]*(1-basis[x])+lattice[row+r]*basis[x]
        const top=lattice[next+l]*(1-basis[x])+lattice[next+r]*basis[x]
        sum[i]+=(bottom+(top-bottom)*blend)*amount
      }
    }
  }
  // Cumulus masses, billow erosion, high cirrus and fine painterly detail.
  const bands=[[7,7],[13,11],[6,43],[31,41]]
  for(let i=0;i<4;i++){
    const [w,h]=bands[i]
    let a=.654
    for(let j=1;Math.max(w,h)*j<=256;j*=2){
      octave(i,w*j,h*j,a,i*7+j)
      a*=.592
    }
  }
  const pixels=new Uint8ClampedArray(sum.length)
  for(let i=0;i<sum.length;i++)pixels[i]=(sum[i]+.5)*255
  return new Uint8Array(pixels.buffer)
}
export function weatherTexture(){
  const map=new DataTexture(densityField(),512,512)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
