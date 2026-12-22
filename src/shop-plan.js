import {marketSizes} from './venues/market-fixtures.js'
import {basis} from './geo.js'
import {item} from './interior-space.js'
import {reverse} from './workplace-space.js'

function changing(s,anchor){
  const seat=(q,u)=>[
    item('armchair',q(-.646,-.424),u,.77,.743,.91,{seat:.437}),
    item('wardrobe',q(.575,-.598),u,1.042,.512,1.947,{mirror:true})
  ]
  return s.available>49&&s.suite('fitting',anchor,2.71,2.574,seat,'stud')||
    s.fit('wardrobe',anchor,'fitting',{mirror:true})
}

function salon(s){
  const {variant,point,side,available}=s
  const options={mirror:true,clearHeight:2.076}
  const n=Math.min(9,Math.max(1,Math.floor(available/25)))
  // Full mirrors have their own shallow worktops. They can be paired on
  // the room spine where a glazed shopfront leaves no wall to work on.
  const chair=[1.42,1.613,2.082]
  if(variant!==0&&available>80)s.rows({w:1.461,d:1.699,across:variant===2,start:.37,end:.796,
    gap:.777,pitch:1.51,limit:Math.min(6,n)},(p,u,i,j)=>s.place('barber',p,j%2?u:reverse(u),'styling',options,chair))
  s.series(n-s.pieces.filter(f=>f.type==='barber').length,i=>
    s.fit('barber',point(i%2,.622+.22*(i%3)),'styling',options,chair))
  s.wall('washbasin',point(side,.93),'washing',{compact:true,clearHeight:1.998})
  s.wall('cabinet',point(side,.83),'linen')
  s.wall('couch',point(1-side,.173),'waiting')
}

const layouts={
  grocery:['cross aisles','produce islands','long aisles'],
  clothes:['runway','perimeter rails','tailoring'],
  salon:['window waiting','tandem mirrors','styling islands'],
  florist:['potting benches','nursery','cut flowers'],
  gift:['gallery','islands','showroom']
}

export function shopPlan(s){
  const {trade,variant,point,side,available,front}=s
  const {kind}=trade
  trade.system=layouts[kind][variant]
  trade.warm=kind==='gift'||kind==='florist'||kind==='clothes'
  // A very small florist wraps orders at the same bench used for sales.
  const wrapping=kind==='florist'&&available<51
  const entry=s.receive(kind==='gift'?'displayCase':kind==='salon'?'counter':wrapping?'bench':'till','service')
  const rear=point(side,1)
  if(kind==='grocery'){
    s.fit('market',rear,'stock',{zone:'stock'})||
      s.fit('market',rear,'stock',{zone:'stock'},[1.563,.757,1.517])
    s.fit('fridge',point(1-side,1),'cold storage')
    s.counterTable(point(side,.273))
    if(s.room.venue==='supermarket'&&!s.room.level){
      // Leave the usual till and a clear route to the door. Fit the
      // conveyor first so stock rows can start beyond the checkout.
      for(const x of [.21,.79])if(s.place('table',point(x,.344),reverse(front),'service',
        {machine:'supermarket'},marketSizes.supermarket,.497))break
    }
    const fruit=variant===1||s.room.business==='greengrocer'
    const options={produce:fruit}
    s.rows({w:2.043,d:.824,across:variant!==0,pitch:1.51,gap:.155,limit:18,start:.213,end:.848},
      (p,u,i,j)=>s.place('market',p,j%2?u:reverse(u),'stock',fruit&&j%2?{}:options))
    s.series(Math.min(5,Math.floor(available/48)),i=>s.wall(i%2?'rack':'market',point(i%2,.664),'stock'))
    if(available>115)s.fit('pallet',point(1-side,.867),'receiving')
  }else if(kind==='clothes'){
    changing(s,rear)
    if(available>148)changing(s,point(1-side,.88))
    s.fit('clothing',point(1-side,.56),'display')
    s.counterTable(point(side,.37),'alterations')
    s.rows({w:1.732,d:.797,across:variant===0,pitch:1.565,gap:.455,start:.311,end:.792,limit:12},
      (p,u,i,j)=>s.place('clothing',p,j%2?u:reverse(u),'display'))
    s.wall('armchair',point(1-side,0),'waiting')
    if(variant===2||s.room.business==='tailor')s.fit('desk',rear,'alterations',{activity:'textiles'})
    s.wall('shelf',point(1-side,.894),'stock')
  }else if(kind==='salon'){
    salon(s)
    s.counterTable(point(side,.34),'supplies')
    s.wall('shelf',point(side,.93),'stock')
  }else if(kind==='florist'){
    s.fit('bench',rear,'potting')||s.fit('bench',rear,'potting',{},[1.353,.662,.805])
    s.fit('plant',point(1-side,.12),'garden',{daylight:4},[.938,.918,1.396])||
      s.fit('plant',point(1-side,.42),'garden',{daylight:3},[.478,.491,.771])
    s.wall('washbasin',point(side,.86),'washing',{compact:true})
    s.rows({w:1.83,d:.93,pitch:1.51,across:variant===1,start:.256,end:.82,limit:11},
      (p,u,i,j)=>s.place((i+j)%3===1?'plant':'planter',p,u,'garden',{flowers:variant!==1},
        (i+j)%3===1?[.727,.713,1.34]:[1.782,.892,.874]))
    s.series(Math.min(7,Math.floor(available/32)),i=>
      s.wall(i%2?'plant':'rack',point(i%2,(i+.25)/8),'garden',{daylight:3}))
    s.counterTable(point(1-side,.247))
  }else{
    s.fit('shelf',rear,'display')
    s.counterTable(point(side,.316))
    s.rows({w:1.952,d:.816,across:variant===1,start:.233,end:.81,limit:9},
      (p,u,i,j)=>s.place('displayCase',p,j%2?u:reverse(u),'display'))
    s.series(Math.min(8,1+Math.floor(available/27)),i=>
      s.wall(i%3?'shelf':'bookcase',point(i%2,.721),'stock'))
    if(available>118)s.near('couch',point(1-side,.184),front,'waiting')
  }
  if(available>66){
    s.wall('plant',point(1-side,.121),null,{daylight:4})
    s.wall('cabinet',rear,'storage')
    if(entry&&kind==='gift'){
      const q=basis(entry.p,entry.u)
      s.place('displayCase',q(0,-2.117),entry.u,'display')
    }
  }
  return entry
}
