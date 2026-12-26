import {dist2} from '../geo.js'
import {Batch} from '../mesh.js'
import {pumpsIn} from './stock.js'
import {buildCabinet,cabinetCode} from './cabinets.js'

export function islandViews(d){
  const pumps=pumpsIn(d)
  if(!pumps.length)return
  const records=[]
  for(const f of pumps){
    let row=records.find(r=>r.id===f.station)
    if(!row)records.push(row={id:f.station,faces:[],bytes:0})
    row.faces.push(f)
  }
  return records
}

function drop(row){
  if(!row.mesh)return 0
  row.mesh.removeFromParent()
  row.mesh.geometry.dispose()
  row.mesh=null
  return row.bytes
}

export function releaseIslands(tile){
  let bytes=0
  for(const row of tile.islands)bytes+=drop(row)
  return bytes
}

// One local batch per forecourt, covering both islands. Keep the simple
// and full silhouettes in the same footprint. A little hysteresis avoids
// repeated swaps at a stop on the quality boundary.
export function syncIslands(tile,g,p,reduced,makeMesh){
  let delta=0
  for(const row of tile.islands){
    const pump=row.faces[0],d=dist2(p,pump.centre)
    if(d>78**2){
      if(row.mesh)row.mesh.visible=false
      continue
    }
    const simple=reduced||d>(row.simple?32:39)**2
    const code=cabinetCode(g,pump)
    if(row.mesh&&simple===row.simple&&code===row.code){
      row.mesh.visible=true
      continue
    }
    delta-=drop(row)
    const m=new Batch(tile.d.origin)
    for(const face of row.faces)buildCabinet(m,face,code,simple)
    const batch=m.bake()
    row.bytes=batch.data.byteLength+batch.indices.byteLength
    delta+=row.bytes
    row.code=code
    row.simple=simple
    const mesh=row.mesh=makeMesh(batch,tile.mat)
    mesh.matrixAutoUpdate=false
    mesh.updateMatrix()
    tile.group.add(mesh)
  }
  return delta
}
