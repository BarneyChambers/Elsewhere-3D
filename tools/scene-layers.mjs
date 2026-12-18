import {Matrix4,Vector3,Vector4} from 'three'
import {SIZE,HALF,centerBox,clip,inside,lerp,tileKey} from '../src/geo.js'
import {sceneRadius,sceneProbe} from '../src/scene-report.js'

function clipLine(a,b,box){
  const span=clip(a,b,box)
  if(span)return [lerp(a,b,span[0]),lerp(a,b,span[1])]
}

// Clip before projection so a wall straddling the eye plane cannot flip
// across the entire preview. Output coordinates are normalised to [0,1].
export function sceneLens({cam,origin}){
  const projection=new Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  const apply=(p,y)=>new Vector4(p[0]-origin[0],y,p[1]-origin[1],1).applyMatrix4(projection)
  const uv=v=>[(1+v.x/v.w)*.5,(1-v.y/v.w)*.5]
  return (p,y,q,z)=>{
    const a=apply(p,y),b=apply(q,z)
    let lo=0,hi=1
    for(const axis of ['x','y','z'])for(const sign of [-1,1]){
      const start=a.w+sign*a[axis],end=b.w+sign*b[axis]
      if(start<0&&end<0)return
      if(start<0)lo=Math.max(lo,start/(start-end))
      if(end<0)hi=Math.min(hi,start/(start-end))
      if(lo>hi)return
    }
    return [uv(a.clone().lerp(b,lo)),uv(a.lerp(b,hi))]
  }
}

function outlines(world,box){
  const rows=[]
  for(const f of world.query(box,19)){
    const tags=f.tags||{}
    const row={id:f.id,kind:f.kind,label:tags.name||tags['addr:street']||tags.shop||tags.amenity||
      tags.highway||tags.railway||tags.waterway||tags.building||tags.natural||tags.landuse||tags.man_made||f.kind}
    if(f.kind==='point'){
      if(inside(f.p[0],box))rows.push({...row,point:f.p[0]})
      continue
    }
    const edges=[]
    for(const path of [f.p,...(f.holes||[])])for(let i=f.kind==='area'?0:1;i<path.length;i++){
      const line=clipLine(path[i-1]||path.at(-1),path[i],box)
      if(line)edges.push(line)
    }
    if(edges.length)rows.push({...row,edges})
  }
  return rows
}

function faces(frame,box){
  const {space,report}=frame,walls=[]
  function face(s,owner){
    if(s.snapped)return
    const open=s.door&&space.open.has(s.door)
    const phase=s.door&&s.pocket?space.panelPhase(s.door,open):Number(!!open)
    if(phase===1)return
    const line=clipLine(s.a,phase?lerp(s.b,s.a,phase):s.b,box)
    if(!line)return
    const [a,b]=line
    walls.push({a,b,owner,y:s.y,h:s.h,r:s.r,door:s.door||undefined})
  }
  for(const d of space.sectors.values())for(const s of d.solids)face(s,d.key)
  for(const w of report.moving)face(w,'snapshot')
  return walls
}

function readings(frame){
  const {space,report}=frame
  const rows=[],{p,y}=report.player
  for(let z=-sceneRadius;z<=sceneRadius;z++)for(let x=-sceneRadius;x<=sceneRadius;x++){
    const row=sceneProbe(space,[p[0]+x,p[1]+z],y)
    rows.push(row?[row.surface,row.floor,Number(row.wet),Number(row.blocked)]:null)
  }
  return rows
}

export function sceneLayers(frame){
  const {report,space,view,world,mismatches}=frame
  const box=centerBox(report.player.p,sceneRadius),sources=outlines(world,box),walls=faces(frame,box)
  const tiles=report.tiles.map(([i,j])=>({key:tileKey(i,j),box:centerBox([i*SIZE,j*SIZE],HALF)}))
  const lens=sceneLens(view)
  const projected={source:[],solid:[],moving:[],actors:[]}
  function line(layer,...coords){
    const uv=lens(...coords)
    if(uv)projected[layer].push(uv)
  }
  const ground=p=>space.get(p)?space.ground(p,report.player.y):report.player.y
  for(const f of sources)for(const [a,b] of f.edges||[])line('source',a,ground(a),b,ground(b))
  for(const {a,b,y,h,owner} of walls){
    const layer=owner==='snapshot'?'moving':'solid'
    line(layer,a,y,b,y)
    line(layer,a,y+h,b,y+h)
    line(layer,a,y,a,y+h)
    line(layer,b,y,b,y+h)
  }
  for(const z of report.actors)line('actors',z.p,z.y,z.p,z.y+1.68)
  const [x,,z]=view.cam.getWorldDirection(new Vector3()).toArray()
  const eye=[view.cam.position.x+view.origin[0],view.cam.position.z+view.origin[1]]
  const heading=Math.atan2(x,-z),halfField=Math.atan(Math.tan(view.cam.fov*Math.PI/360)*view.cam.aspect/view.cam.zoom)
  return {report,mismatches,radius:sceneRadius,box,tiles,sources,walls,samples:readings(frame),
    projected,eye,heading,halfField}
}
