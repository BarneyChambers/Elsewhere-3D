import {basis,normal} from './geo.js'
import {item} from './interior-space.js'
import {reverse} from './workplace-space.js'

const couch=[2.129,.859,.696],basin=[1.12,.61,.903]
const waiting=[2.013,.716,.874]

// A consulting suite is close to the 16 m² patient contact space in
// HBN 11-01. Its whole outside rectangle is reserved as one decision.
// A rejected suite cannot leave a curtain, desk or sink in the next one.
function consulting(s,anchor,index){
  const {trade,room}=s
  const ward=trade.system==='ward'
  function pieces(q,u){
    const reverseU=reverse(u)
    const patient=item('bed',q(-.786,-1.204),u,...couch,
      {zone:'treatment',clinical:trade.specialty,monitor:ward||trade.modern,number:index})
    const wash=item('washbasin',q(1.168,-1.396),u,...basin,{clinical:true})
    const desk=ward?item('cabinet',q(-1.029,1.371),reverseU,1.352,.642,.98,{clinical:true}):
      item('desk',q(-.824,1.014),reverseU,1.777,1.364,1.347,
        {activity:'office',chair:true,crt:room.brief.fittingsYear<1998})
    return [patient,wash,desk]
  }
  return s.suite('treatment',anchor,4.14,3.91,pieces,'clinical')
}

function openBay(s,anchor,n){
  const {trade}=s
  const patient=s.fit('bed',anchor,'treatment',
    {zone:'treatment',clinical:trade.specialty,monitor:trade.modern,number:n},couch)
  if(!patient)return
  const q=basis(patient.p,patient.u)
  // A tracked curtain is real collision. It is placed only after checking
  // the head and foot of the bed and every previous approach.
  for(const sign of [-1,1]){
    const curtain=s.place('screen',q(sign*1.345,.594),normal(patient.u),null,
      {curtain:true},[1.99,.12,1.923])
    if(curtain)break
  }
  return patient
}

function dispensary(s,aim){
  const {room,point,variant,available,trade}=s
  const size=[1.43,.461,1.938],options={dispensary:trade.specialty}
  if(room.venue==='optician')options.opticalCase=true
  const first=s.fit('shelf',aim,'dispensary',options,size)||
    s.fit('shelf',aim,'dispensary',options,[1.166,.446,1.432])
  if(available<69)return first
  // Short islands and a clear line to the counter in a chemist's shop.
  if(room.business==='pharmacy'||room.business==='optician'){
    s.rows({w:1.514,d:.567,gap:.21,pitch:1.52,start:.43,end:.84,across:variant===1,limit:12},
      (p,u,i,j)=>s.place('shelf',p,j%2?u:reverse(u),null,options,[1.47,.46,1.436]))
  }
  s.series(Math.min(6,Math.floor(available/73)),i=>s.wall('shelf',point(i%2,.742),'dispensary',options,size))
  return first
}

export function medicalPlan(s){
  const {room,trade,variant,side,point,available,front,into}=s
  const {business,level}=room
  const retail=business==='pharmacy'||business==='optician'
  const specialist=business==='veterinary'||business==='dentist'||business==='optician'
  trade.specialty=specialist?business:business==='pharmacy'?'pharmacy':'general'
  trade.system=retail?(level?'dispensary':'chemist'):business==='hospital'&&level?'ward':
    ['consulting','triage','day clinic'][(variant+(level||0))%3]
  const rear=variant===0?.85:variant===1?.12:.51
  const entry=s.receive('counter','reception',{clinical:true})
  let suites=0
  const count=retail?Number(available>110):Math.min(8,Math.max(1,Math.floor(available/(trade.system==='ward'?42:62))))
  if(available>=55&&count){
    const targets=[[rear,1],[1-rear,1],[.5,.995],[1,.68],[0,.68],[1,.44],[0,.44],[side,.19]]
    for(const [x,z] of targets){
      if(suites>=count)break
      if(consulting(s,point(x,z),suites+1))suites++
    }
  }
  if(!retail&&!suites&&openBay(s,point(rear,.923),1))suites++
  if(available>149&&!retail){
    // A second staffed point faces the entrance. Separate collision
    // bodies keep the staff side of the desk accessible too.
    const axis=reverse(front)
    const station=s.near('counter',point(side?.294:.706,.548),axis,'nursing',
      {service:true,station:true,clinical:true},[3.032,.918,1.12],.74)
    if(station){
      const q=basis(station.p,axis)
      s.place('desk',q(0,-1.477),front,'records')
      for(const sign of [1,-1]){
        const dir=sign===1?normal(axis):reverse(normal(axis))
        if(s.place('cabinet',q(sign*1.721,-.612),dir,null,{clinical:true},[1.86,.628,.98]))break
      }
      s.place('plant',q(-1.987,.267),axis,null)
    }
  }
  if(retail)dispensary(s,point(side,.81))
  if(!room.fittings.some(f=>f.type==='washbasin'))
    s.wall('washbasin',point(side,1),'washing',{clinical:true},basin)
  const focus=s.counterTable(point(side?.762:.238,.43),'supplies')
  if(focus)focus.clinical=true
  const seat=point(1-side,.187)
  const facing=variant===1?(side?reverse(into):into):front
  const seats={waiting:true,seat:.444}
  const first=s.near('couch',seat,facing,'waiting',seats,waiting)||
    s.wall('couch',seat,'waiting',seats,waiting)||s.wall('armchair',seat,'waiting',seats,[.773,.709,.84])
  if(first){
    const q=basis(first.p,first.u)
    s.place('coffeeTable',q(0,1.586),first.u,null,{leaflets:true},[1.076,.481,.459])
  }
  if(!retail){
    if(!room.fittings.some(f=>f.type==='desk'))s.fit('desk',point(1-side,.654),'consultation')
    dispensary(s,point(side,.686))
    // A long open ward can share a nursing point between several beds.
    for(let i=0;i<Math.min(5,count-suites);i++){
      if(!openBay(s,point(i%2,.59+.17*(i%3)),suites+1))break
      suites++
    }
  }
  if(available>58){
    s.wall('files',point(side,.29),'records')
    s.wall('plant',seat,null,{daylight:4})
  }
  const n=Math.max(0,Math.min(12,Math.floor(available/(retail?91:46))))
  if(n)s.rows({w:2.052,d:.796,gap:.316,pitch:1.478,start:.122,end:retail?.414:.55,limit:n,across:variant===2},
    (p,u,i,j)=>s.place('couch',p,variant===0||j%2?u:reverse(u),'waiting',seats,waiting))
  // The large hospital blocks have a second set of screened bays.
  // A bed and its curtain each have to pass the aisle and travel checks.
  if(available>370&&business==='hospital'&&room.venue&&!level){
    for(const x of [.363,.637,.214,.786])for(const z of [.38,.58,.78]){
      const patient=s.place('bed',point(x,z),front,'treatment',
        {clinical:trade.specialty,department:room.venue,monitor:true,number:suites+1},couch)
      if(!patient)continue
      suites++
      const q=basis(patient.p,front)
      s.place('screen',q(x>.5?1.421:-1.421,.422),normal(front),null,{curtain:true,department:room.venue},[1.99,.12,1.923])
    }
    const paediatric=room.venue==='children'
    for(const x of [.306,.694])for(const z of [.236,.469,.667]){
      s.place('table',point(x,z),front,paediatric?'waiting':'treatment',
        {careCart:room.venue},paediatric?[1.536,.931,1.337]:[1.126,.82,1.463])
    }
  }
  trade.suites=suites
  if(available>104){
    s.wall('cabinet',point(1-side,.84),'supplies',{clinical:true})
    s.wall('desk',point(side,.56),'records')
    s.wall('plant',point(side,0))
  }
  return entry
}
