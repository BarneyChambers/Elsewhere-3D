import {mix} from '../../Elsewhere/src/math.js'
import {M,white,steel,rubber,iron,chrome,signs,sweep} from './mesh.js'

function covered(m,p,a,b,w){
  const {sill,roof}=p
  const top=roof+.074,base=sill-.051
  const row=(x,d)=>{
    const q=(z,h)=>[x,h,z*w]
    return [q(-1,base),q(-.93,top-.147+d),q(-.688,top-.036+d),q(0,top+d),
      q(.688,top-.036+d),q(.93,top-.147+d),q(1,base)]
  }
  const rows=[],n=Math.max(3,Math.round((b-a)/.441))
  const col=[0x978967,0x676854,0x666c72,0xab8c6a][p.design.index]
  for(let i=0;i<=n;i++){
    const t=mix(a,b,i/n)
    rows.push(row(t,0))
    if(i<n)rows.push(row(t+(b-a)*.5/n,-.046))
    if(m.near){
      const rib=row(t,.002)
      for(let j=1;j<rib.length;j++)m.bar(rib[j-1],rib[j],.017,.032,0x4b493a,M.fabric)
    }
  }
  sweep(m,rows,col,M.fabric)
  m.fan(rows.at(-1),col,M.fabric)
  m.fan(rows[0],col,M.fabric)
  m.box(a-.008,top-.198,0,.024,.231,w*1.346,iron,M.rubber)
  m.box(a-.023,top-.198,0,.014,.189,w*1.255,0x323838,M.glass)
  for(const s of signs)m.bar([a-.021,base,s*w*.729],[a-.021,top-.111,s*w*.729],.027,.029,0x594f38,M.fabric)
  m.box(a-.011,base+.023,0,.071,.047,w*1.92,0x545042,M.fabric)
}
function logs(m,p,a,b,w){
  const {sill,bedY}=p
  const x=(a+b)/2
  const n=Math.max(2,Math.round(w/.133))
  const r=(w-.079)/n
  for(const s of signs){
    for(const z of signs)m.box(x+(b-a)*.34*s,sill+.094,z*(w-.008),.082,.821,.093,0x785132,M.wood)
    m.box(x,sill+.331,w*s,b-a,.113,.044,0xa27947,M.wood)
    m.box(x,sill+.146,w*s,b-a,.113,.044,0x956c3f,M.wood)
  }
  for(let j=0;j<3;j++)for(let i=0;i<n-j;i++){
    const y=bedY+.116+r*(1+1.76*j),z=(i-(n-j-1)*.5)*2*r
    const t=a-.033+.044*((i+j)%3)
    m.beam([t,y,z],[b-.023,y,z],r,i%2?0x885c36:0x795132,M.wood,8,r*.948)
    if(m.near)m.disk([t-.003,y,z],r*.871,0xd8aa6c,M.wood,8)
  }
}
function drums(m,p,a,b,w){
  const r=Math.min(.286,(w-.076)*.464,(b-a)*.442)
  const n=Math.min(3,Math.floor((b-a)/(2*r+.01)))
  for(const s of signs)for(let j=0;j<n;j++){
    const x=b-r-.026-j*(2*r+.009),z=s*r*1.031
    const centre=t=>[x,p.bedY+.021+t,z]
    const h=Math.min(.789,r*2.69)
    const tint=(s===1)===(j===0)?0xb5452b:0x315471
    m.beam(centre(0),centre(h),r,tint,M.steel,12)
    for(const t of [.015,.333,.667,.998])m.beam(centre(h*t-.01),centre(h*t+.011),r+.007,iron,M.steel,12)
    m.beam(centre(h+.011),centre(h+.019),r*.918,tint,M.steel,12)
    if(m.near)m.beam([x+r*.6,p.bedY+h+.038,z],[x+r*.6,p.bedY+h+.053,z],.036,steel,M.steel,7)
  }
}
export function bedCargo(m,p,a,b,w){
  const {kit,sill,bedY}=p
  const l=b-a
  if(kit.payload===4)return covered(m,p,a,b,w+.053)
  if(kit.payload===5)return logs(m,p,a,b,w)
  if(kit.payload===6)return drums(m,p,a,b,w)
  if(kit.payload===7){
    const r=Math.min(l*.439,p.radius)
    const x=b-r-.047,y=bedY+r+.023
    for(const s of signs){
      const z=w*.461*s
      const q=t=>[x,y,z+s*t]
      m.beam(q(-.111),q(.111),r,rubber,M.tread,16)
      m.beam(q(.112),q(.14),r*.627,kit.rim,M.steel,12)
      m.beam(q(.141),q(.15),r*.417,iron,M.steel,12)
      m.bar([x-r*.827,sill-.01,s*w],[x+r*.793,bedY+.017,s*w*.1],.044,.054,0xac6c31,M.fabric)
    }
  }else if(kit.payload===2){
    m.block(b-.256,sill-.093,0,.471,.377,w*2,.035,steel,M.diamond)
    m.box(b-.255,sill+.112,0,.494,.048,w*2+.041,chrome,M.steel)
    for(const s of signs)m.box(b-.498,sill+.024,s*w*.743,.032,.052,.069,iron,M.steel)
  }else if(kit.payload===3){
    const length=Math.min(.68,l*.716)
    const x=b-length*.5-.046,y=bedY+.224
    m.block(x,y,0,length,.425,w*1.298,.036,0x9b6c45,M.wood)
    for(const s of signs){
      const z=w*.471*s
      m.box(x,y,z,length+.009,.448,.051,0x342e29,M.rubber)
      m.box(x,y+.216,w*.634*s,length,.056,.059,0x67482e,M.wood)
    }
    if(m.near)m.box(x-length*.508,y,0,.012,.138,.173,white,M.matte)
  }
}
