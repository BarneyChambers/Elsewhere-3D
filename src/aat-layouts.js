import {add,centroid,dir,dot,normal,segDist2,sub} from './geo.js'

// Express the quiet side in the street frame even on upper floors.
// An extension or cross wing has its own rear centre. In a ring house
// prefer the far perimeter, keeping the open court for daytime uses.
export function orientHome(site,side,r){
  const {room,origin,front,into,point}=site
  const sleep=point(side,r(.83,1))
  if(room.fabricPlan==='ring')return point(r(.22,.78),1)
  if(room.fabricPlan!=='addition'&&room.fabricPlan!=='cross')return sleep
  const away=room.p.map(p=>({p,z:dot(sub(p,origin),into)}))
  const last=Math.max(...away.map(a=>a.z))
  const back=away.filter(a=>a.z>last-.12)
  const tip=back.reduce((n,a)=>n+dot(sub(a.p,origin),front),0)/back.length
  return add(add(origin,into,last),front,tip)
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
