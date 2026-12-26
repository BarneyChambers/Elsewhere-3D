import {add,basis,heading,hash,random} from './geo.js'

// Use the established gathering identity for casualties and saved wounds.
// The highest value room is guarded from inside and from its outer apron.
// Other posts have distinct silhouettes visible from the joining lanes.
const duties={
  bunker:[60,48],hangar:[49,55],shelter:[41,54],triage:[50,58],
  control:[46,56],signals:[47,48],motor:[55,48],freight:[57,49],landing:[51,45]
}
export function garrisonGroup(d){
  const {id:site,name,lots,kind}=d.garrison
  const id='group/'+d.key,spots=[],r=random(hash(id,d.seed))
  const post=(p,preset,u)=>spots.push({id:id+'/'+spots.length,p,preset,angle:heading(u)})
  for(const {p,type,u,index} of lots){
    const q=basis(p,u),[inside,outside]=duties[type]
    const guard={bunker:[0,1],control:[0,.4],signals:[0,.4],hangar:[0,1]}[type]
    post(guard?q(...guard):q(0,10.5),inside,u)
    // One bomb-disposal guard screens the paired triage tents.
    const escort=type==='triage'&&index===0?49:outside
    post(q(r()<.5?-4.5:4.5,16.5),escort,u)
  }
  // A full guard detail for HQ, smaller screens on the outlying posts.
  if(kind==='command')post(add(d.origin,[3,-5]),45,[1,0])
  return {p:d.origin,id,name,spots,site}
}
