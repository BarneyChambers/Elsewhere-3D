import {add,basis,dir,dist2,dot,gridHash,noise,pad,random,roll,scale,segments,TAU,width} from './geo.js'
import {openVerge} from './road-edge.js'
import {roadSpace} from './roadside.js'
import {looseStone} from './talus.js'
import {bunchGrass} from './understory.js'

const arid=new Set(['desert','dunes','scrub','savanna','steppe'])
const temperate=new Set(['upland','grass','forest','taiga','tundra'])
const ochre=[0xa38169,0x9a7564,0x775f52,0x605556,0xab9884]
const flint=[0x625e57,0x787471,0x8f8880,0x64615f]

// Traffic sweeps gravel out to the edge. Wind sorts the loose chips
// against the taller plants behind it. Use metre stations along the
// uncut road so re-entry, clipping and tile order never reseed a group.
export function vergeCover(tile,free){
  const dry=arid.has(tile.env.biome)
  if(!dry&&!temperate.has(tile.env.biome))return
  if(tile.landingSites||tile.quayBridges||tile.formations?.length)return
  const routes=tile.paths.filter(f=>openVerge(f)&&!f.detour&&!f.fringe&&!f.rotary&&!f.campus)
  if(!routes.length)return
  const space=roadSpace(tile),palette=dry?ochre:flint
  const pockets=tile.pullIns??tile.streets?.lanes.flatMap(l=>[...l.fwdBays||[],...l.revBays||[]])??[]
  const available=(p,r)=>tile.owns(p)&&space(p,r)&&free(p)&&
    !pockets.some(b=>dist2(b.p,p)<8.35**2)
  for(const f of routes){
    const half=width(f.tags)*.5
    segments(f,pad(tile.box,half+4),(a,b,u,v,s,e,len)=>{
      const q=basis(a,u),start=dot(a,u)
      for(let i=Math.ceil(s+start);i<e+start;i++){
        const t=i-start
        if(t<1||t>len-1)continue
        for(const side of [-1,1]){
          const edge=q(t,side*half)
          const id=gridHash(tile.seed+4872,Math.round(edge[0]*4),Math.round(edge[1]*4))
          const bank=noise(tile.seed+298,edge[0]/7,edge[1]/7)
          if(roll(id,1)<.59+.56*bank){
            const r=random(id),n=r.int(1,4),c=r.pick(palette)
            for(let j=0;j<n;j++){
              const radius=j?r(.037,.102):.074+.221*r()**2
              const p=add(edge,v,side*(.43+radius+r()**1.75*1.27))
              const point=add(p,u,r(-.44,.44))
              if(!available(point,radius))continue
              // A rejected chip must not shift another owner's sample.
              const piece=random(gridHash(id,j,761)),angle=piece(0,TAU)
              looseStone(tile,point,dir(angle),radius,piece,scale(c,piece(.73,1.16)))
              if(radius>.14)tile.shadows.push([point,radius*1.5,radius*1.15,angle])
            }
          }
          if(roll(id,2)<.27+.29*bank){
            const r=random(id^8175),h=r(.22,dry?.86:.65)
            const p=q(t+r(-.4,.4),side*(half+r(1.43,3.55)))
            if(available(p,h*1.45))bunchGrass(tile,p,h,r,dry)
          }
        }
      }
    })
  }
}
