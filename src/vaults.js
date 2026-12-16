// Only rendering lives here. The surveyed band, its holes, contacts and
// deposits are reconstructed from the immutable atlas site descriptor.
import {vaultFaces,vaultDeposits,depositRadius} from '../Elsewhere/src/rock-volume.js'
import {formLocal} from '../Elsewhere/src/landform-math.js'
import {faceNormal,norm,T} from './mesh.js'
import {clamp} from './geo.js'

const rocks={limestone:0xb8aa94,sandstone:0xd57a46,basalt:0x665957,granite:0x99857c}
export const vaultInks=Object.keys(rocks)

// Distance to a daylight opening is an occlusion proxy, evaluated at
// the same world positions in adjacent masks and on the soffit.
export function passageLight(site,x,z){
  const [u,v]=formLocal(site,x,z),g=site.volume
  let distance=g.half+(g.blind?u:-Math.abs(u))
  const penetration=Math.min(38,g.crown*.92+g.radius*.43)
  let value=1-clamp(distance/penetration)
  for(const [a,b,s,w] of g.windows){
    distance=Math.hypot(u-a*g.half,(v-b*g.radius)*.68)
    const rim=Math.min(s,w*g.radius)
    value=Math.max(value,1-clamp((distance-rim*.55)/(penetration*.86)))
  }
  return value*value*(3-2*value)
}

// Cut in double precision before rebasing. A face has a single normal
// on both sides of the cut. A vertical contact has zero *plan* area and
// still needs clipping as a three-dimensional polygon.
export function clipRock(poly,box){
  for(let k=0;k<4&&poly.length;k++){
    const axis=k%2?2:0,lo=box[k]
    let prev=poly.at(-1),last=k<2?prev[axis]>=lo:prev[axis]<=lo
    const out=[]
    for(const p of poly){
      const keep=k<2?p[axis]>=lo:p[axis]<=lo
      if(last!==keep){
        const t=(lo-prev[axis])/(p[axis]-prev[axis])
        const v=prev.map((n,i)=>n+(p[i]-n)*t)
        v[axis]=lo;out.push(v)
      }
      if(keep)out.push(p)
      prev=p;last=keep
    }
    poly=out
  }
  return poly
}

function emitRock(batch,box,a,b,c,tone,material,light,part){
  const inside=p=>box[0]<=p[0]&&p[0]<=box[2]&&box[1]<=p[2]&&p[2]<=box[3]
  const poly=inside(a)&&inside(b)&&inside(c)?[a,b,c]:clipRock([a,b,c],box)
  if(poly.length<3)return
  const n=faceNormal(a,b,c)
  const first=batch.n
  for(const p of poly)batch.vertex(p,n,light,part,material,tone)
  const root=poly[0]
  for(let i=1;i<poly.length-1;i++){
    const p=poly[i],q=poly[i+1]
    const ax=p[0]-root[0],ay=p[1]-root[1],az=p[2]-root[2]
    const bx=q[0]-root[0],by=q[1]-root[1],bz=q[2]-root[2]
    if(Math.abs((ay*bz-az*by)*n[0]+(az*bx-ax*bz)*n[1]+(ax*by-ay*bx)*n[2])>1e-8)
      batch.indices.push(first,first+i,first+i+1)
  }
}

function dripstone(batch,box,d,light){
  const count=Math.max(10,2*d.ribs)
  const radius=Math.max(d.r0,d.r1)
  const enclosed=d.p[0]-radius>box[0]&&d.p[0]+radius<box[2]&&d.p[1]-radius>box[1]&&d.p[1]+radius<box[3]
  const first=batch.n
  let last
  for(let i=0;i<=7;i++){
    const t=i/7,y=d.y0+(d.y1-d.y0)*t,r=depositRadius(d,y)
    const row=[]
    for(let j=0;j<count;j++){
      const a=2*Math.PI*j/count
      const radius=r*(.91+.09*Math.sin(d.phase+a*d.ribs+t*1.4))
      const point=[d.p[0]+radius*Math.cos(a),y,d.p[1]+radius*Math.sin(a)]
      if(enclosed){
        // A full calcite ring shares every vertex between adjacent
        // flutes and tiers. A border copy goes through the clipper.
        const slope=(depositRadius(d,y-.04)-depositRadius(d,y+.04))/.08
        const angle=a-.16*Math.cos(d.phase+a*d.ribs+t*1.4)
        batch.vertex(point,norm([Math.cos(angle),slope,Math.sin(angle)]),light,t,T.calcite,0xe7bd88)
      }else row.push(point)
    }
    if(last)for(let j=0;j<count;j++){
      const k=(j+1)%count
      if(enclosed){
        const a=first+(i-1)*count
        batch.indices.push(a+j,a+count+j,a+k,a+k,a+count+j,a+count+k)
        continue
      }
      emitRock(batch,box,last[j],row[j],last[k],0xe7bd88,T.calcite,light,t)
      emitRock(batch,box,last[k],row[j],row[k],0xe7bd88,T.calcite,light,t)
    }
    last=row
  }
}

export function buildVaults(tile){
  for(const s of tile.formations)if(s.volume){
    const reach=s.volume.half+s.volume.radius*4+76
    if(Math.abs(tile.origin[0]-s.p[0])>reach||Math.abs(tile.origin[1]-s.p[1])>reach)continue
    for(const {a,b,c,part} of vaultFaces(s,tile.box)){
      const underside=part==='soffit'
      const light=underside?passageLight(s,(a[0]+b[0]+c[0])/3,(a[2]+b[2]+c[2])/3):1
      emitRock(tile.base,tile.box,a,b,c,rocks[s.rock],T.vault,light,underside?0:part==='roof'?1:.5)
    }
    for(const d of vaultDeposits(s,tile.box))dripstone(tile.base,tile.box,d,passageLight(s,...d.p))
  }
}

// Beyond the effective resolution of a portal the ordinary upper
// surface takes over. Within it, the distant terrain is the floor.
export function visibleVault(s,origin){
  return s.volume&&Math.max(Math.abs(s.p[0]-origin[0]),Math.abs(s.p[1]-origin[1]))<1520+s.radius
}
export function vaultSkyline(s,origin,vertex,indices){
  const push=(p,kind)=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],rocks[s.rock],kind)
  for(const {a,b,c,part} of vaultFaces(s)){
    const kind=part==='soffit'?186:185
    indices.push(push(a,kind),push(b,kind),push(c,kind))
  }
}
