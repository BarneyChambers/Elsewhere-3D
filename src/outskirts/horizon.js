import {basis,dist2,hash,rect,roll,scale} from '../geo.js'
import {quarryColour,quarryPlan} from './quarry.js'
import {skylineShapes} from '../skyline-shapes.js'

// Append only the characteristic silhouettes. The regular building pass
// already includes the houses, pump rooms, offices and shops.
export function fringeSkyline(fs,origin,elevation,vertex,indices,res,seed){
  const {put,block,quad}=skylineShapes(origin,vertex,indices)
  for(const f of fs){
    if(!f.fringe)continue
    const {part,kind,u,centre}=f.fringe
    if(part==='tower'){
      const p=f.p[0],y=elevation(p),top=y+Number(f.tags.height)
      if(kind==='relay'){
        // Combine each two bays of installations.mast. The same inner
        // and outer corners carry both the legs and diagonal braces.
        // Leave the sky open between them, even in the farthest survey.
        let last
        for(let j=0;j<=4;j++){
          const span=3.24-.666*j,h=j?y+.85+(top-y-4.85)*j/4:y-.3
          const c=j%2?0xa34b38:0xb5ad9c
          const ring=[span,span-.31].flatMap(w=>rect(p,u,w,w).map(q=>put(q,h,c)))
          if(last)for(let i=0;i<4;i++){
            const k=(i+1)%4
            quad(last[i],last[i+4],ring[i+4],ring[i])
            quad(last[i],last[i+4],ring[k+4],ring[k])
          }
          last=ring
        }
        const antenna=rect(p,u,.29,.29).slice(0,3)
        const foot=antenna.map(q=>put(q,top-4.32,0x634135))
        const tip=antenna.map(q=>put(q,top,0xc95231))
        for(let i=0;i<3;i++)quad(foot[i],foot[(i+1)%3],tip[(i+1)%3],tip[i])
      }else{
        block(rect(p,u,2.5,2.5),y-1,top-4.5,0x59605b)
        block(rect(p,u,6.38,6.38),top-4.5,top,0x9fafaa,0x854837)
      }
    }else if(part==='forecourt'){
      const p=basis(centre,u)(0,-7),y=elevation(p)
      block(rect(p,u,7,.7),y-1,y+3.8,0xc7b398)
      block(rect(p,u,11.81,7.64),y+3.8,y+4.64,0xad653b)
    }else if(part==='yard'){
      const q=basis(centre,u)
      const s=hash(f.id,seed),side=roll(s,3)<.5?-1:1
      function shape(x,z,w,d,h,c,t=c,base=-1.18){
        const p=q(x,z),y=elevation(p)
        block(rect(p,u,w,d),y+base,y+h,c,t)
      }
      if(kind==='works'){
        shape(7.15,-4,1.63,1.63,17.43,0xc38133)
        shape(1.15,-4,25.24,1.38,18.8,0xce8834,0xd0984b,17.36)
        shape(12.81,-4,2.19,2.35,18,0x908778,0x918f7e,15.71)
        shape(8.3,5.68,11.84,10.35,4.29,0x988e75,0xaca595,3.53)
      }else if(kind==='farm'){
        shape(19.87,-3.85,4.39,4.39,8.17,0x82918b,0x6b614d)
      }else if(kind==='quarry'){
        const c=quarryColour(s)
        for(const {low,rim,lip,p,high} of quarryPlan(q,s,elevation)){
          const base=rim.map(a=>put(a,low-.98,scale(c,.68)))
          const top=lip.map(([x,h,z])=>put([x,z],h,c))
          const cap=put(p,high+.08,c)
          for(let i=0;i<rim.length;i++){
            const j=(i+1)%rim.length
            quad(base[i],top[i],top[j],base[j])
            indices.push(top[i],cap,top[j])
          }
        }
      }else if(kind==='salvage'||kind==='depot'){
        if(kind==='depot'){
          shape(-13,-13,6.06,2.44,side<0?5.18:2.59,0x516a6f)
          shape(14,-8,6.06,2.44,5.18,0x647979)
        }else{
          shape(13,-10,6.06,2.44,side<0?5.18:2.59,0x8a4531)
          shape(12,14,6.06,2.44,side>0?5.18:2.59,0x526c67)
          shape(19,6.65,5.3,6.37,2.35,0x855733)
        }
      }else if(!res&&dist2(centre,origin)>856**2)continue
      else if(kind==='substation'){
        for(const x of [3,10])for(const z of [-3,6])shape(x,z,3.8,3,2.93,0x54615b,0x7f856e)
      }else if(kind==='ruin'){
        shape(-4.69*side,1,.53,8.7,2.63,0x9d8269)
        shape(-2.2*side,5.1,4.5,.53,3.06,0x9d8269)
        shape(-3.74*side,2.36,1.45,1.63,4.96,0x724739)
      }else if(kind==='camp'){
        shape(-4*side,3,5.22,5.14,3.12,0x725642,roll(s,7)<.5?0x58715f:0xa66b34,2.12)
        if(roll(s,8)<.4)shape(5*side,4,5.22,5.14,3.12,0x636e7c,0x636e7c,2.12)
      }else if(kind==='checkpoint'){
        shape(-9,4,5.22,5.14,3.12,0x7b7b5a,0x7b7b5a,2.12)
      }else if(kind==='layby'){
        shape(-5.64*side,6.23,6.26,.22,2.54,0x6f7a79)
        shape(-5.64*side,4.89,6.67,3.46,2.8,0x6b4936,0x6b4936,2.54)
      }
    }
  }
}
