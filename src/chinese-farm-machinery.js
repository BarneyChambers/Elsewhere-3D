import {TAU} from './geo.js'
import {T} from './surfaces.js'

const wood=0x694329,ink=0x392e23,ash=0x444747,grey=0x788075,bone=0xd6c39b,jade=0x2d5146

// A vertical spindle with cloth sails tensioned between two timber
// wheels. Every spoke and sail fits inside the original mill reservation.
export function sailMill(k,x,z,r){
  const {pt,face,drum,n}=k,h=4.363,low=h+.527,high=11.156
  drum(x,z,[[0,r*.91],[h-.873,r*.782,0xe1d5b6,T.limewash],[h-.727,r*.836,wood,T.wood],
    [h-.396,r*.817,ink,T.louver],[h-.283,r*.98,wood,T.wood],[h,r*.86,ash,T.greyTile]],8)
  drum(x,z,[[h-.037,.281],[high+.188,.174,wood,T.wood],[high+.421,.21,ink,T.metal],
    [high+.823,.052,0xc18a4a,T.brass]],8)
  for(const y of [low,high])drum(x,z,[[y-.151,.297],[y+.113,.291,ink,T.metal]],8)
  for(let j=0;j<6;j++){
    const a=(j+.159)*TAU/6,c=Math.cos(a),s=Math.sin(a)
    const point=(rad,t,y)=>pt(x+r*(c*rad-s*t),z+r*(s*rad+c*t),y)
    for(const y of [low,high]){
      face(point(0,0,y-.088),point(.958,0,y-.088),point(.958,0,y+.088),point(0,0,y+.088),wood,T.wood)
      if(n)n.beam(point(.072,0,y),point(.969,0,y),.087,wood,T.wood,5)
    }
    const sail=(t,b)=>point(.914-.269*t,-.487*t,b)
    const b=low+.17,e=high-.209
    face(sail(0,b),sail(.963,b+.262),sail(.804,e-.176),sail(0,e),j%2?0xcfad77:0xdfc593,T.cloth,1,2)
    face(sail(0,low),sail(.042,low),sail(.042,high),sail(0,high),ink,T.wood)
    if(!n)continue
    n.beam(sail(0,low-.096),sail(0,high+.127),.056,wood,T.wood,5)
    n.beam(sail(.963,b+.262),sail(.804,e-.176),.031,ink,T.wood,4)
    for(let i=0;i<=5;i++){
      const t=i/5
      n.beam(sail(0,b+(e-b)*t),sail(.963-.159*t,b+.262+(e-b-.438)*t),.038,wood,T.wood,4)
    }
    n.beam(point(.096,0,low+1.676),point(.688,0,low),.058,wood,T.wood,4)
    n.beam(point(.096,0,high-1.117),point(.71,0,high),.053,wood,T.wood,4)
  }
}

// Each hop dryer retains its own firebox and flue. A wide ventilated
// hood and smaller rain cap replace the pointed rotating cowl.
export function kiln(k,x,z,r,base){
  const {tiers,block,m,n,pt}=k,w=r*1.68,d=r*1.592
  tiers(x,z,[[0,w,d],[base,w,d,0x965f48,T.brick],[base+.18,w+.197,d+.197,bone,T.dressedStone],
    [base+.26,w,d,wood,T.wood],[base+1.11,w,d,ash,T.louver],
    [base+1.183,2.04*r,2.04*r,wood,T.wood],[base+1.394,2.06*r,2.06*r,ash,T.greyTile],
    [base+2.051,w*.646,d*.657,ash,T.greyTile],[base+2.612,w*.406,d*.43,grey,T.seam],
    [base+3.37,w*.403,d*.431,0x5b5753,T.louver],[base+3.482,w*.713,d*.722,ink,T.wood],
    [base+4.173,w*.146,d*.149,ash,T.greyTile]])
  block(x,z,base+4.133,w*.154,d*.173,.177,bone,T.slab)
  if(!m)return
  for(const s of [-1,1])for(const offset of [-.43,0,.43]){
    for(const [a,b] of [[x+offset*w,z+s*.5*d],[x+s*.5*w,z+offset*d]]){
      n.beam(pt(a,b,base+.16),pt(a,b,base+1.228),.086,wood,T.wood,4)
    }
    const run=w*.388,height=base+2.603
    n.beam(pt(x+run*offset,z+s*d*.218,height),pt(x+run*offset,z+s*d*.218,height+.848),.05,jade,T.metal,4)
  }
}
