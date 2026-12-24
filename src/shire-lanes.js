import {add,at,bounds,gridHash,hits,mix,noise,random,roll,scale} from './geo.js'
import {faceNormal,T} from './mesh.js'
import {laneEdges} from './shire-lanes-plan.js'
import {grassBank} from './shire-lanes-verge.js'

// The edge of the road wears away to soil. Follow the back of a dropped
// walk too, then break the soil at each paved drive and garden entrance.
// Only this temporary worker paint uses the individual metre stations.
function wornEdge(tile,{q,pitch,seed,room},run,flags){
  const back=flags?flags.back:()=>0
  const lip=i=>q((run[0].j+i)*pitch,back(i))
  const bank=i=>{
    const j=run[0].j+i
    const wear=.65+.46*noise(seed,j*.29,7.9)+.28*roll(seed,j+132)
    return q(j*pitch,back(i)+(flags?.16:.29)*wear)
  }
  let left=[],right=[]
  function finish(){
    if(!right.length)return
    const p=left.concat(right.reverse())
    if(hits(bounds(p),tile.box))(tile.shireEarth??=[]).push(p)
    left=[];right=[]
  }
  for(let i=0;i<run.length;i++){
    const x=(run[i].j+.5)*pitch
    if(run[i].walk===1||room(q(x,(back(i)+back(i+1))*.5+.124),.48)!==2){
      finish()
      continue
    }
    if(!left.length){left.push(lip(i));right.push(bank(i))}
    left.push(lip(i+1));right.push(bank(i+1))
  }
  finish()
}

// Work in [east, south, height above local ground]. Split an oblique stone
// on the sector edge *before* querying heights. The two owners meet on the
// common grade sample even when the ground beyond the grid is unbanked.
function trim(points,k,limit,sign){
  const result=[]
  let a=points.at(-1),d=(a[k]-limit)*sign
  for(const b of points){
    const e=(b[k]-limit)*sign
    if(d*e<0)result.push(a.map((x,i)=>i===k?limit:mix(x,b[i],d/(d-e))))
    if(e>=0)result.push(b)
    a=b;d=e
  }
  return result
}

function stone(tile,ps,colour){
  const box=tile.box,m=tile.base
  for(let k=0;k<2;k++){
    if(ps.some(p=>p[k]<box[k]))ps=trim(ps,k,box[k],1)
    if(ps.length<3||ps.every(p=>p[k]>=box[k+2]))return
    if(ps.some(p=>p[k]>box[k+2]))ps=trim(ps,k,box[k+2],-1)
    if(ps.length<3)return
  }
  const vertices=ps.map(p=>at(p,tile.h(p)+p[2]))
  const n=faceNormal(vertices[0],vertices[1],vertices[2]),first=m.n
  // Dressed stone uses a world-space grain. Shade the damp lip and the
  // soil contact on the very same face, without a second layer of decals.
  for(let i=0;i<vertices.length;i++){
    m.vertex(vertices[i],n,0,0,T.dressedStone,scale(colour,ps[i][3]))
    if(i>=2)m.indices.push(first,first+i-1,first+i)
  }
}

const flags=[0x6c655a,0x5c594f,0x626057,0x666156,0x716a5c,0x5e5b53,0x655f56]
function stoneWalk(tile,{q,seed,side,u,out,pitch,depth,room},run,{back,first,last,taperA,taperB}){
  const course=.17+(depth-.17)*(.446+roll(seed,13)*.1)
  const rise=i=>{
    if(!i)return taperA?.012:first&&run[0].walk===2?.061:.024
    if(i===run.length)return taperB?.012:last&&run.at(-1).walk===2?.061:.024
    if(run[i].walk===1||run[i-1].walk===1)return .024
    if(i===1&&taperA||i===run.length-1&&taperB)return .037
    return .055+.014*roll(seed,run[i].j+71)
  }
  for(let i=0;i<run.length;i++){
    const {j}=run[i],start=j*pitch,end=(j+1)*pitch
    const corners=[q(start,-.024),q(end,-.024),q(end,depth),q(start,depth)]
    if(!hits(bounds(corners),tile.box))continue
    const r=random(gridHash(seed,j,31)),lo=rise(i),hi=rise(i+1)
    const a=back(i),b=back(i+1)
    const broad=noise(seed,j*.21,4)
    const colour=(idx,row)=>scale(flags[gridHash(seed,idx,row)%flags.length],.967+.11*broad)
    const pt=(t,z,h,tint)=>{
      const offset=z<=.17?z:mix(.17,mix(a,b,t),(z-.17)/(depth-.17))
      return [...q((j+t)*pitch,offset),h<0?h:mix(lo,hi,t)*h,tint]
    }
    function face(a,b,c,d,tone){
      stone(tile,side===1?[a,b,c,d]:[d,c,b,a],tone)
    }
    function strip(x,y,z,w,h,k,c,l=1,m=1){
      face(pt(x,z,h,l),pt(x,w,k,m),pt(y,w,k,m),pt(y,z,h,l),c)
    }

    // The slabs butt together. Previously the gaps showed bright ground
    // and red private drives in a dotted line right down the high street.
    // Share the stagger station across the courses, including on a bank
    // where the midpoint can sit above the line connecting the ends.
    const kerb=scale(colour(j,1),1.071),inner=colour(j,2),split=r(.31,.69)
    const weather=.67+r(0,.16)
    for(const second of [false,true]){
      const x=second?split:0,y=second?1:split,outer=colour(second?j:j-1,3)
      strip(x,y,-.024,-.024,-.079,.68,kerb,.44,.7)
      strip(x,y,-.024,.022,.68,1,kerb,.84,1.02)
      strip(x,y,.022,.17,1,1,kerb,1.02,.91)
      strip(x,y,.17,course,1,1.04,inner,.88,1.02)
      strip(x,y,course,depth,1.04,1.09,outer,.99,weather)
      strip(x,y,depth,depth,1.09,-.088,outer,weather,.43)
    }
    if(!i||i===run.length-1){
      // Two meeting walks share their top edge. Recess those hidden
      // cheeks a few millimetres, and seal the exposed ends on dry soil.
      const t=i?(last?1-.007/pitch:1):(first?.007/pitch:0)
      face(pt(t,-.024,-.079,.4),pt(t,-.024,.68,.72),pt(t,depth,1.09,.78),pt(t,depth,-.088,.4),inner)
    }

    // The grating sits at the kerb, outside the painted walk. Prefer
    // full-height runs over gate openings, steps and the ends of runs.
    const drain=q((start+end)*.5,-.235)
    if((seed+j)%23===0&&Math.min(lo,hi)>.05&&tile.owns(drain)){
      const n=tile.near
      n.drape(tile,drain,u,.013,.69,.405,0x574f46,T.slab)
      n.drape(tile,drain,u,.021,.613,.346,0x504e44,T.drain)
      if(r()<.56)n.drape(tile,add(drain,u,.43),u,.023,.68,.283,0x766039,T.litter)
    }
    const edge=q((start+end)*.5,(a+b)*.5+.08)
    if(r()<(a===depth&&b===depth?.17:.76)&&tile.owns(edge)&&run[i].walk===2&&room(edge,.27)===2){
      const sprig=add(edge,out,.047)
      tile.near.panel(sprig,u,tile.h(sprig)-.024,r(.23,.49),r(.13,.22),0x667637,T.weeds)
    }
  }
}

export function villageVerge(tile,f,a,b,u,v,s,e,len,k){
  if(len<.33)return
  laneEdges(tile,f,a,b,u,v,s,e,len,k,(edge,run,paved)=>{
    wornEdge(tile,edge,run,paved)
    if(paved)stoneWalk(tile,edge,run,paved)
    else grassBank(tile,edge,run)
  })
}
