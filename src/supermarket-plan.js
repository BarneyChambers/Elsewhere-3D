import {add} from './geo.js'
import {marketSizes} from './venues/market-fixtures.js'
import {reverse} from './workplace-space.js'

// The landmark is only one frontage. The same grocery interior also
// serves ordinary supermarket parcels and large unnamed food shops.
export function supermarketFloor({room,ground}){
  return !room.shire&&!room.level&&(room.venue==='supermarket'||!room.venue&&
    (room.business==='supermarket'||ground>=310&&room.business!=='greengrocer'))
}

function coldWall(s){
  const {point,width,depth,front}=s
  const cases=Math.min(9,Math.max(1,Math.floor((width-1.1)/3.2)))
  const pitch=(width-1.1)/cases
  const w=Math.min(4.23,pitch-.132)
  for(let i=0;i<cases;i++){
    const p=point((.55+(i+.5)*pitch)/width,1-.725/depth)
    // Shorten a run beside a stairwell or the working refrigerator.
    for(const span of [w,w-.92]){
      if(span<1.8)break
      if(s.place('market',p,reverse(front),'stock',{market:'chilled',flavour:i},[span,.92,2.24]))break
    }
  }
}

function entrance(s){
  const {into,side,point,depth,front,width}=s
  const belt=marketSizes.supermarket
  const z=Math.min(2.61,depth*.193)/depth
  // Belt travels towards the street. Put produce on the other side of
  // the entrance so the first view down the store stays open.
  const count=Math.max(1,Math.min(6,Math.floor((width/2-2.19)/2.81)))
  for(let i=0;i<count;i++){
    const offset=(2.54+2.81*i)*(side?1:-1)/width
    s.place('table',point(.5+offset,z),reverse(into),'service',{machine:'supermarket'},belt,.45)
    s.place('market',point(.5-offset,z),into,'stock',{market:'produce',flavour:i},[2.52,1.36,1.15],.45)
  }
  for(const sign of [-1,1]){
    const p=add(add(s.e.p,front,sign*1.47),into,.612)
    if(s.place('baskets',p,front,'service',{market:'baskets'},[.664,.514,.858]))break
  }
}

function aisles(s,xs){
  const {depth,into,point}=s
  const start=Math.min(5.69,depth*.36),end=depth-Math.min(3.02,depth*.236)
  const span=end-start,cross=1.87
  // Size the entire grid first. On a very large floor use longer runs
  // between cross aisles instead of stopping part way across the shop.
  const rows=Math.max(1,Math.min(Math.floor(36/xs.length),Math.round((span+cross)/6.47)))
  const pitch=(span+cross)/rows
  const run=Math.min(7.4,pitch-cross)
  for(const [i,x] of xs.entries()){
    let sign=true
    for(let j=0;j<rows;j++){
      const z=start+pitch*(j+.5)-cross*.5
      const options={market:'aisle',aisle:xs.length-i,sign,flavour:i+s.variant+j*2}
      for(const trim of [0,1.98,-1.98]){
        const w=run-Math.abs(trim)
        if(w<2.38)break
        // Preserve the straight edge facing the next cross aisle if the
        // other end runs into stairs, columns or an angled shop wall.
        const p=point(x,(z+trim*.5)/depth)
        if(s.place('market',p,into,'stock',options,[w,1.116,sign?2.42:1.69])){
          sign=false
          break
        }
      }
    }
  }
}

export function supermarketPlan(s){
  const {point,side,width,into}=s
  const lanes=Math.min(14,Math.max(2,Math.floor((width-1.4)/5.7)*2))
  const xs=Array.from({length:lanes},(_,i)=>(i+1)/(lanes+1))
  const entry=s.place('till',point(side?1-1.12/width:1.12/width,.175),side?into:reverse(into),
    'service',{service:true})||s.receive('till','service')
  s.fit('fridge',point(1-side,1),'cold storage')
  coldWall(s)
  entrance(s)
  s.counterTable(point(side,.152))
  aisles(s,xs)
  if(!s.pieces.some(f=>f.type==='market'))s.fit('market',point(side,.74),'stock')
  if(s.available>115)s.wall('pallet',point(1-side,.867),'receiving')
  return entry
}
