import {at,scale} from './geo.js'
import {T} from './surfaces.js'

// Each compound orders one batch of facing tiles, stone surrounds and
// metalwork. Keep the heavily glazed balconies separate from the lift
// and condenser channel, including around a return of the floor plan.
const finishes=[
  {tile:0xa04e35,stone:0xedd7b6,core:0x593935,glass:0x3a515b},
  {tile:0x33645f,stone:0xe4dbc4,core:0x293e42,glass:0x4d7274},
  {tile:0x915342,stone:0xe1c498,core:0x534341,glass:0x36515a},
  {tile:0xa97541,stone:0xefd9b6,core:0x564335,glass:0x425662},
  {tile:0x3a5465,stone:0xe3dacc,core:0x303941,glass:0x315468},
  {tile:0x804333,stone:0xe7cda4,core:0x423737,glass:0x3a5658}
]

export function estateWings(a,w,step){
  const stock=finishes[(a.block>>>16)%finishes.length]
  // The panorama only has the opening grid. Take the largest standard
  // sash there. In the street the surveyed cuts take precedence, even
  // when a wider replacement has been fitted on just one floor.
  let margin=Math.min(.752,(step-1.68)*.5)
  if(w.windows){
    if(!w.windows.length)margin=.25
    for(const cut of w.windows)if(cut.level){
      const x=cut.x-cut.k*step
      margin=Math.min(margin,Math.min(x,step-x)-cut.w*.5)
    }
  }
  const pier=Math.max(.157,margin-.14)
  const rhythm=2+((a.block>>>13)&1)
  return {stock,pier,rhythm}
}

// A run of flats between the base and the penthouses shares a deep
// transfer beam. Its underside must stay above the sash on the previous
// storey. The first deck still starts above the commercial fascia.
export function transfer(plan,level,levels){
  const top=levels-plan.upper
  return level===top||level===1||level<top-1&&(level-1)%plan.wings.rhythm===0
}

export function beamDrop(plan,level,w){
  const first=w.front&&w.store?2:1
  if(level<=first)return .097
  const crown=level===w.levels-plan.upper
  return Math.max(.097,Math.min(w.dy-2.586,crown?.528:.387))
}

export function balconyBase(m,w,plan,bay,level,base){
  const {depth:d,wings:{stock},order,upper,phase,stacks}=plan
  const {tile,stone,core,glass}=stock
  const {q,u,levels}=w,{mid,span,left,right}=bay
  const transferFloor=transfer(plan,level,levels)
  const top=level>=levels-upper,podium=level<=2
  const glazed=phase%3!==0&&order!==0&&!podium&&!top
  const main=stacks.length===1||stacks[0]===bay
  const shade=top?core:podium?tile:order===0?tile:order===1?glass:main?core:tile
  const deep=transferFloor?beamDrop(plan,level,w):.113
  const edge=transferFloor?stone:order===2?core:shade
  m.flat(q(mid,d*.5),u,base-deep,span,d,scale(edge,.715),T.slab,span*.438,d*.418)
  // Chamfer the cast edge into the screen and turn the handrail out
  // again. Disjoint vertical plates leave a slit above every slab.
  const pane=d-.074,rail=d-.014
  m.quad(at(q(left,d),base-deep),at(q(right,d),base-deep),at(q(right,pane),base+.066),
    at(q(left,pane),base+.066),edge,T.slab,span*.38,(deep+.066)*.44)
  m.panel(q(mid,pane),u,base+.066,span,.666,transferFloor&&!top?stone:shade,
    glazed&&!transferFloor?T.curtain:top?T.wallTile:T.precast,span*.362,.25)
  m.quad(at(q(left,pane),base+.732),at(q(right,pane),base+.732),at(q(right,rail),base+.787),
    at(q(left,rail),base+.787),core,T.metal,span*.571,.061)
}
