// Bake orthographic views of small procedural trees into one material layer.
// Each texel stores light, leaf versus bark, and canopy height, plus coverage.
// The runtime supplies the palette, sun, snow, cloud shadow and fog.
import sharp from 'sharp'
import {random,TAU,clamp} from '../src/geo.js'
const size=768,stride=size/4
const pixels=Buffer.alloc(size*size*4)
function grow(id){
  const r=random(17773+98371*id),pine=id>=2,points=[]
  const stem=(a,b,d,e)=>{
    const m=Math.ceil(Math.hypot(...a.map((x,i)=>b[i]-x))*412)+1
    for(let j=0;j<=m;j++){
      const t=j/m
      points.push([...a.map((v,i)=>v*(1-t)+b[i]*t),d*(1-t)+e*t,.33+r()*.24,0])
    }
  }
  const lean=[r(-.082,.068),r(-.068,.068)]
  const axis=y=>[lean[0]*y*y+.009*Math.sin(y*9),y,lean[1]*y]
  for(let i=0;i<14;i++)stem(axis(i/14),axis((i+1)/14),.018-i*.001,.017-i*.001)
  function cluster(x,y,z,width,thick,light,n){
    const a=r(0,TAU)
    for(let k=0;k<n;k++){
      const t=r(0,TAU),s=r(-1,1),f=Math.cbrt(r()),w=width*f*Math.sqrt(1-s*s)
      const dx=w*Math.cos(t),dz=w*Math.sin(t),dy=thick*s*f
      const rot=dx*Math.cos(a)-dz*Math.sin(a)
      const h=y+dy+rot*.27
      points.push([x+dx,h,z+dz,r(.0031,.0104),clamp(.18+light+.38*h+.069*s+r(-.14,.16),.16,.95),1])
    }
  }
  const count=pine?55:24,lo=[.18,.205,.13,.224][id]
  for(let j=0;j<count;j++){
    const phase=(j+.1)/count,y=lo+phase*(.945-lo)
    const origin=axis(y),a=j*2.4+r(-.37,.37)
    const radius=(pine?[.29,.185][id-2]*(1-phase**.91)+.018:[.306,.216][id]*(1-phase**2.4)+.025)*r(.65,1.12)
    const lift=pine?-.019-.16*radius:Math.min(r(.12,.29),1-y)
    const at=(t,w,h)=>[origin[0]+radius*Math.cos(a)*t-Math.sin(a)*w,y+lift*t+h,origin[2]+radius*Math.sin(a)*t+Math.cos(a)*w]
    const fork=at(.43,0,pine?.018:-.022)
    stem(origin,fork,.009*(1-phase)+.002,.0058)
    for(let i=-1;i<=1;i++){
      const reach=r(.76,1.05),spread=radius*i*r(.31,.59)
      const end=at(reach,spread,pine?r(-.015,.024):r(-.03,.058))
      stem(fork,end,.0045,.0017)
      const scale=pine?.032+.029*(1-phase):r(.044,.088)*(1-phase*.44)
      for(let k=0;k<(pine?4:6);k++){
        const t=k/(pine?3:5)
        const target=fork.map((v,i)=>v+(end[i]-v)*t+r(-.018,.018))
        const spread=scale*r(.66,1.2)
        cluster(...target,spread,spread*(pine?.52:1.07),r(-.08,.13)+t*.084,pine?77:90)
      }
    }
  }
  return points
}
function project(points,id,angle){
  const k=Math.PI*angle/6,cs=Math.cos(k),sn=Math.sin(k)
  const ox=id*stride,oy=(3-angle)*stride
  const zbuf=new Float32Array(stride*stride).fill(-10)
  for(const [x,y,z,w,light,leaf] of points){
    const u=stride*(.5+x/1.25),v=stride*(.5-((y-.5)*cs-z*sn)/1.25)
    const d=(y-.5)*sn+z*cs
    const r=Math.max(.48,stride*w/1.25)
    for(let j=Math.max(3,Math.floor(v-r));j<=Math.min(stride-4,v+r);j++){
      for(let i=Math.max(3,Math.floor(u-r));i<=Math.min(stride-4,u+r);i++){
        const radius=((u-i-.5)**2+(v-j-.5)**2)/(r*r)
        if(radius>1||zbuf[j*stride+i]>d)continue
        zbuf[j*stride+i]=d
        const p=((j+oy)*size+i+ox)*4
        pixels[p]=clamp(light+.066-radius*.12)*255
        pixels[p+1]=leaf*255;pixels[p+2]=clamp(y)*255;pixels[p+3]=255
      }
    }
  }
}
for(let id=0;id<4;id++){
  const tree=grow(id)
  for(let angle=0;angle<4;angle++)project(tree,id,angle)
}
await sharp(pixels,{raw:{width:size,height:size,channels:4}}).webp({quality:90,alphaQuality:100}).toFile('assets/crowns.webp')
