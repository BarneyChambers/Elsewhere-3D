import {insideFloor} from '../floor-space.js'
import {T} from '../mesh.js'

const steel=0x364850,amber=0xd68b37,navy=0x30537b,ice=0x9bbfbe,ivory=0xe4debe
const ochre=0xba905c,red=0x944234,green=0x486950,wood=0xa17b55

export const rackSize=[6.65,2.26,2.43]

// Retain the original cold chain, collection table, slots and stock keys.
// Put the sealed outbound loads in free space only after the trading floor
// has been laid out. Keep both a central route and a cross aisle.
export function loadingBays(s){
  const {room,available,width,depth,point,front,into}=s
  const cold=room.venue==='cold-store'
  if((!cold&&room.venue!=='air-cargo')||available<1200||s.ceiling<2.52)return
  if(room.business==='greengrocer'){
    for(const f of room.fittings)if(f.type==='market'&&f.produce)f.wholesale=true
  }
  const across=depth>width,u=across?into:front
  const along=across?depth:width,span=across?width:depth
  const lanes=Math.min(4,Math.floor(span/8))
  const bays=Math.min(2,Math.floor((along-6)/18))
  const limit=Math.min(16,Math.floor(available/225))
  let n=0
  for(let i=0;i<bays;i++)for(let j=0;j<lanes;j++)for(const sign of [-1,1]){
    if(n>=limit)return
    const x=.5+sign*(.5+i)*.424/bays,z=(j+.5)/lanes
    const p=across?point(z,x):point(x,z)
    if(!insideFloor(room,p,u,7.43,3.08))continue
    const options={machine:'dispatchRack',cold,load:(n+j)%5}
    if(s.place('dispatchRack',p,u,'receiving',options,rackSize,1.12))n++
  }
}

export function dispatchRack({box,bar,m,q,u,pt},{cold,load=0}){
  const frame=cold?navy:amber,trim=cold?ice:navy
  if(m.coarse){
    box(0,0,.061,6.51,2.14,2.29,trim,T.plate)
    for(const h of [.085,1.14,2.319])box(0,0,h,6.58,2.19,.093,frame,T.enamel)
    return
  }
  const back=[-u[0],-u[1]],base=pt(0,0,0)[1]
  for(const side of [-1,1]){
    for(const x of [-3.223,-1.075,1.075,3.223]){
      box(x,side*1.026,.009,.113,.116,2.389,trim,T.metal)
      box(x,side*1.026,.004,.152,.153,.296,amber,T.enamel)
    }
    const x=side*3.212
    bar(x,-1.026,.147,x,1.026,2.349,.041,steel)
    bar(x,1.026,.147,x,-1.026,2.349,.041,steel)
    // Short painted guides stay inside the reserved aisle.
    m.flat(q(0,side*1.473),u,base+.009,7.39,.091,amber)
    for(const end of [-1,1])m.flat(q(end*3.65,side*1.004),u,base+.009,.09,.851,amber)
  }
  for(const h of [.064,1.18,2.298])box(0,0,h,6.589,2.023,.108,frame,T.enamel)
  for(let shelf=0;shelf<2;shelf++)for(let bay=0;bay<3;bay++){
    if(shelf===1&&bay===load)continue
    const x=(bay-1)*2.15,h=.173+shelf*1.116
    const tint=(bay+shelf+load)%3
    const c=cold?[ivory,ice,0x96a69d][tint]:[ochre,wood,0xcfa777][tint]
    box(x,0,h,1.935,1.936,.111,wood,T.boards)
    box(x,0,h+.11,1.871,1.853,.825,c,cold?T.enamel:T.boards)
    for(const s of [-1,1]){
      box(x+s*.581,0,h+.087,.08,1.875,.859,trim,T.cloth)
      const face=s>0?u:back
      m.panel(q(x,s*.931),face,base+h+.349,.399,.286,ivory)
      m.panel(q(x,s*.935),face,base+h+.492,.331,.074,[green,navy,red][tint])
    }
  }
}

// A load is depleted by the same saved stock index as the small shop
// display. Keep the slatted bins visible after the last fruit is taken.
export function wholesaleBins({box,rod,face},f,stock){
  const {w,d}=f
  box(0,0,.017,w,.119,d,steel,T.plate)
  for(const sign of [-1,1])for(const side of [-1,1])
    box(sign*(w*.5-.036),side*(d*.5-.038),.121,.068,1.238,.069,navy,T.metal)
  for(let i=0;i<3;i++){
    const h=.135+i*.427
    box(0,0,h,w,.063,d,wood,T.boards)
    for(const s of [-1,1]){
      box(0,s*(d*.5-.061),h+.044,w-.137,.036,.22,ochre,T.wood)
      face(0,s*(d*.5-.038),h+.099,.205,.121,ivory,T.solid,s<0?Math.PI:0)
      box(s*(w*.5-.057),0,h+.043,.045,.212,d-.119,wood,T.boards)
    }
    if(stock===2||stock===1&&i===2)continue
    const c=[green,0xc88539,red][i]
    box(0,0,h+.063,w-.211,.197,d-.176,c,T.plaster)
    for(let j=-3;j<=3;j++){
      const x=j*.233,z=Math.sin(j+i)*.14
      rod(x,z,h+.345,x,z,h+.246,.066,c,T.solid,6,.114,'base')
    }
  }
}
