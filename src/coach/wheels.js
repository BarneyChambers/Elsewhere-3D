import {TAU} from '../../Elsewhere/src/math.js'
import {M,joint,rubber,black,iron,chrome,steel,ivory,brass,signs,delta} from './mesh.js'

// Lathe a section from the back bead to the hub, leaving spoke openings
// and the dish of the wheel visible from oblique angles.
export function wheel(m,p,x,y,s,track=p.track,rad=p.radius,spare=false){
  let {kit}=p
  const {tyreWidth}=p,wood=kit.wheel==='wood'
  if(!spare&&p.owner.kind==='repair'&&s===p.owner.side&&x===p.axles[0]&&!p.order.spec?.metal){
    kit={...kit,rim:p.owner.variation%2?0x414344:0xa69984}
  }
  const thick=spare?tyreWidth*.82:tyreWidth
  const r=rad,t=thick*.5,n=m.fine?24:m.near?12:8
  const wire=kit.wheel==='wire'
  const rim=wood?.842:p.key==='monster'?.413:p.key==='farm'?.571:wire?.695:p.sport?.772:p.rugged?.544:p.utility?.594:kit.wheel==='moon'?.603:.668
  const at=(angle,d,z)=>[x+r*d*Math.cos(angle),y+r*d*Math.sin(angle),s*(track+z*t)]
  const q=(j,d,z)=>at(TAU*j/n,d,z)
  const ring=(d,z,f,u,c,tex)=>{
    for(let j=0;j<n;j++)m.quad(q(j,d,z),q(j+1,d,z),q(j+1,f,u),q(j,f,u),c,tex)
  }
  const face=(d,z,c,tex)=>m.disk([x,y,s*(track+z*t)],r*d,c,tex,n,2)
  const dirty=p.wreck
  const custom=p.order.spec?.metal
  const faceMetal=dirty?0x8e6b52:wood&&!custom?brass:kit.rim
  const material=dirty?M.steel:M.chrome
  const type=kit.wheel
  if(!m.near){
    ring(1,-1,1,1,0x202225,M.rubber)
    ring(1,1,rim,1,kit.whitewall?0xbab299:rubber,kit.whitewall?M.matte:M.rubber)
    face(rim,1,wood||custom?faceMetal:0x81817c,M.steel)
    if(!wood)m.disk([x,y,s*(track+t*1.065)],r*rim*.414,iron,M.steel,6,2)
    if(wood){face(rim*.861,1.04,0x3a3026,M.wood);face(.26,1.11,brass,M.chrome)}
    return
  }
  if(!m.fine&&!wood){
    ring(.93,-.831,1,-.649,rubber,M.rubber)
    ring(1,-.649,1,.643,rubber,M.tread)
    ring(1,.643,.904,1,rubber,M.rubber)
    ring(.904,1,rim,1.01,rubber,M.rubber)
    if(kit.whitewall&&!dirty)ring(.877,1.024,rim+.026,1.024,ivory,M.matte)
    face(.93,-.824,black,M.rubber)
    ring(rim,1.013,rim*.892,1.061,faceMetal,material)
    face(rim*.91,.946,type==='moon'||type==='disc'?chrome:0x43484b,M.steel)
    if(type!=='moon'){
      const count=type==='star'?5:type==='blade'?kit.spokes:8
      for(let i=0;i<count;i++){
        const a=TAU*i/count,d=type==='steel'||type==='disc'?.261:.116
        m.quad(at(a-d,.148,1.087),at(a+d,.148,1.087),at(a+d,rim*.94,1.072),at(a-d,rim*.94,1.072),faceMetal,material)
      }
    }
    face(rim*.361,1.102,kit.wheel==='moon'?chrome:steel,M.chrome)
    return
  }
  ring(.846,-.926,.958,-.848,rubber,M.rubber)
  ring(.958,-.848,1,-.658,0x242528,M.rubber)
  ring(1,-.658,1,.658,rubber,M.tread)
  ring(1,.658,.959,.89,0x2a2c2e,M.rubber)
  ring(.959,.89,.901,1,rubber,M.rubber)
  ring(.901,1,rim+.054,1,0x222426,M.rubber)
  ring(rim+.054,1,rim,.941,black,M.rubber)
  if(!wood)face(.848,-.926,black,M.rubber)
  else ring(.856,-.926,.856,.963,0x232123,M.rubber)
  if(kit.whitewall&&!dirty){
    ring(.871,1.011,rim+.046,1.011,ivory,M.matte)
    ring(.888,1.003,.874,1.003,0x746e65,M.matte)
  }
  if(m.fine){
    if(p.rugged||p.key==='desert'){
      // Offset each shoulder by half a lug for chevron tread.
      for(let i=0;i<24;i++)for(const side of signs){
        const a=i*TAU/24+side*.068
        const q=(u,z)=>at(a+u,1.022,z*side)
        m.quad(q(0,.023),q(.113,.011),q(.167,.897),q(.028,.897),0x333538,M.tread)
        m.quad(q(.028,.897),q(.167,.897),at(a+.167,.932,.984*side),at(a+.028,.932,.984*side),0x292b2b,M.rubber)
      }
    }else{
      ring(.936,.945,.923,.973,0x383a3b,M.rubber)
      if(!wood)ring(rim+.105,1.008,rim+.086,1.008,0x383737,M.rubber)
    }
  }
  ring(rim,.919,rim-.029,1.009,dirty?faceMetal:chrome,material)
  ring(rim-.029,1.009,rim-.068,.934,faceMetal,material)
  ring(rim-.068,.934,rim-.078,.604,iron,M.steel)
  if(!wood){
    face(rim-.065,.584,0x26272a,M.steel)
    face(rim*.796,.617,0x58595b,M.steel)
    if(m.fine&&p.sport){
      m.box(x-r*rim*.682,y,s*(track+.679*t),.067,.151,.037,0xae3124,M.steel)
      ring(rim*.716,.646,rim*.491,.646,0x868583,M.steel)
    }
  }
  if(type==='moon'){
    ring(rim-.07,.921,.368,1.014,custom?faceMetal:ivory,M.chrome)
    ring(.369,1.014,.26,1.168,custom?faceMetal:chrome,M.chrome)
    ring(.261,1.168,.119,1.226,custom?faceMetal:0xe1dfd7,M.chrome)
    face(.122,1.227,0x842925,M.paint)
    face(.046,1.234,brass,M.chrome)
    return
  }
  if(wire){
    ring(rim-.068,.941,rim-.098,.79,faceMetal,M.chrome)
    for(let i=0;i<24;i++){
      const a=TAU*i/24
      for(const s of signs){
        const A=at(a,.151,1.132),B=at(a+s*.239,rim-.059,.911)
        const z=.005
        m.quad(delta(A,z,z),delta(B,z,z),delta(B,-z,-z),delta(A,-z,-z),faceMetal,M.chrome)
      }
    }
  }else if(wood){
    const col=dirty?iron:0xbc803c
    ring(rim-.081,.92,rim-.081,-.934,col,M.wood)
    for(let j=0;j<12;j++){
      const a=j*TAU/12
      m.beam(at(a,.092,.148),at(a,rim-.058,.136),.022,col,M.wood,5,.015,false)
    }
  }else if(type==='steel'||type==='bead'||type==='disc'){
    const plate=type==='bead'?0x424748:faceMetal
    ring(rim-.079,.777,rim*.55,.947,plate,M.steel)
    ring(rim*.55,.947,.189,1.054,faceMetal,M.steel)
    const vents=type==='disc'?11:8
    for(let j=0;j<vents;j++){
      const a=j*TAU/vents
      const dot=at(a,rim*.675,.922)
      m.disk(dot,.084*r,black,M.rubber,m.fine?7:5,2)
      if(m.fine&&type==='bead')m.disk(at(a,rim-.055,1.004),.011,ivory,M.steel,6,2)
    }
  }else{
    const n=type==='turbine'?14:type==='star'?5:type==='split'?6:kit.spokes
    for(let i=0;i<n;i++){
      const angle=i*TAU/n
      for(const side of type==='split'?signs:[1]){
        const lead=type==='turbine'?.255:type==='blade'?.192:type==='split'?side*.158:0
        const a=angle+lead,d=type==='blade'?.152:type==='turbine'?.113:type==='split'?.047:.124
        const b=angle+(type==='split'?side*.076:0)
        const A=at(b-d*1.54,.146,1.081),B=at(b+d*1.54,.146,1.081)
        const C=at(a+d,rim-.051,.919),D=at(a-d,rim-.051,.919)
        m.quad(A,B,C,D,faceMetal,material)
        if(m.fine){
          m.quad(D,A,delta(A,0,0,-s*.027),delta(D,0,0,-s*.023),iron,M.steel)
          m.quad(B,C,delta(C,0,0,-s*.023),delta(B,0,0,-s*.027),steel,M.steel)
        }
      }
    }
  }
  const start=wood?.15:.932
  ring(.21,start,.173,1.148,faceMetal,material)
  face(.174,1.149,dirty?iron:faceMetal,material)
  face(.091,1.161,wood?brass:rubber,M.steel)
  if(m.fine)for(let i=0;i<5;i++){
    m.disk(at(i*TAU/5,.131,1.166),.011,dirty?iron:chrome,material,6,2)
  }
}
export function wheels(m,p){
  for(const x of p.axles){
    const rear=x<0,dual=rear&&p.key==='dually'
    const rad=(rear?p.rearRadius:p.frontRadius)??(rear&&p.key==='hotrod'?p.radius*1.115:p.radius)
    const y=rad+(p.key==='monster'?.019:.012)
    const type=!rear&&p.frontWidth?{...p,tyreWidth:p.frontWidth}:p
    const single=p.key==='trike'&&!rear
    const track=single?0:p.track
    for(const s of signs){
      if(single&&s===1)continue
      m.move(joint.wheel,x,y,s*track,()=>{
        wheel(m,type,x,y,s,track,rad)
        if(single)wheel(m,type,x,y,-s,0,rad)
        if(dual&&m.near)wheel(m,p,x,y,s,p.track-p.tyreWidth*1.083,rad)
      })
    }
  }
}
export function spareWheel(m,p,x,y){
  // Build one rim in its own local plane, then turn the spindle to -X.
  const a=m.solid.n
  wheel(m,p,0,0,1,0,p.radius*.95,true)
  const data=m.solid.data
  for(let i=a*10;i<m.solid.n*10;i+=10){
    const q=data[i],nx=data[i+3]
    data[i]=x-data[i+2];data[i+1]+=y;data[i+2]=q
    data[i+3]=-data[i+5];data[i+5]=nx
  }
  if(p.kit.spareCover){
    m.beam([x-.047,y,0],[x-p.tyreWidth*.464,y,0],p.radius*.941,rubber,M.fabric,20,p.radius*.907,true)
    m.disk([x-p.tyreWidth*.471,y,0],p.radius*.621,0x997a52,M.fabric,18)
  }
}
