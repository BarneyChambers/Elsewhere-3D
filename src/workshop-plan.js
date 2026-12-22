import {fieldSizes} from './venues/field-fittings.js'
import {farmFinishes} from './room-palette.js'
import {basis} from './geo.js'
import {item} from './interior-space.js'
import {reverse} from './workplace-space.js'

const layouts={
  auto:['service bays','parts and repair','repair aisle'],
  hardware:['trade counter','bulk storage','tool benches'],
  electronics:['repair shop','parts desks','service shop'],
  farm:['storehouse','packing line','equipment store'],
  laboratory:['teaching lab','instrument room','lab benches']
}

function workshop(s,anchor){
  const lab=s.trade.kind==='laboratory',zone=lab?'laboratory':'repair'
  const options={zone,lab,tools:!lab,station:lab}
  if(s.variant===1&&s.available>69){
    const first=s.suite(zone,anchor,4.35,3.746,(q,u)=>[
      item('bench',q(-.676,-1.152),u,2.342,.865,.805,options),
      item('desk',q(-.845,1.028),reverse(u),1.77,1.372,1.351,
        {activity:'office',chair:true,crt:!s.trade.modern}),
      item('files',q(1.536,-1.212),u,.681,.638,1.236)
    ],lab?'glass':'steel')
    if(first)return first
  }
  return s.fit('bench',anchor,zone,options)||
    s.fit('bench',anchor,zone,options,[1.396,.733,.805])
}

export function workshopPlan(s){
  const {trade,variant,point,side,available,room}=s
  const {kind}=trade,lab=kind==='laboratory',auto=kind==='auto'
  const farm=kind==='farm',electric=kind==='electronics'
  trade.system=layouts[kind][variant]
  if(farm&&farmFinishes.get(room.venue)?.cold===false)trade.warm=true
  trade.industrial=!electric&&!lab&&!trade.warm
  const entry=s.receive(electric?'displayCase':'counter',lab?'samples':farm?'receiving':'service')
  // Give a specialist station its single machine before filling the
  // remaining bays. The original receiving counter always takes priority.
  const machine=room.venue||room.storageFor
  if(!room.level&&Object.hasOwn(fieldSizes,machine)){
    // A converted store uses the old machine's exact bay. Retain its
    // footprint and fitting order so saved inventory and paths still fit.
    const target=point(.526,.591),size=fieldSizes[machine]
    const options=room.storageFor?{machine,stored:true}:{machine}
    s.near('table',target,s.front,'workshop',options,size)||
      s.fit('table',target,'workshop',options,size)
  }
  if(!farm)workshop(s,point(side,.829))
  else s.fit('bench',point(side,.781),'packing')
  if(auto){
    // Keep the service lane open. The manuals have a storage key that
    // survives conversion from the earlier freestanding model.
    s.fit('bookcase',point(1-side,.497),'manuals')||s.near('bookcase',point(.23,.62),s.front,'manuals')
    s.fit('tyres',point(1-side,.921),'parts',{bike:room.business==='bicycle'})
  }
  if(electric||!farm&&available>65)s.fit('desk',point(1-side,.512),electric?'repair':'records')
  if(lab){
    s.wall('washbasin',point(1-side,.856),'washing',{compact:true})
    s.fit('fridge',point(1-side,.93),'cold storage')
    s.wall('files',point(side,.343),'records')
  }else{
    s.fit(farm?'rack':'industrial',point(side,.95),farm?'storage':'repair')
  }
  const limit=lab?12:electric?10:16
  s.rows({w:2.275,d:.918,across:variant===2,pitch:1.547,gap:.33,start:.23,end:.853,
    aisle:auto?3.645:2.044,limit},(p,axis,i,j,hand,n)=>{
    const u=(i+j)%2?axis:reverse(axis)
    if(auto&&n%4===2)return s.place('tyres',p,u,'parts',{bike:room.business==='bicycle'})
    if(farm)return s.place(j%2?'rack':'pallet',p,u,'storage')
    if(!lab&&(!electric&&(i+j)%3||electric&&j%2))
      return s.place(electric?'shelf':'industrial',p,u,'stock')
    const bench=s.place('bench',p,u,lab?'laboratory':'repair',{tools:!lab,lab,station:true})
    if(bench&&lab){
      const q=basis(p,u)
      s.place('barstool',q(.548,1.689),reverse(u),'teaching',{seat:.627})
    }
    return bench
  })
  s.series(Math.min(8,Math.floor(available/39)),i=>
    s.wall(lab||electric?'rack':i%2?'industrial':'pallet',point(i%2,.331+.153*(i%4)),'stock'))
  if(available>74){
    s.wall('cabinet',point(side,.876),'storage')
    s.counterTable(point(1-side,.32))
    if(auto||electric)s.wall('armchair',point(1-side,0),'waiting')
  }
  return entry
}
