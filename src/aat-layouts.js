import {add,centroid,dir,dot,normal,segDist2,sub} from './geo.js'

// The shell is already fixed. Move activity targets, never furniture
// directly. The normal wall, doorway, walking and service checks still
// decide which exact position is usable, on both floors.
export function orientHome(room,g,plan){
  const {front,into,x,z,width,depth,hand}=g
  const relative=p=>{
    const d=sub(p,room.door),a=(dot(d,front)-x)/width
    return [hand===1?a:1-a,(dot(d,into)-z)/depth]
  }
  switch(room.fabricPlan){
    case 'addition': {
      const rear=room.p.map(relative).filter(p=>p[1]>.98)
      if(!rear.length)return plan
      const wing=rear.reduce((sum,p)=>sum+p[0],0)/rear.length
      const service=wing>.5?.094:.906
      return {...plan,bed:[wing,.96],wash:[service,.46],cook:[service,.133],living:[wing,.21]}
    }
    case 'court': {
      const returns=room.p.map(relative).filter(p=>p[1]>.18&&p[1]<.89)
      const court=returns.length?Math.min(...returns.map(p=>p[1])):.61
      return {...plan,bed:[.121,.915],cook:[.89,.17],wash:[.131,.29],living:[.52,court-.091],
        second:plan.second&&[.87,.933]}
    }
    case 'ring': {
      const court=room.holes?.[0]?.map(relative)
      if(!court?.length)return plan
      const edge=Math.min(...court.map(p=>p[1]))
      return {...plan,bed:[.5,.941],cook:[.91,.232],wash:[.91,.68],living:[.49,edge*.68]}
    }
    case 'cross':
      return {...plan,bed:[.51,.954],living:[.111,.371],wash:[.917,.463],cook:[.903,.122]}
    case 'bay':
      return {...plan,bed:[.85,.891],living:[.21,.212],cook:[.108,.69],wash:[.124,.882]}
    case 'radial':
      return {...plan,bed:[.21,.867],living:[.05,.39],cook:[.931,.503],wash:[.728,.901]}
    case 'hall':
      return {...plan,cook:[.077,.42],wash:[.079,.921],bed:[.907,.91],living:[.87,.347]}
    default:return plan
  }
}

// In a circular dwelling the wall facets are often shorter than a bed.
// Fit longer objects across several facets on a chord of the inscribed
// circle. Try positions on either side of the requested azimuth first.
export function chordPlacement(room,place){
  const centre=centroid(room.p)
  const radius2=Math.min(...room.p.map((p,i)=>segDist2(centre,p,room.p[(i+1)%room.p.length])))
  return (type,goal,size)=>{
    const [w,d]=size,half=w*.5+.109
    if(half*half>=radius2)return
    const reach=Math.sqrt(radius2-half*half)-d*.5-.131
    if(reach<.31)return
    const delta=sub(goal,centre),angle=Math.atan2(delta[1],delta[0])
    for(let i=0;i<24;i++){
      const k=i%2?(i+1)/2:-i/2
      const radial=dir(angle+k*Math.PI/12)
      const piece=place(type,add(centre,radial,reach),normal(radial),size)
      if(piece)return piece
    }
  }
}
