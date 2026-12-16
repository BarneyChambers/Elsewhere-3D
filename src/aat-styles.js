import {at,scale} from './geo.js'
import {T} from './mesh.js'

// Finishes and proportions borrowed from particular building traditions.
// Keep the simulation's real door and window openings clear on every floor.
export function districtFinish(d,style){
  switch(d.tradition){
    case 'mongol': style.trim=0x9c4328;break
    case 'japanese': style.trim=0x4c3425;break
    case 'chinese': style.trim=0x763627;break
    case 'indonesian': style.trim=0x693a23;break
    case 'international': style.trim=0xc3c6be;break
    case 'brutalist': style.c=scale(0x98968d,1.03-d.wear*.23);style.tex=T.precast;break
    case 'deco': style.trim=0xb9964e;break
    case 'southAsian': style.trim=0xce9d69;break
  }
}

export function districtBays(tile,d,s,w){
  const {q,len,u,y,top,cols,dy,levels,dock}=w
  if(dock||len<2.4)return
  const m=tile.base,n=tile.near
  const strip=(mesh,x,b,width,h,z,c,t)=>mesh.box(q(x,z*.5+.038),b,width,h,z,c,t,u,true)
  const eave=top-.18
  switch(d.tradition){
    case 'international':
      for(let i=1;i<levels;i++){
        strip(m,len/2,y+dy*i-.28,len,.39,.19,0x314952,T.curtain)
        strip(n,len/2,y+dy*i-.32,len,.055,.215,s.trim,T.metal)
      }
      for(let i=1;i<cols;i++)strip(m,len*i/cols,y+dy,.066,top-y-dy,.208,s.trim,T.metal)
      break
    case 'brutalist':
      for(let i=1;i<levels;i++)strip(m,len/2,y+dy*i-.211,len,.254,.411,s.c,T.slab)
      for(let i=0;i<=cols;i+=2){
        const x=.145+(len-.29)*i/cols
        strip(m,x,y+dy,.29,top-y-dy+.39,.412,scale(s.c,.89),T.precast)
      }
      break
    case 'deco':
      for(let i=0;i<3;i++){
        const width=len*(.76-i*.196)
        strip(m,len/2,top+.244*i,width,.271,.196,s.c,T.plaster)
        strip(n,len/2,top+.244*i+.197,width,.049,.235,s.trim,T.brass)
      }
      for(const dir of [-1,1])for(let j=0;j<3;j++){
        const x=len*.5+dir*(.124+.093*j)
        strip(n,x,eave,.066,.99-j*.046,.291,s.trim,T.brass)
      }
      break
    case 'japanese':
    case 'chinese': {
      const split=d.tradition==='chinese'
      strip(m,len/2,eave-.31,len,.163,.326,s.trim,T.wood)
      const count=Math.ceil(len/(split?1.45:.56))
      for(let i=0;i<count;i++){
        const x=len*(i+.5)/count
        strip(n,x,eave-.164,.101,.116,.367,s.trim,T.wood)
        if(split){
          strip(n,x,eave-.273,.282,.117,.411,0x334a43,T.wood)
          strip(n,x,eave-.157,.429,.094,.483,0xae6a33,T.wood)
        }
      }
      break
    }
    case 'indonesian':
      for(let i=0;i<cols;i++){
        const mid=(i+.5)*len/cols
        for(const side of [-1,1])n.beam(at(q(mid,.215),eave-.071),at(q(mid+side*.39,.206),eave-.406),.044,s.trim,T.wood,4)
      }
      break
    case 'southAsian':
      for(let i=0;i<=cols;i++){
        const x=.19+(len-.38)*i/cols
        for(let k=0;k<3;k++)strip(n,x,eave-.5+k*.106,.149+.087*k,.104,.218+.105*k,s.trim,T.ashlar)
      }
      strip(m,len/2,eave-.192,len,.089,.477,scale(s.trim,1.09),T.ashlar)
      break
  }
}
