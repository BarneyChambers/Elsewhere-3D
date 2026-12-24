import {basis,normal} from './geo.js'
import {item} from './interior-space.js'
import {fitKitchen} from './interior-services.js'
import {reverse} from './workplace-space.js'
import {shireHearth} from './shire-interiors-hearth.js'

// Prep is either in a separate kitchen with a clear pass back to the
// shop or built along a wall. Keep both taps and rings usable by the player.
function prep(s,anchor,closed){
  const {room,available}=s
  if(closed&&available>89){
    const kitchen=s.suite('prep',anchor,4.836,3.862,(q,u,v,w,d,cuts)=>{
      const unit=item('kitchen',q(-.57,-1.381),u,3.382,.746,.904,
        {zone:'prep',windows:cuts.map(([a,b,y])=>[a+.57,b+.57,y])})
      fitKitchen(unit,room.brief)
      const bench=item('bench',q(-.872,1.265),reverse(u),2.487,.82,.805,{zone:'prep'})
      const result=[unit,bench]
      if(!cuts.some(([a,b])=>a<2.288&&b>1.351))
        result.push(item('fridge',q(1.812,-1.377),u,.83,.76,1.88))
      return result
    },'tile')
    if(kitchen)return kitchen
  }
  const options={zone:'prep',clearHeight:.895}
  // A mobile run has no wall on which to hang cabinets or a hood.
  const cook=s.wall('kitchen',anchor,'prep',options)||
    s.wall('kitchen',anchor,'prep',options,[2.68,.706,.904])||
    s.near('kitchen',s.point(.5,.783),reverse(s.front),'prep',options,[2.68,.706,.904])||
    s.island('kitchen',anchor,'prep',options,[2.68,.706,.904])
  return cook||s.fit('kitchenette',anchor,'prep',options)||
    s.fit('sinkUnit',anchor,'prep',options,[1.116,.585,.901])
}

function dining(s,small){
  const {variant,point,available,front,side}=s
  const chairs=small?2:4
  const w=small?1.113:1.717,d=1.731
  const params={group:'dining',chairs,trestle:variant===2}
  const n=s.rows({w,d,pitch:1.174,gap:1.184,start:.104,end:.794,across:variant===1,limit:small?19:16},
    (p,u)=>s.place('dining',p,u,'seating',params,[w,d,.805]))
  if(!n)s.near('dining',point(.5,.443),front,'seating',params,[w,d,.805])
  if(small||variant===2){
    const seat=s.wall('couch',point(1-side,.232),'seating')||s.wall('armchair',point(1-side,0),'seating')
    if(seat){
      const q=basis(seat.p,seat.u)
      s.place('coffeeTable',q(0,1.596),seat.u,null,{},[1.077,.569,.457])
      if(available>74)s.place('armchair',q(0,3.216),reverse(seat.u),'seating')
    }
  }
}

function bar(s,entry){
  if(!entry||entry.type!=='counter')return
  const q=basis(entry.p,entry.u)
  // A short return, taps on the long run and a line of stools. Each
  // stool has its own collision rectangle and facing for seating.
  for(const hand of [1,-1]){
    const u=normal(entry.u).map(x=>-hand*x)
    if(s.place('counter',q(hand*(entry.w/2-.382),-1.52),u,'bar',
      {bar:true,service:true,return:true},[2.087,.765,entry.h]))break
  }
  for(const x of [-.754,0,.754])
    s.place('barstool',q(x,1.672),reverse(entry.u),'seating',{seat:.713})
}

export function foodPlan(s){
  const {trade,variant,side,point,available}=s
  const {kind}=trade,bakery=kind==='bakery',butcher=kind==='butcher',pub=kind==='pub'
  const shop=bakery||butcher,cafe=kind==='coffee'
  trade.system=(shop?['open bakehouse','back kitchen','counter service']:
    pub?['taproom','snug','public bar']:['open kitchen','cross aisle','banquettes'])[variant]
  if(butcher)trade.system=['cutting floor','cold room','meat counter'][variant]
  trade.warm=!butcher
  const entry=s.receive(shop||cafe?'displayCase':'counter',pub?'bar':'service',{bar:pub})
  const anchor=point(variant===2?.5:side,1)
  const unit=prep(s,anchor,variant===1||shop&&variant===2)
  if(!s.pieces.some(f=>f.type==='bench')&&(shop||available>103)){
    const q=unit&&basis(unit.p,unit.u)
    if(!q||!s.place('bench',q(0,2.113),reverse(unit.u),'prep',{zone:'prep'}))
      s.fit('bench',point(side,.714),'prep',{zone:'prep'})
  }
  if(pub)bar(s,entry)
  if(!s.pieces.some(f=>f.type==='fridge'))
    s.fit('fridge',point(1-side,.931),'cold storage')
  if(!s.pieces.some(f=>f.type==='bench')||!shop)s.counterTable(point(side,.31))
  if(pub&&s.room.shire&&s.room.flueTargets)shireHearth(s)
  if(!shop||bakery&&variant===0)dining(s,cafe||bakery)
  if(shop){
    // Merchandising is lower than the rear storage. Only leave a counter
    // where the customer can approach the front of the glass.
    s.rows({w:1.94,d:.818,across:variant===2,gap:.156,pitch:1.532,start:.317,end:.666,limit:5},
      (p,u)=>s.place('displayCase',p,reverse(u),'display'))
    s.series(Math.min(5,Math.floor(available/38)),i=>
      s.wall(butcher?'fridge':'rack',point(i%2,.77),'storage'))
    if(!s.pieces.some(f=>f.type==='table'))s.counterTable(point(1-side,.18))
  }else{
    s.wall('armchair',point(1-side,.175),'seating')
    s.wall('cabinet',point(side,.71),'service')
  }
  if(available>74){
    s.wall('shelf',point(side,1),'supplies')
    s.wall('plant',point(1-side,.12),null,{daylight:4})
    if(trade.warm)s.wall('lamp',point(1-side,.271))
  }
  return entry
}
