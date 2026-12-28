import sharp from 'sharp'

const clamp=x=>Math.min(255,Math.max(0,Math.round(x)))
const webp=(data,width,height,quality=84)=>sharp(data,{raw:{width,height,channels:4}}).
  webp({quality,effort:5,alphaQuality:90,smartSubsample:true}).toBuffer()
const noise=(x,y)=>{
  let n=Math.imul(x,73856093)^Math.imul(y,19349663)
  n=Math.imul(n^n>>>16,0x45d9f3b)
  return ((n^n>>>16)>>>0)/4294967296
}

// Preserve authored weave and strand detail with a neutral value range, so
// each wearer can tint one shared atlas. Leave mouths and eye whites in sRGB.
async function tile(source,w,h,kind){
  const data=source?await sharp(source).resize(w,h,{fit:'fill'}).ensureAlpha().raw().toBuffer():
    Buffer.alloc(w*h*4,255)
  const hist=new Uint32Array(256)
  let count=0
  for(let i=0;i<data.length;i+=4)if(data[i+3]>40){
    const l=Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2])
    if(l>4){hist[l]++;count++}
  }
  let p=0,total=0
  while(p<255&&total<count*.63)total+=hist[p++]
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
    const r=data[i],g=data[i+1],b=data[i+2],l=.299*r+.587*g+.114*b
    const t=l/Math.max(p,25)
    if(kind==='skin'){
      const v=236+(l-p)*.92
      data[i]=clamp(v+(r-l-23)*.38)
      data[i+1]=clamp(v+(g-l+8)*.38)
      data[i+2]=clamp(v+(b-l+19)*.38)
      data[i+3]=255
    }else if(kind==='cloth'||kind==='hair'||kind==='brows'){
      const v=kind==='cloth'?224*Math.pow(t,.63):kind==='brows'?222:217*Math.pow(t,.36)
      data[i]=data[i+1]=data[i+2]=clamp(v)
      if(kind==='cloth')data[i+3]=255
    }else if(kind==='jersey'){
      // The game has no manufacturer logo. This neutral knit also covers
      // pieces which use different authored patterns on one source sheet.
      const grain=noise(x,y)*14+4*Math.cos(.31*x+3*y)
      data[i]=data[i+1]=data[i+2]=clamp(225+grain+6*Math.cos(33*x/w+.7*Math.sin(42*y/h)))
    }else if(kind==='wisps'){
      const u=x/w,t=y/h
      const c=(u-.5)/(1-t*.46)+.064*Math.sin(3.9*t+u*.9)
      const bundle=(c+.5)*26+.23*Math.sin(5*t+8*c)
      const strand=Math.floor(bundle),length=.56+.44*noise(strand,7)
      const spread=.39+.054*noise(strand,5)-.17*t
      const density=Math.max(.04,Math.min(1,(spread-Math.abs(bundle-strand-.5))*5))
      const fade=Math.max(0,Math.min(1,t*9,(length-t)*9,(.5-Math.abs(c))*12))
      data[i]=data[i+1]=data[i+2]=clamp(154+105*noise(strand,9))
      data[i+3]=clamp(242*density*fade)
    }else if(kind==='whiskers'){
      const f=x/w,t=y/h,c=f-.5-.086*Math.sin(2.4*t)
      const strand=Math.floor((c+.5)*18),length=.64+.36*noise(strand,12)
      const shape=(1-t*.94)**.55,root=noise(strand,24)*.15
      const fade=Math.max(0,Math.min(1,(t-root)*6,(length-t)*12,(shape*.47-Math.abs(c))*11))
      data[i]=data[i+1]=data[i+2]=clamp(146+noise(strand,47)*86)
      data[i+3]=clamp(fade*205*(.38+.62*noise(strand,2)))
    }
  }
  return data
}

// Four-pixel gutters protect neighboring cards during mip filtering. At the
// highest zoom each garment is still filtered from the same UV island layout.
export function atlas(size){
  const data=Buffer.alloc(size*size*4)
  const reserved=[]
  return {
    async add(image,rect,kind){
      const [x,y,w,h]=rect
      if(x<0||y<0||x+w>size||y+h>size||reserved.some(([a,b,c,d])=>a<x+w&&a+c>x&&b<y+h&&b+d>y))
        throw Error('Texture slot overlap at '+rect)
      reserved.push(rect)
      const pad=4,inner=w-2*pad,rows=h-2*pad
      const pixels=await tile(image,inner,rows,kind)
      for(let j=0;j<h;j++){
        const a=4*Math.min(rows-1,Math.max(0,j-pad))*inner,b=a+4*inner
        const dest=4*((j+y)*size+x)
        data.fill(pixels.subarray(a,a+4),dest,dest+4*pad)
        pixels.copy(data,dest+4*pad,a,b)
        data.fill(pixels.subarray(b-4,b),dest+4*(w-pad),dest+4*w)
      }
      // Sampling in the center of edge texels avoids bleeding on the edges.
      return [(x+pad+.5)/size,(y+pad+.5)/size,(inner-1)/size,(rows-1)/size]
    },
    encode(){return webp(data,size,size)}
  }
}
export async function portrait(image){
  return webp(await tile(image,1024,1024,'skin'),1024,1024,86)
}
export async function iris(image){
  return webp(await tile(image,512,512,'eye'),512,512,90)
}
