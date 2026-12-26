import {T} from '../mesh.js'
import {fittingFrame} from '../fitting-tools.js'
import {sheaf} from './joinery.js'

const iron=0x343837,metal=0xa6aeab,black=0x211d1c,brick=0x98462e,brass=0xd7a850

// A working electric deck. The empty baking stones never promise a
// free loaf. Each element and its indicator go dark on a power cut.
export function deckOven({box,bar,m,q,u,pt}){
  const {hot,ink=iron,edge=brass,reduced=m.coarse}=m.bakehouse||{}
  const lit=hot?T.light:T.dark,ember=hot?0xff8c3c:0x4c392e
  box(0,0,.017,1.893,1.046,.189,iron,T.treadPlate)
  box(0,-.053,.177,1.893,.913,1.909,brick,T.brick)
  box(0,0,2.039,1.964,1.119,.107,iron,T.ashlar)
  if(m.coarse){
    box(.749,.451,.213,.267,.095,1.792,ink,T.enamel)
    for(const b of [.292,.865,1.438]){
      box(-.133,.453,b,1.474,.116,.439,black,T.dark)
      box(-.133,.521,b+.094,1.374,.025,.049,ember,lit)
    }
    return
  }
  for(const sign of [-1,1]){
    box(sign*.928,.433,.174,.086,.187,1.923,ink,T.enamel)
    box(sign*.942,.532,.211,.032,.018,1.813,edge,T.brass)
    box(sign*.946,-.471,.171,.035,.072,1.88,ink,T.enamel)
    for(const h of [.263,1.948])box(sign*.948,0,h,.038,.97,.059,iron,T.metal)
  }
  for(let i=0;i<3;i++){
    const h=.272+i*.573
    box(-.127,.439,h-.021,1.547,.069,.519,ink,T.enamel)
    box(-.127,.481,h+.054,1.399,.032,.352,black,T.dark)
    box(-.127,.519,h+.032,1.44,.083,.069,metal,T.metal)
    box(-.127,.501,h+.311,1.317,.012,.026,ember,lit)
    box(-.127,.509,h+.103,1.288,.042,.019,hot?0xf2a061:0x7c6551,lit)
    box(.747,.447,h-.022,.264,.114,.525,iron,T.enamel)
    box(.745,.517,h+.047,.131,.018,.044,hot?0xf19039:0x584d40,lit)
    if(reduced)continue
    // Heat-darkened stone, a copper door pull and a central thermometer.
    for(const x of [-.787,.533]){
      box(x,.511,h+.327,.047,.045,.118,edge,T.brass)
      box(x,.489,h+.114,.034,.056,.211,iron,T.metal)
    }
    bar(-.788,.537,h+.406,.536,.537,h+.406,.022,brass,T.brass,8)
    for(let j=0;j<5;j++){
      const x=-.637+j*.254
      box(x,.503,h+.233,.219,.008,.009,hot?0xca6539:0x524438,T.solid)
    }
    const dial=(z,r,c)=>m.beam(pt(.745,.505,h+.315),pt(.745,z,h+.315),r,c,T.enamel,14,r,true)
    dial(.532,.097,metal)
    dial(.538,.082,0xf3e0b5)
    for(let k=-3;k<=3;k++){
      const a=k*.676,x=Math.sin(a),v=Math.cos(a)
      bar(.745+x*.054,.543,h+.315+v*.054,.745+x*.074,.543,h+.315+v*.074,.004,iron,T.solid,4)
    }
    bar(.745,.547,h+.314,hot?.792:.684,.547,h+(hot?.364:.296),.008,0xa12c21,T.solid)
    dial(.555,.017,iron)
    box(.745,.536,h+.17,.104,.031,.043,edge,T.brass)
  }
  // The back of an island oven is often the first side seen from the
  // street. Hang two bread peels off the brick rather than hiding it.
  const back=fittingFrame(m,{p:q(0,0),u:[-u[0],-u[1]]},pt(0,0,0)[1])
  back.box(0,.519,1.498,1.723,.064,.018,iron,T.metal)
  back.box(0,.52,.411,1.713,.063,.023,iron,T.metal)
  sheaf(back,0,.516,1.079,.287,ink,edge,reduced)
  for(const sign of [-1,1]){
    const x=sign*.594
    back.box(x,.54,.47,.316,.444,.021,0xb3793e,T.boards)
    back.disc(x,.552,.904,.158,0xc3884c,T.wood)
    back.box(x,.55,.903,.057,.937,.024,0xc3884c,T.wood)
    if(!reduced){
      back.disc(x,.562,1.79,.012,iron,T.metal,7)
      back.face(x,.563,1.503,.09,.018,edge,T.brass)
    }
  }
}
