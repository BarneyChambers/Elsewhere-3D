import {add,basis,bounds,centerBox,clip,contains,dir,dist2,dot,hash,hits,inside,normal,overlaps,pad,point,polygon,rect,sub,TAU,width} from '../geo.js'

// A summit, public landing or railway station can support a small additional
// building. A lighthouse on a breakwater has its cottage on the shore.
export const layouts={
  refuge:{w:9.6,d:7.8,type:'cabin',title:'Mountain refuge',distance:[24,39,51]},
  tickets:{w:13,d:8.7,type:'train_station',title:'Ticket office',distance:[24,35,48]},
  ferry:{w:14.8,d:8.6,type:'transportation',title:'Ferry hall',distance:[26,37,49,18,57]},
  keeper:{w:10.7,d:8.3,type:'cabin',title:'Keeper’s cottage',distance:[41,53,30,20,58]}
}
const ground=new Set(['grass','grassland','meadow','scrub','forest','wood','heath','bare_rock','scree',
  'retail','residential','commercial','industrial','sand','tundra','beach'])
const caches=new WeakMap()

function anchor(f){
  if(!f.id)return
  if(f.kind==='line'&&f.id.endsWith('/waterfront/landing0'))return 'pier'
  if(f.kind!=='point'||f.isle||f.ghost||f.port||f.polder||f.campus||f.abbey||f.hydro)return
  const t=f.tags
  if(t.natural==='peak'&&f.id.startsWith('peak/')&&+t.ele>=1050)return 'refuge'
  if(t.railway==='station'&&t.train==='yes'&&!t.subway)return 'tickets'
  if(t.amenity==='ferry_terminal'&&t.ferry==='yes'&&!f.id.endsWith('/waterfront/ferry'))return 'ferry'
}

function available(world,near,plot,w,d,p,u,q){
  const v=normal(u),box=bounds(plot),local=a=>[dot(sub(a,p),u),dot(sub(a,p),v)]
  const close=[-w*.5-2.2,-d*.5-6.2,w*.5+2.2,d*.5+2.2]
  for(const f of near){
    const t=f.tags
    if(f.kind==='line'){
      if(!(t.highway||t.railway||t.barrier||t.waterway||t.aeroway||t.man_made||t.power))continue
      const trunk=['motorway','trunk','primary'].includes(t.highway)
      const margin=trunk?44:t.railway?8:width(t)*.5+1.2
      if(!hits(pad(f.box,margin),box))continue
      const area=pad(close,margin)
      for(let i=1;i<f.p.length;i++){
        if(clip(local(f.p[i-1]),local(f.p[i]),area))return false
      }
    }else if(hits(f.box,box)){
      if(f.kind==='point'){
        if(!t.place&&inside(local(f.p[0]),close))return false
      }else if(t.building||!t.boundary&&!t.place&&!ground.has(t.landuse||t.natural)){
        if(overlaps(plot,f.p)&&!f.holes?.some(r=>plot.every(p=>contains(p,r))))return false
      }
    }
  }
  const base=world.groundAt(...p)
  if(!Number.isFinite(base)||base<1)return false
  for(const spot of [...plot,q(0,-d*.5),q(0,-d*.5-4)]){
    const h=world.groundAt(...spot)
    if(!Number.isFinite(h)||h<1||Math.abs(h-base)>.863)return false
  }
  return true
}

function locate(world,f,near,kind,prior){
  const {w,d,type,title,distance}=layouts[kind],origin=f.p[0]
  const id=f.id+'/buildings/'+kind,phase=hash(id,world.s)*TAU/4294967296
  // The front faces the landmark. Check the entire sheltered doorstep
  // plus a two-metre margin before considering a site.
  for(const r of distance)for(let i=0;i<36;i++){
    const u=dir(phase+i*TAU/36),p=add(origin,normal(u),r),q=basis(p,u)
    const plot=rect(q(0,-2),u,w+4.4,d+8.4)
    if(prior&&overlaps(prior,plot)||!available(world,near,plot,w,d,p,u,q))continue
    const tags={building:type,name:title,'building:levels':'1'}
    const extra={waystation:kind}
    return {plot,features:[
      polygon(id,rect(p,u,w,d),tags,extra),
      point(id+'/door',q(0,-d*.5),{entrance:'main'},extra),
      polygon(id+'/step',rect(q(0,-d*.5-1.98),u,4.34,4),{'area:highway':'footway',surface:'paving_stones'},extra)
    ]}
  }
}

function survey(world,f,kind){
  const origin=f.p[0],near=world.query(centerBox(origin,148),19)
  // Adjacent stations choose one owner. A pair of separately streamed
  // platforms must not allocate two buildings to the same open ground.
  if(near.some(g=>g.id<f.id&&anchor(g)&&dist2(g.p[0],origin)<146**2))return []
  if(kind!=='pier')return locate(world,f,near,kind)?.features||[]
  const marker=f.id.slice(0,-8)+'ferry'
  const sailing=near.some(g=>g.id===marker&&g.tags.ferry==='yes')
  // The atlas emits landing0 only when the harbour and its light exist.
  const site=sailing&&locate(world,f,near,'ferry')
  const cottage=locate(world,f,near,'keeper',site?.plot)
  return [...site?.features||[],...cottage?.features||[]]
}

// Use the same complete survey on both sides of a tile seam. Never write
// to the atlas's cached records, which may be shared with another query.
export function waystationPlots(world,source,box,zoom){
  if(zoom<14||!world.groundAt||!world.query)return source
  let out=source
  for(const f of source){
    const kind=anchor(f)
    if(!kind||!inside(f.p[0],box))continue
    let cache=caches.get(world)
    if(!cache)caches.set(world,cache=new Map())
    if(!cache.has(f.id)){
      if(cache.size>=192)cache.delete(cache.keys().next().value)
      cache.set(f.id,survey(world,f,kind))
    }
    const features=cache.get(f.id)
    if(!features.length)continue
    if(out===source)out=source.slice()
    out.push(...features)
  }
  return out
}
