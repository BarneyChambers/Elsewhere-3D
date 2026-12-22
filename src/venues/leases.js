import {mall,mallFront} from './mall.js'
import {sports,sportsSign} from './sport.js'
import {portico} from './porticos.js'
import {at,clamp,scale} from '../geo.js'
import {T} from '../mesh.js'
import {community} from './community.js'
import {ring} from './pavilions.js'

// The lease is a local use of an unoccupied street address. The source
// feature, its address, its entrance and neighbouring signs are unchanged.
export function leaseModel({w,d},code){
  const area=w*d
  if((code>>>20)%4===0)return
  if(area>=400&&w>=18&&d>=14&&(code>>>11)%5===1)return mall
  const uses=(code>>>7)%2?sports:community
  const choices=uses.filter(({lease:t})=>w>=t.w&&d>=t.d&&area>=t.area)
  if(choices.length)return choices[code%choices.length]
}

const chalk=0xf6efda,gilt=0xd6a556,iron=0x364248
const bulbs=0xffdda1
export function leaseWall(tile,site,wall,name,door){
  const {q,u,y,top,len,cols,mid,front,dw,flip,dy}=wall
  const m=tile.base,n=tile.near,{id,trim}=site.model
  if(id==='mall')return mallFront(tile,wall,door,name)
  const formal=id==='courthouse'||id==='reading'
  const marquee=id==='cinema'||id==='theatre'
  const water=id==='aquarium'||id==='bath'
  const modern=id==='studio'||id==='art-house'
  const bright=scale(trim,1.52)
  const beam=(x,z,h,X,Z,H,r,c)=>n.beam(at(q(x,z),y+h),at(q(X,Z),y+H),r,c,T.metal,5)
  const band=(x,z,h,w,height,depth,c,t=T.enamel)=>m.box(q(x,z),y+h,w,height,depth,c,t,u,true)
  const step=len/cols
  const cap=top-y
  band(len*.5,.112,cap-.317,len+.151,.347,.326,trim)
  if(formal||marquee)band(len*.5,.146,cap-.524,len+.079,.134,.384,formal?chalk:gilt)
  if(front||formal)for(let i=0;i<=cols;i++){
    const x=clamp(i*step,.19,len-.19)
    if(front&&Math.abs(x-mid)<dw*.5+.421)continue
    if(i>0&&i<cols&&(!formal||i%2)&&(!modern||i%3))continue
    if(formal){
      m.pole(q(x,.077),y+.16,cap-.576,.157,chalk,T.ashlar,8,.127)
      for(const h of [.017,cap-.77])band(x,.078,h,.401,.216,.461,chalk,T.ashlar)
    }else if(modern||marquee){
      const h=cap-.31
      band(x,.122,.03,.269,h,.31,trim)
      band(x,.256,dy*.63,.109,h-dy*.63,.079,marquee?gilt:bright)
    }
  }
  if(!front)return
  const width=clamp(Math.max(dw+2.836,name.length*.479+1.12),3.86,len-.53)
  const x=clamp(mid,width/2+.193,len-width/2-.193)
  const depth=marquee?1.97:formal?1.547:water?1.396:1.12
  const height=marquee?.913:.716
  band(x,depth/2,2.59,width,.12,depth,formal?chalk:trim,formal?T.ashlar:T.enamel)
  band(x,depth,2.427,width+.142,height,.223,trim)
  if(door){
    door.awning={p:q(x,depth),y:y+2.427,depth,span:width,left:tile.h(q(x-width/2,depth)),right:tile.h(q(x+width/2,depth))}
    door.shopLamp={kind:'fascia',p:q(x,depth-.21),y:y+2.533,out:door.out,gap:width*.276}
  }
  tile.label(q(x,depth+.118),u,y+2.531,width-.144,height-.203,name,trim,flip,{ink:chalk})
  for(const sign of [-1,1]){
    const a=x+sign*width*.407
    beam(a,depth-.061,2.67,a,.049,3.616,.045,iron)
    n.box(q(x+sign*width*.276,depth-.21),y+2.529,.835,.051,.161,bulbs,T.shopLamp,u)
    const j=mid+sign*(dw*.5+.156)
    band(j,.103,.012,.234,2.57,.293,formal?chalk:trim,formal?T.ashlar:T.enamel)
  }
  if(site.model.lease.sport){
    sportsSign(tile,id,trim,q,u,x,width,y,depth)
  }else if(id==='courthouse'||id==='planetarium'){
    portico(tile,wall,id,x,width,depth,2.427+height,trim)
  }else if(formal){
    for(const sign of [-1,1]){
      const p=at(q(x+sign*(width*.5+.106),depth),y+3.109)
      const a=at(q(x,depth),y+3.806)
      const b=at(q(x+sign*(width*.5+.106),.04),y+3.109)
      const c=at(q(x,.04),y+3.806)
      m.tri(p,a,at(q(x,depth),y+3.109),chalk,T.ashlar)
      m.quad(p,b,c,a,trim,T.seam)
      n.beam(p,a,.091,chalk,T.ashlar,4)
    }
  }else if(marquee){
    for(const h of [2.465,3.296])for(let i=0;i<=17;i++){
      n.pole(q(x+width*(i/17-.5),depth+.133),y+h,.071,.051,bulbs,T.light,6)
    }
    const s=x<len/2?1:-1,b=clamp(x+s*(width*.5-.372),.36,len-.36)
    const H=Math.min(cap+.96,7.17)
    if(H>3.85){
      band(b,.531,3.266,.601,H-3.266,.947,trim)
      for(const sign of [-1,1])band(b+sign*.198,.993,3.38,.059,H-3.411,.082,gilt)
      for(let h=3.65;h<H-.089;h+=.406)n.pole(q(b,1.014),y+h,.108,.077,bulbs,T.light,6)
    }
  }else if(water){
    for(let i=0;i<8;i++){
      const a=x+width*((i+.5)/8-.5)
      const h=.176+.141*Math.sin(i*1.419)
      band(a,depth*.5,3.106,width/8-.044,h,depth,i%2?bright:trim,T.azulejo)
    }
  }else if(id==='studio'){
    for(let j=1;j<=3;j++)ring(n,q,x,depth-.316,y+3.318,j*.171,j*.119,.025,gilt,T.brass)
    band(x,depth-.313,2.694,.07,.658,.073,gilt)
  }else{
    for(let j=0;j<11;j++)band(x+width*((j+.5)/11-.5),depth*.436,2.701,
      width/11-.096,id==='pottery'?.221:.136,depth*.931,j%2?bright:trim,T.siding)
  }
}
