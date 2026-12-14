import {T,Batch} from './mesh.js'
import {add,dir,normal,at,basis,rect,scale,random,hash,TAU} from './geo.js'

export const paints=[0x66312b,0x445753,0x65716f,0x9c9483,0x8c7c61,0x374754,0x292e2e,0x805130,0x464135,0x999b94]
// The same local model works for roadside wrecks and the player's moving car.
export function car(m,p,u,y,id,model=-1,paint=-1,detail=true){
  const r=random(hash(id)),q=basis(p,u),v=normal(u)
  const wagon=(model<0?r.int(0,3):model)===1,van=model===2
  const color=paint<0?r.pick(paints):paint, rubber=0x262525, chrome=0x888b83
  const roof=van?2.07:wagon?1.6:1.38,front=van?1.4:1.13,rear=van?-1.97:wagon?-1.85:-1.31
  const h=van?.99:.87
  function ring(x1,x2,w,z,b=.19){
    return [[x2-b,-w],[x2,-w+b],[x2,w-b],[x2-b,w],[x1+b,w],[x1,w-b],[x1,-w+b],[x1+b,-w]].map(([x,a])=>at(q(x,a),y+z))
  }
  function hull(a,b,c,t=T.metal,glass=false){
    for(let j=0;j<8;j++){
      const k=(j+1)%8
      m.quad(a[j],a[k],b[k],b[j],glass&&j%2===0?color:c,glass&&j%2===0?T.metal:t)
    }
  }
  const a=ring(-2.14,2.16,.873,.23),b=ring(-2.26,2.24,.935,.51),c=ring(-2.18,2.17,.92,h-.14),d=ring(-2.13,2.11,.84,h)
  hull(a,b,scale(color,.63),T.rust);hull(b,c,color);hull(c,d,color)
  m.poly(d.map(z=>[z[0],z[2]]),y+h,color,T.metal)
  const glass=ring(rear,front,.835,h+.006,.105)
  const top=ring(rear+(wagon||van?.16:.47),front-(van?.39:.67),.714,roof,.09)
  hull(glass,top,0x344044,T.glass,true)
  const cap=ring(rear+(wagon||van?.2:.51),front-(van?.43:.71),.687,roof+.057,.1)
  hull(top,cap,color)
  m.poly(cap.map(z=>[z[0],z[2]]),y+roof+.057,color,T.metal)
  for(const s of [-1,1]){
    m.box(q(s*2.185,0),y+.316,.19,.172,1.76,0x36393a,T.metal,u)
    m.box(q(s*2.288,0),y+.358,.025,.13,.49,s===1?0xcec3a6:0xb7803f,T.slab,u)
    m.beam(at(q(-.31,.84*s),y+h),at(q(-.32,.72*s),y+roof),.057,color,T.metal,4)
    m.box(q(.664,.981*s),y+h+.018,.19,.135,.23,color,T.metal,u,true)
    m.box(q(-.08,.934*s),y+.49,3.91,.042,.03,0x292a2b,T.metal,u)
    if(wagon||van)m.box(q(-.58,.59*s),y+roof+.06,2.03,.08,.05,0x343539,T.metal,u)
    if(detail){
      for(const x of [-1.23,-.33,.76])m.box(q(x,.939*s),y+.37,.014,h-.45,.012,0x242425,T.solid,u)
      for(const x of [-1.1,-.15])m.box(q(x,.948*s),y+h-.22,.19,.038,.028,0x88867b,T.metal,u)
      const n=r.int(2,5)
      for(let k=0;k<n;k++)m.panel(q(r(-1,1),s*.947),u,y+r(.35,.55),r(.12,.84),r(.09,.29),0x644029,T.grime)
    }
    for(const l of [-1,1]){
      const x=l*1.47
      const wheel=k=>at(q(x,k*s),y+.33)
      m.beam(wheel(.72),wheel(.974),.359,rubber,T.solid,13,.357,true)
      m.beam(wheel(.966),wheel(.99),.222,0x5c5c55,T.metal,11,.21,true)
      m.beam(wheel(.99),wheel(1),.136,0x393a38,T.rust,8,.13,true)
      if(detail){
        for(let j=0;j<6;j++){
          const a=TAU*j/6
          const hub=k=>at(q(x+Math.cos(a)*.15,s*k),y+.33+Math.sin(a)*.15)
          m.beam(hub(.976),hub(1.002),.034,rubber,T.solid,5,.033,true)
        }
        m.beam(wheel(.997),wheel(1.02),.075,chrome,T.metal,7,.064,true)
      }
      m.box(q(2.199*l,s*.597),y+.537,.072,.163,.386,l===1?0xc4bdae:0x852d1f,T.metal,u)
      m.box(q(2.224*l,s*.774),y+.535,.034,.158,.064,0xaa6325,T.solid,u)
    }
  }
  m.box(q(2.202,0),y+.502,.08,.216,.789,0x242728,T.solid,u)
  if(detail){
    for(let j=0;j<3;j++)m.box(q(2.245,0),y+.546+j*.064,.023,.012,.78,0x838278,T.metal,u)
    m.flat(q(1.64,0),u,y+h+.008,.84,1.28,0x774f32,T.grime)
    m.flat(q(-.29,0),u,y+roof+.067,1.38,1.19,0xc29853,T.litter)
  }
}

