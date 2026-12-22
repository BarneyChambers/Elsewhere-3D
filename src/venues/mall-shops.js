import {add,at,basis,normal,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {suspendTrack} from '../gallery.js'
import {fixtureFrame} from './community-rooms.js'

const iron=0x333c43,cream=0xe6ddc3,brass=0xc69852,oak=0x8a5239
const colours=[0xb45247,0x457d68,0x965f7a,0xc8873b,0x426898,0x8a963d]
const uses=[
  ['Pastry stall','food','bakery'],['Flower stand','garden','florist'],
  ['Bag shop','clothes','clothes'],['Book stall','library','books'],
  ['Radio shop','parts','electronics'],['Fruit stand','food','grocery']
]
export const mallSizes={mallKiosk:[4.197,1.552,2.563],mallPool:[4.186,2.749,1.988],palmTub:[1.747,1.748,2.548]}

// Orient each shop towards the public aisle, including on the return
// walls of the upper deck. Every successful counter has its own stock.
export function mallRoom(room,place){
  let n=0
  for(const {u,a,inward,len} of room.walls){
    const across=[inward[1],-inward[0]],count=Math.min(4,Math.floor((len-3.7)/4.55))
    const start=add(a,inward,.964)
    for(let i=0;i<count;i++){
      const p=add(start,u,1.85+(i+.5)*(len-3.7)/count)
      const stall=place('mallKiosk',p,across)
      if(stall)stall.vendor=(n+++(room.level?3:0))%uses.length
    }
  }
  const q=basis(room.center,room.u)
  if(!room.level){
    for(const z of [3.227,-3.227,4.73]){
      if(place('mallPool',q(0,z),room.u))break
    }
    for(const s of [-1,1]){
      const u=normal(room.u).map(t=>s*t)
      place('bench',q(s*4.294,.08),u)
      for(const z of [-3.419,3.419])place('palmTub',q(s*4.35,z),u)
    }
  }
  if(room.gallery&&!room.gallery.deck){
    room.luminaires=[]
    suspendTrack(room,room.gallery)
  }
}

export function shopStock(tile,room,piece,key){
  const [name,kind,place]=uses[piece.vendor]
  const p=add(piece.p,normal(piece.u),.768),counter=!room.level
  if(counter)room.counter=true
  tile.loot(key,p,room.y+1.017,kind,name,room.id,{place,counter,fitting:'rack'})
}

export function mallKiosk(m,f,y,visited,coarse){
  const {box,post,bar,q,u}=fixtureFrame(m,f,y)
  const {vendor}=f,trim=colours[vendor]
  box(0,-.704,0,4.157,.129,2.505,iron,T.seam)
  for(const s of [-1,1]){
    box(s*2,0,0,.179,1.541,2.467,trim,T.enamel)
    if(!coarse)box(s*2,.746,0,.066,.047,2.504,brass,T.brass)
  }
  box(0,0,2.263,4.183,1.535,.283,trim,T.enamel)
  box(0,.679,2.241,3.795,.131,.066,0xffefdb,T.light)
  box(0,.482,.012,3.844,.489,.846,trim,T.seam)
  box(0,.46,.844,3.881,.588,.089,cream,T.terrazzo)
  if(coarse){
    // Keep the striped fascia and stock visible through the shopfront.
    for(let i=0;i<13;i++)m.panel(q((i-6)*.289,.772),u,y+2.117,.29,.162,i%2?cream:trim,T.awning)
    for(const h of [.947,1.558])m.panel(q(0,-.117),u,y+h,3.823,.073,oak,T.wood)
  }else{
    box(0,.736,.163,3.636,.038,.034,brass,T.brass)
    for(const h of [.947,1.558])box(0,-.364,h,3.823,.493,.073,oak,T.wood)
    for(let i=0;i<13;i++)box((i-6)*.289,.697,2.117,.29,.15,.162,i%2?cream:trim,T.awning)
  }
  if(visited===2)return
  const rows=visited?[0]:[0,1]
  for(const j of rows)for(let i=0;i<5;i++){
    const x=(i-2)*.713,h=1.02+.611*j,c=colours[(i+j*2)%6]
    if(coarse){
      const colour=vendor===0?0xbc935a:vendor===4?0x7b8490:c
      m.panel(q(x,-.119),u,y+h,.448,.326,colour,T.solid)
    }else if(vendor===0){
      post(x,-.342,h,.202,.211,i%2?0xbc935a:0x9f5e45,T.slab,.192,8)
      post(x,-.342,h+.203,.204,.053,cream,T.porcelain,.2,8)
      post(x,-.342,h+.255,.055,.047,0xb63422,T.enamel)
    }else if(vendor===1){
      post(x,-.348,h,.116,.217,0xc27953,T.clay,.145,7)
      for(const s of [-1,0,1]){
        bar(x,-.35,h+.176,x+s*.147,-.29,h+.461,.019,0x5a813b)
        post(x+s*.147,-.29,h+.431,.087,.083,s?c:cream,T.leaf,.071,6)
      }
    }else if(vendor===2){
      box(x,-.349,h,.421,.227,.289,c,T.cloth)
      for(const s of [-1,1])box(x+s*.102,-.348,h+.284,.037,.066,.111,oak,T.wood)
      box(x,-.348,h+.39,.236,.066,.037,oak,T.wood)
      box(x,-.22,h+.162,.078,.031,.069,brass,T.brass)
    }else if(vendor===3){
      for(let b=0;b<5;b++){
        const h1=.274+.047*((i+b*2)%5)
        box(x+(b-2)*.121,-.35,h,.112,.288,h1,colours[(i+b+j)%6],T.cloth)
      }
    }else if(vendor===4){
      box(x,-.349,h,.52,.257,.335,0x7b8490,T.metal)
      box(x-.08,-.206,h+.046,.251,.049,.239,iron,T.louver)
      box(x+.126,-.205,h+.198,.118,.052,.086,0x84bfbc,T.screen)
      bar(x+.158,-.347,h+.332,x+.231,-.347,h+.511,.013,iron)
    }else{
      box(x,-.33,h,.542,.347,.147,oak,T.boards)
      for(let a=-1;a<=1;a++)post(x+a*.139,-.299,h+.151,.086,.142,i%2?0xec9d29:0xa7b64f,T.leaf,.061,7)
    }
  }
  if(!coarse){
    box(1.41,.441,.94,.426,.342,.169,iron,T.metal)
    box(1.41,.344,1.116,.427,.106,.183,iron,T.metal)
    box(1.41,.401,1.151,.303,.016,.121,0x84bfbc,T.screen)
  }
}

export function mallFeature(m,f,y){
  const {post,bar,box}=fixtureFrame(m,f,y)
  if(f.type==='palmTub'){
    const leaves=m.coarse?6:10
    post(0,0,0,.416,.641,0xb9704a,T.clay,.548,leaves)
    post(0,0,.527,.584,.149,cream,T.azulejo,.587,leaves)
    post(0,0,.673,.518,.023,0x553d2e,T.slab,.516,leaves)
    post(0,0,.684,.133,1.217,0x93643d,T.bark,.094,8)
    for(let i=0;i<leaves;i++){
      const a=i*TAU/leaves,x=Math.cos(a),z=Math.sin(a),h=i%2?2.069:2.387
      const c=i%2?0x457749:0x76934d
      bar(0,0,1.845,x*.463,z*.46,h,.122,c,T.leaf)
      bar(x*.461,z*.46,h,x*.79,z*.79,h-.21,.094,c,T.leaf)
    }
    return
  }
  const blue=0x7fb8c3,green=0x336d74
  const sides=m.coarse?7:14,jets=m.coarse?4:8
  box(0,0,0,4.136,2.698,.462,green,T.azulejo)
  box(0,0,.449,4.165,2.734,.127,cream,T.terrazzo)
  box(0,0,.578,3.838,2.408,.036,blue,T.pool)
  for(const x of [-1.268,0,1.268]){
    const h=x?1.072:1.531
    post(x,0,.587,.254,h-.513,brass,T.brass,.159,12)
    post(x,0,h-.14,.179,.157,green,T.azulejo,.549,sides)
    post(x,0,h,.57,.071,cream,T.porcelain,.574,sides)
    post(x,0,h+.073,.483,.019,blue,T.pool,.484,sides)
    post(x,0,h+.105,.034,.288,blue,T.fall,.084,7)
    for(let i=0;i<jets;i++){
      const a=i*TAU/jets,X=Math.cos(a),Z=Math.sin(a)
      bar(x+.47*X,.473*Z,h+.092,x+.621*X,.621*Z,h+.074,.043,blue,T.fall)
      bar(x+.621*X,.621*Z,h+.074,x+.644*X,.644*Z,.606,.038,blue,T.fall)
    }
  }
}

// Match the inlaid floor border and the pendant lamps to the physical
// opening. The top of each chain anchors to the ceiling above the deck.
export function mallFloor(m,room){
  const bay=room.gallery
  if(!bay||bay.deck)return
  const {w,d,u,p}=bay,q=basis(p,u),v=normal(u),y=room.y
  m.flat(p,u,y+.008,w,d,0xcbc3a7,T.terrazzo)
  for(const s of [-1,1]){
    m.flat(q(s*w*.486,0),v,y+.012,d,.112,brass,T.brass)
    m.flat(q(0,s*d*.486),u,y+.012,w,.112,brass,T.brass)
  }
  const top=y+room.stairs.rise+room.stairs.ceiling
  for(const i of [-2,-1,0,1,2]){
    const c=colours[i+2],a=q(i*w*.176,d*.19),h=y+2.678+.224*Math.abs(i)
    m.beam(at(a,h+.64),at(a,top),.026,iron,T.metal,5)
    m.pole(a,h,.307,.234,c,T.cloth,8,.393)
    m.pole(a,h+.289,.322,.389,c,T.cloth,8,.191)
    m.pole(a,h+.262,.073,.404,0xffdd91,T.light,8)
    m.pole(a,h+.596,.106,.208,brass,T.brass,8)
    m.pole(a,h-.067,.088,.234,0xffdd91,T.light,8)
  }
}
