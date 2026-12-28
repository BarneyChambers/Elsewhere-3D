import {Vector3} from 'three'
import {fitted} from './outfit-geometry.mjs'

const sat=t=>Math.max(0,Math.min(1,t))
const ease=t=>sat(t)**2*(3-2*sat(t))
const frame=({scale},base)=>[0,1,2].map(i=>
  10*scale[i*3+2]/Math.abs(base[scale[i*3]][i]-base[scale[i*3+1]][i]))

// Reserve a high-opacity inner cap before drawing the partially transparent
// surface locks. Depth writing on a sparse outer card must never occlude the
// underlying crown. Order by connected component, then by original order.
export function comb(source,id,base,links,border,tile){
  const {obj,shape}=source,points=fitted(base,shape),factor=frame(shape,base)
  const zones=new Uint8Array(links.length),islands=[],seen=new Set()
  for(let i=0;i<links.length;i++)if(!seen.has(i)){
    const g=new Set([i])
    for(const j of g){
      seen.add(j)
      for(const sibling of links[j])g.add(sibling)
    }
    islands.push([...g])
  }
  const crown=islands.filter(g=>g.length>270&&g.some(i=>points[i][1]>8.05))
  const radius=g=>g.reduce((sum,i)=>{
    const [x,y,z]=points[i]
    return sum+Math.hypot(x,y-7.62,z-.55)
  },0)/g.length
  crown.sort((a,b)=>radius(a)-radius(b))
  const order=new Uint8Array(links.length).fill(254),cap=new Set()
  for(const [rank,g] of crown.entries())for(const i of g){
    order[i]=rank
    cap.add(i)
    zones[i]=rank?0:3
  }
  obj.faces.sort((a,b)=>order[a[0][0]]-order[b[0][0]])
  for(const edge of border.values())for(const i of edge){
    const [,y,z]=points[i]
    if(!cap.has(i))continue
    zones[i]=y>6.76&&z>.31?2:0
    for(const j of links[i])if(zones[j]===3)zones[j]=zones[i]===2?1:0
  }

  // Ease the forward sweep away from the eye-line. A small neighbour
  // average softens triangulation on the two continuous cropped cuts.
  const bob=id==='bob01'||id==='bob02'
  const fringe={bob01:.32,bob02:.19,short03:.16,braid01:.078}[id]??0
  for(let i=0;i<points.length;i++){
    const [x,y,z]=points[i],r=shape.rows[i]
    const front=ease((z-.94)/.54)*ease((8.11-y)/.85)*ease((x+1.12)/.73)
    if(bob)r[6]-=factor[0]*fringe*front
    r[7]+=factor[1]*fringe*front*(bob?1.22:1)
    if(zones[i]===3&&['short02','short03'].includes(id)){
      for(let j=0;j<3;j++){
        let sum=0
        for(const k of links[i])sum+=points[k][j]
        r[6+j]+=.52*factor[j]*(sum/links[i].size-points[i][j])
      }
    }
  }
  obj.solidIndices=obj.faces.reduce((count,face)=>count+3*(face.length-2),0)
  addWisps(source,id,cap,zones,points,factor,tile)
  const sheer=['short02','short03','bob01','bob02'].includes(id)
  return (i,p)=>(sheer&&zones[i]===3?0:zones[i]??0)*64+Math.round(sat((7.4-p[1])/2)*63)
}

// A short, folded strip carries a textured tuft. Its root and both bends
// use one signed attachment to keep the strand together during morphing.
function addWisps({obj,shape},id,cap,zones,points,factor,tile){
  const swept=['short04','ponytail01','long01','braid01'].includes(id),tight=id==='afro01'
  const cropped=['short02','short03'].includes(id)
  let seed=17741
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const temples=[],fringe=[],roots=[]
  for(const i of cap){
    const [x,y,z]=points[i]
    if(zones[i]===2)continue
    if(Math.abs(x)>.5&&y>7.24&&y<7.95&&z>.53&&z<1.17)temples.push(i)
    else if(z>1.07&&y>7.72&&y<8.24)fringe.push(i)
    else if(y>(z>.78?8.23:z>.4?7.62:7.1))roots.push(i)
  }
  const count=Math.min(roots.length+temples.length+fringe.length,cropped?346:tight?185:128)
  const v=new Vector3(),normal=new Vector3(),flow=new Vector3(),side=new Vector3()
  const uv=obj.uv.length
  for(let j=0;j<3;j++)for(let k=0;k<2;k++)obj.uv.push([k,1-j*.5,tile])
  for(let n=0;n<count;n++){
    // Reserve some of the existing portrait budget for the hairline.
    // The fine tips turn towards the ears and stay clear of the eyes.
    const pool=n%5===0&&temples.length?temples:n%4===1&&fringe.length?fringe:
      roots.length?roots:fringe.length?fringe:temples
    const pick=Math.floor(random()*pool.length),i=pool[pick]
    pool[pick]=pool.at(-1);pool.pop()
    const temple=pool===temples,edge=pool!==roots
    const [x,y,z]=points[i],binding=shape.rows[i]
    normal.set(x*1.49,y-7.61,z-.57).normalize()
    flow.set((swept?0:-.38)+.33*x+.35*(random()-.5),swept?-.19:-1,swept?-1:1.17*(z-.46))
    if(temple)flow.set(Math.sign(x)*.17,-1,-.33+.19*random())
    flow.addScaledVector(normal,-normal.dot(flow)).normalize()
    side.crossVectors(normal,flow).normalize()
    const length=(tight?.084:edge?.112:.163)*(.67+random()*.83),width=.013+.023*random()
    const bend=width*(random()-.5)*1.16,peak=(.014+.032*random())*(edge?.64:1)
    const start=shape.rows.length
    for(let row=0;row<3;row++)for(let k=0;k<2;k++){
      const t=row*.5,dist=length*t
      const rise=(row===0?-.004:row===1?peak:peak*.68)-dist*dist*.37
      v.copy(normal).multiplyScalar(rise).addScaledVector(flow,dist)
      v.addScaledVector(side,(k?1:-1)*width*(1-.4*t)+bend*t*t)
      const r=binding.slice()
      r[6]+=v.x*factor[0];r[7]+=v.y*factor[1];r[8]+=v.z*factor[2]
      shape.rows.push(r)
    }
    for(let k=0;k<4;k+=2)obj.faces.push([0,2,3,1].map(j=>[start+k+j,uv+k+j]))
  }
}
