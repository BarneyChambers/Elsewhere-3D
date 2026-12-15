import {streetFeatures} from './street-lots.js'
import {entry,businessAt} from './buildings.js'
import {tenant} from './companies.js'
import {area,centerBox,dist2,eachCell} from './geo.js'
import {bookRadius} from './shopbook.js'

// This runs on demand in the world worker. Use Elsewhere feature records
// directly so a road atlas never has to mesh thousands of offscreen lots.
export function lookUpShops(world,p){
  const fs=streetFeatures(world,centerBox(p,bookRadius+96))
  const tile={ids:new Map(),entrances:[],pois:[]},cells=new Map(),list=[]
  for(const f of fs){
    if(f.kind!=='point')continue
    tile.ids.set(f.id,f)
    if(f.tags.entrance)tile.entrances.push(f)
    if(!f.tags.shop&&!f.tags.amenity&&!f.tags.tourism)continue
    eachCell(f.box,128,(i,j)=>{
      const k=i+':'+j
      if(!cells.has(k))cells.set(k,[])
      cells.get(k).push(f)
    })
  }
  for(const f of fs){
    const t=f.tags
    if(f.kind!=='area'||!t.building||f.p.length<3)continue
    const shop=tenant(f,world.s)
    if(!shop||Math.abs(area(f.p))<=8)continue
    tile.pois.length=0
    eachCell(f.box,128,(i,j)=>{
      const block=cells.get(i+':'+j)
      if(block)tile.pois.push(...block)
    })
    if(businessAt(tile,f))continue
    const e=entry(tile,f)
    if(e.w<=2.48||dist2(e.p,p)>bookRadius**2)continue
    const address=[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ')
    list.push({id:f.id,company:shop.index,p:e.p,address:address||shop.name})
  }
  list.sort((a,b)=>dist2(a.p,p)-dist2(b.p,p)||a.id.localeCompare(b.id))
  const counts={}
  return list.filter(s=>(counts[s.company]=(counts[s.company]||0)+1)<=6)
}

