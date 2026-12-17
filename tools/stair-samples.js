import {stairCatalog,stairConcepts} from '../Elsewhere/src/stair-concepts.js'
import {STRIDE} from '../src/mesh.js'
import {local,onStair} from '../src/stair-frame.js'
import {add} from '../src/geo.js'
import {studyRoom} from './occupied-study.js'

export function stairPlot(seed){
  const use=['retail','house','apartments','house','industrial','house','house','house'][seed%8]
  const levels=seed%7===1?3:2
  const context=seed%32===3?{lang:'id',heat:.91,wet:.85,wealth:.31,rural:true}:
    seed%32===7?{lang:'en',wealth:.87,year:2003,rural:false}:undefined
  return {use,levels,width:14+(seed%11)*.854,depth:15+(seed%13)*.83,context}
}

import {stairPlans as plans,stairInspection,stairOutline} from './stair-selection.js'

function bounds({room,batches:[{data}]},vertices){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
  for(const i of vertices)for(let j=0;j<3;j++){
    lo[j]=Math.min(lo[j],data[i*STRIDE+j])
    hi[j]=Math.max(hi[j],data[i*STRIDE+j])
  }
  const [x,y,z]=lo.map((v,i)=>(hi[i]+v)/2)
  return {p:add(room.center,[x,z]),y:y-room.y}
}
function approach(study,key,outline){
  const s=study.room.stairs,w=s.half,l=s.length,r=s.run
  const elbow=s.kind==='elbow',wind=s.kind==='wind',fork=s.kind==='fork'
  const lane=elbow?w-s.turn/2:fork||s.kind==='straight'?0:(w+(s.gap||0))/2
  const look=(a,b,h,x,z,y,fov=57)=>({eye:onStair(s,a,b),height:h,target:onStair(s,x,z),focus:y,fov})
  const mid=s.rise*.5,inner=elbow?w-s.turn:0,pitch=s.rise/(s.kind==='straight'?r:2*r)
  if(s.winders&&(key==='winder'||key==='quarterTurn')){
    const a=s.run/s.steps,x=r+s.turn*.34,z=inner+s.turn*.339
    return look(r-3.49*a,lane-.017,mid+1.067,x,z,mid+.072,60)
  }
  if(key==='carriage'){
    const x=l-s.turn*.5
    return look(x-.477,-w+.032,1.476,x+.04,-w+.945,s.rise-.744,56)
  }
  if(['faceString','openString','string'].includes(key))return look(1.04,w+1.24,1.02,1.747,w-.038,1.049,47)
  if(key==='wallString')return look(r*.369,lane-.251,1.36,r*.511,w-.081,mid*.511+.153,42)
  if(['newelBolt','railBolt','newel'].includes(key)){
    const v=fork?s.split:w-.046
    if(key==='railBolt')return look(.461,v-.419,1.633,.663,v,1.42,29)
    return look(-.41,v-.371,1.233,.035,v,1.044,key==='newel'?58:28)
  }
  if(['cap','collar'].includes(key)){
    const y=key==='cap'?1.231:.227
    return look(-.512,-w+.234,y+.127,.029,-w+.045,y,31)
  }
  if(key==='bracket')return look(.79,w-.699,s.rise+.457,.061*r,w-.118,s.rise+.865,35)
  if(key==='landingNewel')return look(r-1.227,lane,mid+.997,r,fork?s.split:inner,mid+.579,48)
  if(key==='apron'){
    const x=l-s.turn*.5
    return look(x-.412,-w+.315,1.79,x+.143,-w+.066,s.rise-.238,55)
  }
  if(key==='drop')return look(r-.463,inner-.723,mid-.29,r,inner,mid-.163,38)
  if(key==='rods')return look(-.337,lane-.016,.841,.422,lane,.315,45)
  if(['nosing','riser','tread','step','flier'].includes(key))return look(-.493,lane+.47,.946,.239,lane,.133,49)
  if(['commode','bullnose'].includes(key))return look(-.605,w+.568,.585,.137,w-.067,.147,46)
  if(key==='spandrel')return look(-1.437,lane-1.237,2.384,.691,-w+.57,s.rise-pitch*.691-.191,48)
  if(wind)return look(-1.61,.681,1.431,w,.031,1.68,64)
  if(plans.has(key))return look(-2.43,lane+.521,1.617,l*.33,lane*.61,1.519,59)
  const center=bounds(study,outline)
  const [x,z]=local(s,center.p)
  if(['niche','pilaster','impost','spandrelWall','voussoir'].includes(key)){
    const p=(w+s.split)*.5
    return look(s.bay-1.811,p-.362,1.39,s.bay,p,center.y,key==='impost'?28:49)
  }
  if(['sconce','wallLamp'].includes(key))
    return look(r-.551,lane,s.rise*.5+1.256,x,z,center.y,31)
  if(['landing','halfpace'].includes(key))
    return look(r-1.665,lane,s.rise*.5+1.277,r+.25,lane*.32,s.rise*.5+.246,52)
  return look(-1.63,lane+.427,1.411,r*.271,lane,.813,56)
}

export function stairStudy(ref,key){
  const trace=stairInspection()
  const study=studyRoom(ref.seed,stairPlot(ref.seed),0,false,trace)
  const outline=stairOutline(trace,key),id=String(stairCatalog[key])
  if(id!==ref.id||!stairConcepts(study.room.stairs).includes(id)||!outline.length)
    throw Error('No installed '+key+' at '+ref.seed)
  study.trace=trace
  study.selected={id,outline,fullRoom:plans.has(key),...approach(study,key,outline)}
  return study
}
