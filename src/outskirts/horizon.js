import {basis,rect} from '../geo.js'
import {skylineShapes} from '../skyline-shapes.js'

// Append only the characteristic silhouettes. The regular building pass
// already includes the houses, pump rooms, offices and shops.
export function fringeSkyline(fs,origin,elevation,vertex,indices,res){
  const {put,block,quad}=skylineShapes(origin,vertex,indices)
  for(const f of fs){
    if(!f.fringe)continue
    const {part,kind,u,centre}=f.fringe
    if(part==='tower'){
      const p=f.p[0],y=elevation(p),top=y+Number(f.tags.height)
      if(kind==='relay'){
        const lo=rect(p,u,3.3,3.3),hi=rect(p,u,.82,.82)
        for(let i=0;i<4;i++){
          const j=(i+1)%4,c=i%2?0xa77866:0x8a7c70
          quad(put(lo[i],y-1,c),put(lo[j],y-1,c),put(hi[j],top-3,c),put(hi[i],top-3,c))
        }
        block(rect(p,u,.42,.42),top-3,top,0xa84b36)
      }else{
        block(rect(p,u,2.5,2.5),y-1,top-4.5,0x59605b)
        block(rect(p,u,6.38,6.38),top-4.5,top,0x9fafaa,0x854837)
      }
    }else if(part==='forecourt'){
      const p=basis(centre,u)(0,-7),y=elevation(p)
      block(rect(p,u,7,.7),y-1,y+3.8,0xc7b398)
      block(rect(p,u,11.81,7.64),y+3.8,y+4.64,0xad653b)
    }else if(part==='yard'&&kind==='substation'&&res){
      const q=basis(centre,u)
      for(const x of [3,10])for(const z of [-3,6]){
        const p=q(x,z),y=elevation(p)
        block(rect(p,u,3.8,3),y-.85,y+2.93,0x54615b,0x7f856e)
      }
    }
  }
}
