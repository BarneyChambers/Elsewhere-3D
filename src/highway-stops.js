import {add,basis,bounds,centerBox,clip,contains,dist,dot,hash,hits,inside,line,normal,overlaps,pad,point,polygon,rect,segDist2,sub,unit,width} from './geo.js'

const spacing={motorway:2200,trunk:2700,primary:3200}
const names=['Blue Star','Crescent','Night Owl','Wayfarer','Sunset','Bluebird','Daybreak','Starlight']
const surveys=new WeakMap()
function eligible(f){
  const t=f.tags
  return f.kind==='line'&&spacing[t.highway]&&!t.bridge&&!t.tunnel&&!f.ghost&&!f.port&&
    (t.highway==='motorway'||+t.maxspeed>=70)&&width(t)<=20
}

// Test the entire forecourt, rooms and both slip lanes. A crossing way can
// have both ends kilometres outside the site. Use its full corridor width.
function available(world,near,road,segment,anchor,u,q){
  const v=normal(u),origin=q(0,0),local=p=>[dot(sub(p,origin),u),dot(sub(p,origin),v)]
  const lot=rect(q(0,18),u,100,44),box=bounds(lot)
  for(const f of near){
    const t=f.tags
    if(f.kind==='line'){
      if(!(t.highway||t.railway||t.barrier||t.waterway||t.aeroway||t.man_made||t.power))continue
      const route=eligible(f)&&f.id!==road.id
      const margin=width(t)/2+1
      const zone=pad([-50,-4,50,40],margin)
      for(let i=1;i<f.p.length;i++){
        if(f.id===road.id&&i===segment)continue
        const a=f.p[i-1],b=f.p[i]
        // Two nearby highways must never build overlapping services.
        if(route&&segDist2(anchor,a,b)<108**2||clip(local(a),local(b),zone))return false
      }
    }else if(hits(f.box,box)){
      if(f.kind==='point'){
        if(!t.place&&inside(local(f.p[0]),[-50,-4,50,40]))return false
      }else if(!t.boundary&&!t.place){
        if(!f.polder&&!f.ghost&&!f.hydro&&!f.abbey&&!f.campus&&!f.port&&
          (['grass','forest','meadow','farmland'].includes(t.landuse)||['wood','scrub','grassland','heath'].includes(t.natural)))continue
        if(overlaps(lot,f.p)&&!f.holes?.some(h=>lot.every(p=>contains(p,h))))return false
      }
    }
  }
  // Survey the actual terrain used by the driving surface. Leave steep
  // grades and flooded shoulders alone instead of cutting into the highway.
  const at=(x,z)=>world.groundAt(...q(x,z)),base=at(0,13)
  for(const [x,z,limit] of [[0,0,1],[-34,4,2.7],[34,4,2.7],[-16,13,1.1],[16,13,1.1],[-11,34,1.6],[11,34,1.6]]){
    const h=at(x,z)
    if(h<1||Math.abs(h-base)>limit)return false
  }
  return true
}

function survey(world,near,road,segment,anchor,id,axis){
  const n=hash(id,world.s)
  for(const sign of [1,-1]){
    const u=axis.map(x=>x*sign*(n&1?1:-1)),v=normal(u)
    const q=basis(add(anchor,v,width(road.tags)/2),u)
    if(!available(world,near,road,segment,anchor,u,q))continue
    const p=q(0,13),name=names[(n>>>8)%names.length]+' Motel'
    const highwayStop={id,name,p,road:road.tags.ref||road.tags.name||road.tags.highway}
    const extra={highwayStop}
    // The first edge sets the pump axis. The drive-through runs parallel
    // to the highway, with the motel doors on the far side of the apron.
    const fs=[
      polygon(id+'/carpark',rect(p,v,15,38),{amenity:'parking',access:'customers',surface:'asphalt'},extra),
      polygon(id+'/walk',rect(q(0,24),u,31,7.6),{'area:highway':'footway',surface:'paving_stones'},extra)]
    for(const s of [-1,1]){
      fs.push(line(id+(s<0?'/approach/1':'/approach/2'),[q(s*44,-1),q(s*32,3.5),q(s*19,12),q(s*14,13)],
        {highway:'service',service:'parking_aisle',width:7.6,surface:'asphalt'},extra))
      const number=s<0?'01':'02',room=id+'/room/'+number,x=s*5.9
      const tags={tourism:'motel',name:name+' '+number}
      fs.push(polygon(room,rect(q(x,31),u,10,8),{...tags,building:'hotel','building:levels':'1','addr:housenumber':number},extra),
        point(room+'/door',q(x,27),{entrance:'main'},extra),
        point(room+'/business',q(x,31),tags,extra))
    }
    // The sales counter uses a spare corner within the surveyed lot.
    // Keep both slip lanes, the pump island and the motel doors clear.
    const floor=world.groundAt(...p)
    const level=[q(15,26),q(28,26),q(15,35),q(28,35),q(21.5,24)].every(c=>{
      const h=world.groundAt(...c)
      return h>1&&Math.abs(h-floor)<1.41
    })
    if(level){
      const unit=id+'/kiosk',tags={shop:'convenience',name:names[(n>>>8)%names.length]+' Services'}
      fs.push(polygon(unit+'/walk',rect(q(22,24),u,13,7.6),{'area:highway':'footway',surface:'paving_stones'},extra),
        polygon(unit,rect(q(21.5,30.5),u,13,9),{...tags,building:'retail','building:levels':'1'},extra),
        point(unit+'/door',q(21.5,26),{entrance:'main'},extra),point(unit+'/business',q(21.5,30.5),tags,extra))
    }
    return fs
  }
  return []
}

// All distances start at the original way, never a tile or map boundary.
// Cache accepted and rejected surveys for neighbouring streaming sectors.
export function highwayStops(world,fs,box,zoom){
  if(!world.groundAt)return fs
  const search=pad(box,60)
  let out=fs
  for(const road of fs){
    if(!eligible(road))continue
    const pitch=spacing[road.tags.highway]
    let next=250+hash(road.id+'/services',world.s)%Math.floor(pitch*.65),along=0,slot=0
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],len=dist(a,b)
      if(len>=132&&next<=along+len-65){
        next=Math.max(along+65,next)
        const axis=unit(sub(b,a))
        for(;next<=along+len-65;next+=pitch,slot++){
          const anchor=add(a,axis,next-along)
          if(!inside(anchor,search))continue
          const id='highway/'+road.id+'/stop/'+slot
          let cache=surveys.get(world)
          if(!cache)surveys.set(world,cache=new Map())
          if(!cache.has(id)){
            const near=zoom===19&&inside(anchor,pad(box,-112))?fs:world.query(centerBox(anchor,112),19)
            if(cache.size>=384)cache.delete(cache.keys().next().value)
            cache.set(id,survey(world,near,road,i,anchor,id,axis))
          }
          const features=cache.get(id)
          if(!features.length)continue
          if(out===fs)out=fs.slice()
          out.push(...features)
        }
      }
      along+=len
    }
  }
  return out
}
