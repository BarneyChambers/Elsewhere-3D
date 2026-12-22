import {basis} from './geo.js'
import {item} from './interior-space.js'
import {bathroom,neighbour} from './room-runs.js'
import {reverse} from './workplace-space.js'

function classroom(s){
  const {point,variant,front,side}=s
  const head=point(variant===1?side:.5,variant===1?.58:.998)
  const sideBoard=variant===1&&s.near('noticeboard',point(side?.867:.133,.53),
    side?s.into:reverse(s.into),'teaching')
  const board=sideBoard||s.wall('noticeboard',head,'teaching')||
    s.near('noticeboard',point(.5,.862),reverse(front),'teaching')||
    s.island('noticeboard',head,'teaching')
  if(!board)return
  const q=basis(board.p,board.u)
  // Desk and board use the same basis. A pupil seated at positive
  // local depth looks back toward the chalk face, even on an angled wall.
  const u=board.u
  s.place('desk',q(1.962,1.135),u,'teaching')
  const gap=variant===2?.203:.678,step=gap+1.277
  for(let row=0,count=0;row<8&&count<32;row++){
    const z=2.812+row*(variant===1?2.69:2.396)
    for(let i=0;i<5&&count<32;i++)for(const sign of [1,-1]){
      if(count===32)break
      const offset=variant===2?Math.floor(i/2)*.842:0
      if(s.place('pupilDesk',q(sign*(1.421+i*step+offset),z),u,'teaching',{school:true}))count++
    }
  }
  if(s.room.venue&&s.available>365){
    let i=0
    for(const x of [.361,.639,.169,.831])for(const z of [.247,.429,.611]){
      s.place('table',point(x,z),front,'teaching',{practical:++i},[2.294,1.172,1.893])
    }
  }
  s.wall('bookcase',point(1-side,.394),'reading')
  s.wall('files',point(side,.792),'records')
}

function library(s){
  const {point,side,variant,available}=s
  s.fit('bookcase',point(side,.895),'reading')
  s.fit('desk',point(1-side,.119),'catalogue')
  s.rows({w:1.317,d:.543,across:variant===1,gap:.178,start:.394,end:.909,pitch:1.49,limit:12},
    (p,u,i,j)=>s.place('bookcase',p,j%2?u:reverse(u),'stacks'))
  s.rows({w:1.775,d:1.833,start:.083,end:variant===1?.651:.462,gap:.96,pitch:1.53,limit:6},
    (p,u)=>s.place('table',p,u,'reading',{chairs:4,reading:true},[1.735,1.766,.805]))
  s.series(Math.min(6,1+Math.floor(available/39)),i=>{
    const chair=s.wall('armchair',point(i%2,.101+.153*i),'reading',{daylight:5})
    if(chair&&i%2===0){
      const q=basis(chair.p,chair.u)
      s.place('lamp',q(.783,0),chair.u,null)
    }
    return chair
  })
}

function pavilion(s){
  const {point,side,variant}=s
  s.fit('wardrobe',point(side,.932),'changing',{lockers:true})
  s.wall('washbasin',point(1-side,.891),'washing',{compact:true})
  s.wall('trunk',point(side,.276),'storage')
  s.rows({w:1.612,d:.79,across:variant===1,gap:.18,pitch:1.516,start:.233,end:.855,limit:20},
    (p,u,i,j)=>j%2?s.place('wardrobe',p,reverse(u),'changing',{lockers:true}):
      s.place('benchSeat',p,u,'changing',{seat:.447},[1.421,.529,.47]))
}

// A drive-up room is let as a unit. Place its wet core before the bed
// and keep the bag, writing desk and minibar on the entrance side.
function motel(s){
  const {trade,point,side,variant,entrance}=s
  trade.system='motor lodge'
  const wash=point(side,.213),sleep=point(1-side,.93)
  if(!bathroom(s,wash))s.fit('washbasin',wash,'washing')
  const bed=s.fit('bed',sleep,'bedroom',{sleep:variant===1?'upholstered':'slatted',head:true,zone:'bedroom'},
    [variant===2?1.797:1.484,2.081,.56])
  if(bed)neighbour(s,bed,'nightstand',[.557,.492,.556],{lamp:true})
  const bag=s.fit('trunk',entrance,'luggage')
  s.fit('desk',point(1-side,.136),'writing',{daylight:3})
  s.wall('wardrobe',point(side,.69),'storage')
  s.wall('fridge',wash,'minibar',{},[.678,.68,1.121])
  s.fit('armchair',point(.5,.885),'reading')
  return bag
}

function hotel(s){
  const {point,variant,available,side}=s
  const mat=s.room.brief.craft==='tatami',twin=variant===2
  function bedroom(q,u){
    const bed={zone:'bedroom',sleep:mat?'futon':'frame',head:true}
    const parts=[item('bed',q(-.881,-.776),u,twin?.983:1.452,2.124,mat?.197:.574,bed)]
    if(twin)parts.push(item('bed',q(.918,-.776),u,.983,2.124,mat?.197:.574,bed))
    const x=twin?0:.521
    parts.push(item('nightstand',q(x,-1.547),u,.544,.456,.564),
      item('wardrobe',q(-1.079,1.634),reverse(u),1.432,.573,2.04))
    if(!twin)parts.push(item('armchair',q(1.451,-1.279),u,.824,.746,.92,{seat:.431}))
    return parts
  }
  const n=Math.min(10,Math.max(1,Math.floor(available/38)))
  let suites=0
  const single=(q,u)=>[
    item('bed',q(-.692,-.738),u,1.206,2.074,mat?.197:.574,
      {zone:'bedroom',sleep:mat?'futon':'frame',head:true}),
    item('nightstand',q(.407,-1.482),u,.544,.456,.564),
    item('wardrobe',q(-.842,1.602),reverse(u),1.147,.526,2.04)
  ]
  for(const [x,z] of [[side,1],[1-side,1],[.5,1],[0,.64],[1,.64],[0,.36],[1,.36],[side,0],[1-side,0],[.5,0]]){
    if(suites>=n||available<45)break
    const wall=mat?'shoji':'stud'
    if(s.suite('bedroom',point(x,z),4.263,4.18,bedroom,wall)||
      s.suite('bedroom',point(x,z),3.216,4.022,single,wall))suites++
  }
  s.trade.suites=suites
  if(!suites)s.fit('bed',point(side,.881),'bedroom',{sleep:'frame',zone:'bedroom'})
  s.wall('trunk',point(1-side,.86),'luggage')
  if(available>85){
    const u=side?s.into:reverse(s.into)
    const seat=s.near('couch',point(side?.638:.362,.479),u,'lobby')||
      s.fit('couch',point(1-side,.24),'lobby')
    if(seat){
      const q=basis(seat.p,seat.u)
      s.place('coffeeTable',q(0,1.674),seat.u,null,{lounge:true},[1.312,.637,.471])
      for(const hand of [-1,1]){
        s.place('armchair',q(hand*.629,3.324),reverse(seat.u),'lobby')
        s.place(hand>0?'lamp':'plant',q(hand*1.427,.056),seat.u,null)
      }
    }
    s.fit('desk',point(side,.264),'concierge')
    s.fit('bookcase',point(1-side,.456),'lobby')
  }else s.wall('couch',point(1-side,.143),'lobby')
  s.wall('lamp',point(1-side,.21))
}

function serviceHall(s){
  const {point,side,variant,trade,available,front}=s
  const station=trade.kind==='transit',bank=trade.kind==='bank'
  if(!station&&available>63)
    s.suite('service',point(side,.91),3.935,3.719,(q,u)=>[
      item('desk',q(-.72,-.771),u,1.831,1.373,1.371,{activity:'office',chair:true,crt:!trade.modern}),
      item('files',q(1.393,-1.311),u,.681,.638,1.381),
      item('armchair',q(-.711,1.174),reverse(u),.84,.754,.91,{seat:.437})
    ],'glass')
  s.fit('desk',point(1-side,.845),'service')
  s.wall('files',point(side,.829),'records')
  if(station)s.fit('noticeboard',point(.5,.975),'timetable',{departures:true})
  if(!station&&available>114)s.rows({w:2.051,d:1.564,across:variant===1,gap:.524,start:.477,end:.891,limit:7},
    (p,u)=>s.place('desk',p,reverse(u),'service'))
  s.fit('couch',point(1-side,.153),'waiting',{public:true})
  if(bank||s.room.business==='post_office'){
    s.series(Math.min(4,Math.floor(available/65)),i=>s.near('counter',point(.167+i*.228,.468),
      reverse(front),'tellers',{service:true,teller:true}))
  }
  s.rows({w:2.125,d:.791,pitch:1.413,across:variant===2,gap:.287,start:.133,
    end:station?.807:.435,limit:station?18:8},(p,u,i,j)=>
    s.place('couch',p,j%2&&variant===0?reverse(u):u,'waiting',{public:true}))
}

const layout={
  school:['chalk rows','side classroom','paired desks'],books:['reading room','cross stacks','study hall'],
  pavilion:['locker banks','team room','changing room'],hotel:['guest rooms','lobby','twin rooms'],
  bank:['teller hall','branch office','bank lobby'],office:['post room','sorting room','post counter'],
  transit:['concourse','departures','waiting room'],civic:['public counter','clerks','registry']
}
export function publicPlan(s){
  const {trade,point,side,available,variant}=s
  const kind=trade.kind
  trade.system=layout[kind][variant]
  trade.warm=kind==='books'||kind==='hotel'
  if(s.room.layout==='motel')return motel(s)
  const entry=s.receive('counter','service',{teller:kind==='bank'||kind==='transit'||kind==='office'})
  s.counterTable(point(1-side,.315),kind==='books'?'reading':'service')
  if(kind==='school')classroom(s)
  else if(kind==='books')library(s)
  else if(kind==='pavilion')pavilion(s)
  else if(kind==='hotel')hotel(s)
  else serviceHall(s)
  if(available>57){
    s.wall('plant',point(1-side,.193),null,{daylight:5})
    s.wall('cabinet',point(side,.921),'storage')
    const records=point(side,.36)
    if(!s.wall('shelf',records,'storage')&&(kind==='civic'||kind==='pavilion'))
      s.fit('shelf',records,'storage',{},[.974,.468,1.873])
  }
  return entry
}
