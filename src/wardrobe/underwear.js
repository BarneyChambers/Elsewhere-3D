import {mix} from '../infected-form.js'
import {sew} from './stitch.js'

// Cut in the unposed panel, before skinning. At each height the two pairs
// are the inner and outer edges on the front and back. 0 is the centre
// seam and 1 is the side. The left and right patterns mirror one another.
const cups=[
  [1194,.038,.646,.375,.423],
  [1214,.017,.647,.382,.424],
  [1243,.057,.613,.392,.430],
  [1269,.103,.571,.401,.439],
  [1296,.182,.508,.409,.447],
  [1322,.274,.451,.417,.455],
  [1353,.366,.408,.424,.463],
  [1384,.397,.435,.440,.479],
  [1408,.437,.477,.465,.506],
  [1430,.508,.552,.520,.564],
  [1449,.654,.714,.654,.714],
  [1455,.735,1,.735,1],
  [1462,1,1,1,1]
]
const string=[
  [788,0,0,0,0],
  [796,0,.057,0,.044],
  [813,0,.116,0,.034],
  [836,0,.187,0,.029],
  [861,0,.267,0,.029],
  [883,0,.346,0,.027],
  [897,0,.426,0,.032],
  [909,.295,.511,0,.053],
  [921,.536,.652,.035,.158],
  [934,.714,.832,.372,.612],
  [944,.871,1,.703,1],
  [954,1,1,1,1]
]
const band=1180
const cloth=0x153649,elastic=0x101e31,trim=0x397686

// Add the exact corners of the pattern, leaving the existing shoulder
// seam intact. No different cut or missing straps on a distant character.
export function underwearRows(rows,bra){
  const extra=bra?[band,...cups.map(row=>row[0])]:string.map(row=>row[0])
  // Closely spaced duplicate courses make the panel normals jump across the edge.
  const interior=extra.filter(y=>y>rows[0]&&y<rows.at(-1))
  const base=rows.filter((y,i)=>!i||i===rows.length-1||interior.every(h=>Math.abs(h-y)>6))
  return [...base,...interior].sort((a,b)=>a-b)
}

// An intersection becomes a shared edge, with coincident positions and
// joint weights on both materials. Each side can still have its own dye,
// UVs and finish. No second surface can slip through on a deep bend.
function edgePoint(b,i,j,t){
  const {points,rig,normals,texels,color,finishData,uv}=b
  const a=4*i,d=4*j,m=t<.5?a:d
  const joint=rig.slice(m,m+4)
  const weight=k=>(rig[k]===joint[1]?1-rig[k+2]:0)+(rig[k+1]===joint[1]?rig[k+2]:0)
  if(joint[0]!==joint[1])joint[2]=mix(weight(a),weight(d),t)
  const id=b.pin(points[i].clone().lerp(points[j],t),joint,0,1,mix(uv[i*2],uv[j*2],t),mix(uv[i*2+1],uv[j*2+1],t))
  normals[id].lerpVectors(normals[i],normals[j],t).normalize()
  for(let k=0;k<2;k++)b.texels[id*2+k]=Math.round(mix(texels[i*2+k],texels[j*2+k],t))
  for(let k=0;k<3;k++)b.color[id*3+k]=mix(color[i*3+k],color[j*3+k],t)
  for(let k=0;k<4;k++)b.finishData[id*4+k]=mix(finishData[a+k],finishData[d+k],t)
  return id
}

export function fitUnderwear(b,grid,start,bra){
  const pattern=bra?cups:string,low=bra?band:string[0][0],high=pattern.at(-1)[0]
  const points=new Map(),fabric=new Map(),edges=new Map()
  const saved=b.g
  b.start({id:'underwear',color:cloth,material:'nylon',quality:1,condition:{}})
  for(let side=0;side<2;side++)for(let r=0;r<grid.stations.length;r++){
    const y=grid.stations[r]
    if(y<low||y>high)continue
    const row=grid[side][r],n=row.length-1,cut=pattern.findIndex(p=>p[0]>=y)
    const hi=pattern[cut],lo=pattern[Math.max(0,cut-1)]
    const t=hi===lo?0:(y-lo[0])/(hi[0]-lo[0]),col=1+side*2
    const left=mix(lo[col],hi[col],t),right=mix(lo[col+1],hi[col+1],t)
    for(let k=0;k<=n;k++){
      const u=bra?Math.abs(2*k/n-1):k/n
      points.set(row[k],{id:row[k],y,l:u-left,r:right-u})
    }
  }
  const dress=(p,binding)=>{
    const key=2*p.id+Number(binding)
    if(fabric.has(key))return fabric.get(key)
    const i=p.id
    const j=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
    b.normals[j].copy(b.normals[i])
    const strap=bra?p.y>=1353:p.y>=921||p.l+p.r<.13&&p.y>=838
    b.paint(binding?elastic:strap?trim:cloth,1)
    fabric.set(key,j)
    return j
  }
  // Clip against both edges. A strap may cross a coarse triangle even
  // when none of the original vertices lie inside the fabric.
  const clip=(poly,field)=>{
    const inside=[],outside=[]
    let a=poly.at(-1)
    for(const d of poly){
      if(a[field]*d[field]<0){
        const key=field+':'+Math.min(a.id,d.id)+':'+Math.max(a.id,d.id)
        let p=edges.get(key)
        if(!p){
          const t=a[field]/(a[field]-d[field])
          p={id:edgePoint(b,a.id,d.id,t),l:mix(a.l,d.l,t),r:mix(a.r,d.r,t),y:mix(a.y,d.y,t)}
          p[field]=0
          edges.set(key,p)
        }
        inside.push(p);outside.push(p.id)
      }
      if(d[field]>=0)inside.push(d)
      if(d[field]<=0)outside.push(d.id)
      a=d
    }
    if(outside.length>2)b.fan(outside)
    return inside
  }
  const indices=b.triangles.splice(start)
  for(let i=0;i<indices.length;i+=3){
    const a=points.get(indices[i]),c=points.get(indices[i+1]),d=points.get(indices[i+2])
    if(!a||!c||!d){
      b.triangles.push(indices[i],indices[i+1],indices[i+2])
      continue
    }
    const binding=bra&&Math.max(a.y,c.y,d.y)<=cups[0][0]
    const poly=binding?[a,c,d]:clip(clip([a,c,d],'l'),'r')
    if(poly.length>2)b.fan(poly.map(p=>dress(p,binding)))
  }
  if(b.close&&bra){
    // The bound cup edges and small fastenings use the same fitted grid.
    for(const side of [-.5,.5])for(const edge of [1,2]){
      const width=side*(edge===1?.014:-.014)
      sew(b,grid,trim,cups.slice(0,7).map(row=>{
        const u=.5+side*row[edge]
        return [row[0],u,u+width,1.8]
      }))
    }
    sew(b,grid,0xc49764,[[1181,.487,.513,2],[1191,.484,.516,2.2],[1197,.49,.51,2]])
    sew(b,grid,0x806553,[[1181,.481,.519,1.7],[1193,.481,.519,1.7]],1)
  }
  b.start(saved)
}
