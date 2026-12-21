// Bake orthographic views of small procedural trees into one material layer.
// Each texel stores light, leaf versus bark, and canopy height, plus coverage.
// The runtime supplies the palette, sun, snow, cloud shadow and fog.
import sharp from 'sharp'
import {pineCrown} from '../src/flora.js'
import {random,TAU,clamp} from '../src/geo.js'
const size=768,stride=size/4
const exotics=process.argv.includes('--exotics')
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
  if(exotics){
    // Two palm crowns, an umbrella and a cypress. Use the same unit heights
    // and proportions as the in-world branches in planting.js and flora.js.
    points.length=0
    const top=[.865,.811,.43,.985][id]
    const palm=id<2
    for(let i=0;i<14;i++)stem(axis(i*top/14),axis((i+1)*top/14),.023-i*.001,.022-i*.001)
    if(palm){
      const count=id?17:23
      for(let i=0;i<count;i++){
        const f=i/(count-1),a=i*2.399+r(-.17,.17),u=Math.cos(a),v=Math.sin(a)
        const crown=axis(top)
        const reach=.312*(.56+.44*Math.sin(.46+f*3.44))*r(.921,1.039)
        const lift=(.081+.403*f)*r(.81,1.08)
        const drop=(id?.281:.269)*r(.84,1.28)
        for(let j=0;j<=92;j++){
          const t=j/92,d=reach*t
          const width=(id?.047:.035)*Math.sin(t*Math.PI)**.65
          for(let k=-3;k<=3;k++){
            const side=k*width/3
            const y=top+(f-.55)*.069+lift*t-drop*t*t-Math.abs(side)*.685
            points.push([crown[0]+u*d+v*side,y,crown[2]+v*d-u*side,r(.0029,.0061),.273+.52*f+r(-.099,.115),1])
          }
        }
      }
    }else if(id===2){
      const fork=axis(top)
      for(let j=0;j<12;j++){
        const a=j*2.399,d=.344*(j+2)/13
        const x=d*Math.cos(a),z=d*Math.sin(a),y=.93-.32*d+r(-.045,.02)
        const mid=[x*.46,.64+r(-.05,.09),z*.46]
        stem(fork,mid,.013,.009)
        stem(mid,[x,y,z],.01,.004)
        for(let k=0;k<10;k++){
          const t=r(0,TAU)
          cluster(x+.079*Math.cos(t),y+r(-.025,.039),z+.079*Math.sin(t),.092,.054,r(-.13,.19),127)
        }
      }
    }else{
      for(let j=0;j<87;j++){
        const t=j/87,d=.086*(.42+.73*Math.sin(.81+2.32*t))
        const [x,y,z]=axis(.21+.73*t)
        cluster(x+.49*d*Math.cos(j*2.399),y,z+.49*d*Math.sin(j*2.399),d,.073,r(-.15,.12),165)
      }
    }
    return points
  }
  if(pine){
    // Sample the very same folded branch pairs used by the near forest.
    // Paint the sprays on an independent stream so adding a needle cannot
    // move the next bough. Heights and radii in the sheet are in tree units.
    const height=11,twig=random(1097+id),branches=random(id===2?405:426)
    const unit=p=>p.map(x=>x/height)
    const trunk=t=>axis(t).map(x=>x*height)
    const near={beam(a,b,d,c,mat,sides,e){
      stem(unit(a),unit(b),d/height,e/height)
    }}
    const base={quad(a,b,c,d,tint){
      const shade=(tint>>8&255)/120
      for(let j=0;j<19;j++){
        const t=(j+.42)/19
        const w=(1-t**1.42)*twig(.32,.49)+.044
        const reach=Math.min(1-t,twig(.13,.26))
        for(const side of [-1,1])for(let k=0;k<7;k++){
          const u=(k+twig(.05,.96))/7
          const along=t+reach*u,across=.5+w*side*u
          const p=a.map((v,i)=>((v+(b[i]-v)*across)*(1-along)+
            (d[i]+(c[i]-d[i])*across)*along)/height)
          const light=clamp(.4*shade+.24*p[1]+.12*u+twig(-.11,.12),.22,.94)
          points.push([...p,twig(.004,.012)*(1-.31*t),light,1])
        }
      }
    }}
    pineCrown({base,near},trunk,branches,height,.198,10,0)
    return points
  }
  const count=24,lo=[.18,.205][id]
  for(let j=0;j<count;j++){
    const phase=(j+.1)/count,y=lo+phase*(.945-lo)
    const origin=axis(y),a=j*2.4+r(-.37,.37)
    const radius=([.306,.216][id]*(1-phase**2.4)+.025)*r(.65,1.12)
    const lift=Math.min(r(.12,.29),1-y)
    const at=(t,w,h)=>[origin[0]+radius*Math.cos(a)*t-Math.sin(a)*w,y+lift*t+h,origin[2]+radius*Math.sin(a)*t+Math.cos(a)*w]
    const fork=at(.43,0,-.022)
    stem(origin,fork,.009*(1-phase)+.002,.0058)
    for(let i=-1;i<=1;i++){
      const reach=r(.76,1.05),spread=radius*i*r(.31,.59)
      const end=at(reach,spread,r(-.03,.058))
      stem(fork,end,.0045,.0017)
      const scale=r(.044,.088)*(1-phase*.44)
      for(let k=0;k<6;k++){
        const t=k/5
        const target=fork.map((v,i)=>v+(end[i]-v)*t+r(-.018,.018))
        const spread=scale*r(.66,1.2)
        cluster(...target,spread,spread*1.07,r(-.08,.13)+t*.084,90)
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
await sharp(pixels,{raw:{width:size,height:size,channels:4}}).webp({quality:90,alphaQuality:100}).toFile(exotics?'assets/coastal.webp':'assets/crowns.webp')
