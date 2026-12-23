import {GRID,SIZE,clamp,dist,dot,inside,inShape,mix,pad,scale,segDist2,sub,width} from './geo.js'
import {faceNormal,T} from './mesh.js'
import {riverDepth} from './riverbed.js'

const pitch=SIZE/GRID

// Follow the channel on either side of an oblique bridge. Keep the
// pitching wider at the wet toe than at the top of the abutment.
function margin(area,p,rise){
  const delta=sub(p,area.p),across=dot(delta,area.v)
  const station=dot(delta,area.u)-area.slope*clamp(across,-area.half-1.35,area.half+1.35)
  return Math.min(area.span-Math.abs(station)-rise*.56,area.half+7.42-Math.abs(across))
}

// Split on the same diagonal as the ground and its signed depth field.
// Each cut carries position, river stage and bank distance. Interpolating
// them together keeps every course flush on a bent or steep embankment.
function trim(ps,distance){
  if(!ps.length)return ps
  const out=[]
  let prev=ps.at(-1),a=distance(prev)
  for(const p of ps){
    const b=distance(p)
    if(a*b<0)out.push(p.map((v,i)=>mix(prev[i],v,a/(a-b))))
    if(b>=0)out.push(p)
    prev=p;a=b
  }
  return out
}

function pitchFace(m,triangle,area,footprints){
  if(triangle.every(p=>p[4]<0)||triangle.every(p=>p[3]<-.09)||triangle.every(p=>p[3]>p[5]))return
  const shape=trim(trim(trim(triangle,p=>p[4]),p=>p[3]+.09),p=>p[5]-p[3])
  if(shape.length<3)return
  const pos=p=>[p[0],p[2]+.023,p[1]]
  const normal=faceNormal(...triangle.map(pos))
  const offset=Math.floor(dot(triangle[0],area.u)/2.67)
  const layer=(points,tone,mat)=>{
    if(points.length<3)return
    const first=m.n
    for(const p of points){
      const colour=mat===T.ashlar?scale(tone,.73+.27*clamp((p[3]-.31)/1.36)):tone
      m.vertex(pos(p),normal,dot(p,area.u)/2.67-offset,p[3]/1.21,mat,colour)
    }
    for(let j=first+2;j<m.n;j++)m.indices.push(first,j-1,j)
  }
  const wall=trim(shape,p=>p[3]-.309)
  layer(trim(shape,p=>.309-p[3]),0x434b44,T.stone)
  layer(trim(wall,p=>p[5]-p[3]-.137),0x6a6b63,T.ashlar)
  layer(trim(wall,p=>p[3]-p[5]+.137),0x868379,T.slab)
  footprints.push(shape.map(p=>p.slice(0,2)))
}

export function buildRevetments(tile){
  const zones=tile.quayBridges.filter(b=>b.height>.78)
  if(!zones.length)return
  const roads=tile.paths.filter(f=>!f.tags.bridge&&!f.tags.tunnel).map(f=>{
    const r=width(f.tags)*.5+.33
    return {p:f.p,r,box:pad(f.box,r)}
  })
  const fruit=tile.containers.filter(c=>c.sprays)
  const reserved=p=>tile.blocks.some(b=>b.tags.building&&inShape(p,b))||
    fruit.some(c=>dist(c.p,p)<1.65)||
    roads.some(f=>inside(p,f.box)&&f.p.some((q,i)=>i&&segDist2(p,f.p[i-1],q)<f.r*f.r))
  const patches=tile.quaySlopes??=[]
  const row=GRID+1,grid=[],nearest=[]
  for(let k=0;k<tile.riverDepth.length;k++){
    const rise=-tile.riverDepth[k]
    if(!rise)continue
    const p=[tile.box[0]+(k%row)*pitch,tile.box[1]+Math.floor(k/row)*pitch]
    let best=-5,owner
    for(const zone of zones){
      const reach=margin(zone,p,rise)
      if(reach>best){best=reach;owner=zone}
    }
    if(!owner)continue
    if(best>0&&reserved(p))best=-1.23
    grid[k]=[p[0],p[1],tile.heights[k],rise,best,owner.height]
    nearest[k]=owner
  }
  // Adjacent bridges can share one reinforced slope. Visit each ground
  // triangle just once so overlapping wings never draw competing surfaces.
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
    const k=i+j*row,a=grid[k],b=grid[k+1],c=grid[k+row],d=grid[k+row+1]
    if(!b||!c)continue
    if(a)pitchFace(tile.base,[a,c,b],nearest[k],patches)
    if(d)pitchFace(tile.base,[b,c,d],nearest[k+1],patches)
  }
  return (p,r)=>{
    const rise=-riverDepth(tile,p)
    return rise>-.17&&zones.some(zone=>rise<zone.height+r*.47&&margin(zone,p,rise)>-r)
  }
}
