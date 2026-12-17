import {clamp,mix} from '../../Elsewhere/src/math.js'
import {M,rubber,iron,steel,chrome,white,ivory,signs,sweep,delta} from './mesh.js'
import {head} from './face.js'

function canvas(m,p,x,l,w){
  const {roof}=p
  const h=roof+.088,L=Math.min(l+.086,p.L*.73)
  const high=p.design.index%2?1:-1
  const a=x-L*.47*high,b=x+L*.47*high
  const cloth=[0xc6b794,0x9e775c,0xb1b1a0,0x957f64][p.design.index]
  const y=t=>h+.066+t*.479
  m.block(x,h-.061,0,L,.171,w*2.086,.097,ivory,M.matte,.023)
  for(const s of signs){
    const z=w*s
    const at=(t,v,k=0)=>[mix(a,b,t),mix(h,y(t),v),z*(.998-v*.067)+k*s]
    m.quad(at(0,0),at(1,0),at(1,1),at(0,1),cloth,M.fabric)
    for(const q of [a,b])m.bar([q,h,z],[q,q===a?y(0):y(1),z*.934],.037,.054,chrome,M.steel)
    m.bar(at(-.04,1),at(1.04,1),.06,.095,ivory,M.matte)
    if(!m.near)continue
    m.bar(at(.029,0,.012),at(.906,.944,.012),.033,.029,iron,M.steel)
    const pane=(t,u,c,tex,k)=>m.quad(at(t,u,k),at(1.38-t,u,k),at(1.38-t,1-u,k),at(t,1-u,k),c,tex)
    pane(.484,.126,iron,M.rubber,.033);pane(.509,.191,0x3a4241,M.glass,.038)
    m.bar(at(.692,.193,.041),at(.692,.847,.041),.028,.029,ivory,M.fabric)
  }
  for(const [q,t] of [[a,0],[b,1]]){
    m.quad([q,h,-w],[q,h,w],[q,y(t),w*.934],[q,y(t),-w*.934],cloth,M.fabric)
    if(t===1){
      m.box(q+.007*high,h+.27,0,.045,.341,w*1.496,iron,M.rubber)
      m.box(q+.028*high,h+.27,0,.02,.29,w*1.411,0x364040,M.glass)
    }
  }
  const edge=(t,dy)=>[mix(a,b,t),y(t)+dy,0]
  m.bar(edge(-.047,.031),edge(1.048,.031),.119,w*2.074,ivory,M.matte)
  if(m.fine)for(let j=-2;j<=2;j++)m.bar(delta(edge(-.032,.091),0,0,w*j*.33),delta(edge(1.039,.091),0,0,w*j*.33),.023,.035,white,M.steel)
}
function canoe(m,p,x,l,w,h){
  const L=Math.min(4.309,p.L*.917,Math.max(2.693,l+1.723))
  x=clamp(x,p.R+L*.5,p.F-L*.5)
  const W=Math.min(.423,w*.931)
  const boat=[0x9e3226,0x235048,0xc28a32,0x376c8a][p.design.index]
  const row=t=>{
    const u=x+t*L*.5,f=Math.abs(t)
    const z=W*(1-f*f*.665-f**6*.287),y=h+.008+.172*f**4
    const q=(v,a)=>[u,y+a,z*v]
    return [q(-1,0),q(-.873,.144),q(-.487,.24),q(0,.277),q(.487,.24),q(.873,.144),q(1,0)]
  }
  const shape=[-1,-.911,-.737,-.5,-.261,0,.261,.5,.737,.911,1].map(row)
  sweep(m,shape,boat,M.matte,true)
  m.fan(shape[0],boat);m.fan(shape.at(-1),boat)
  for(const s of signs){
    for(let i=1;i<shape.length;i++){
      const n=s<0?0:6
      const a=shape[i-1][n],b=shape[i][n]
      m.bar(a,b,.037,.037,0xd5aa67,M.wood)
      if(m.fine){
        const trim=v=>delta(v,0,.045,-s*.006)
        m.bar(trim(a),trim(b),.017,.022,ivory,M.matte)
      }
    }
    const u=x+L*s*.249
    m.bar([u,h+.105,-W*1.163],[u,h+.105,W*1.163],.026,.046,chrome,M.steel)
    const rib=row(s*.498)
    for(let j=1;j<rib.length;j++)m.bar(rib[j-1],rib[j],.029,.048,rubber,M.rubber)
    m.bar(rib[0],[u,h-.009,-w],.039,.025,rubber,M.rubber)
    m.bar(rib[6],[u,h-.009,w],.039,.025,rubber,M.rubber)
  }
  if(m.near){
    const z=(w+W)*.5
    m.beam([x-L*.359,h+.043,z],[x+L*.384,h+.043,z],.019,0xbd8846,M.wood,7)
    m.block(x-L*.288,h+.044,z,L*.177,.037,.169,.045,0xb8793d,M.wood)
  }
}
function surf(m,p,x,l,w,h){
  const L=Math.min(p.L*.758,Math.max(1.904,l+.751),2.977)
  const W=Math.min(w*.461,.24)
  x=clamp(x,p.R+L*.55,p.F-L*.55)
  for(const s of signs){
    const z=s*w*.477,u=x+s*.086
    const length=L*(s===1?.91:1)
    const tint=s===1?0x248085:0xd46832
    const q=(t,v,r)=>{
      const width=W*Math.sqrt(Math.max(.008,1-t**4))*(1-Math.abs(t)**8*.682)
      return [u+t*length*.5,h+.027+r+.096*t**6,z+v*width]
    }
    const stations=[-1,-.93,-.811,-.56,0,.55,.793,.914,1]
    const shape=stations.map(t=>[q(t,-1,-.022),q(t,-.897,.026),q(t,.897,.026),q(t,1,-.022)])
    sweep(m,shape,s===1?0xe1cf82:ivory,M.matte,true)
    for(let j=1;j<shape.length;j++){
      const a=stations[j-1],b=stations[j]
      m.quad(q(a,-.18,.028),q(b,-.18,.028),q(b,.18,.028),q(a,.18,.028),tint,M.matte)
      if(m.near)m.bar(q(a,-1,.002),q(b,-1,.002),.026,.024,tint,M.matte)
    }
    m.tri(q(-.84,0,.024),q(-.491,0,.023),q(-.783,0,.179),tint,M.matte)
  }
  for(const s of signs){
    const t=x+s*L*.254
    m.box(t,h+.067,0,.044,.027,w*2.032,rubber,M.rubber)
    for(const sign of signs)m.box(t,h+.019,w*sign,.044,.122,.029,rubber,M.rubber)
  }
}
function spare(m,p,x,w,h){
  const r=Math.min(w*.93,p.radius),thick=Math.min(.252,p.tyreWidth)
  const centre=t=>[x,h+t,0]
  m.beam(centre(0),centre(thick),r,rubber,M.tread,16,r,false)
  for(const side of signs){
    const t=side>0?thick:0
    m.beam(centre(t),centre(t+.021*side),r,rubber,M.rubber,16,r*.891)
  }
  m.beam(centre(thick+.021),centre(thick+.037),r*.573,iron,M.steel,14)
  m.beam(centre(thick+.037),centre(thick+.055),r*.432,p.kit.rim,M.steel,12)
  for(const s of signs){
    const a=[x+s*r*.538,h+thick+.044,-r*.847],b=[x-s*r*.538,h+thick+.044,r*.847]
    m.bar(a,b,.032,.054,0x594439,M.fabric)
    m.bar(a,[a[0],h-.011,-w],.029,.053,0x594439,M.fabric)
    m.bar(b,[b[0],h-.011,w],.029,.053,0x594439,M.fabric)
  }
}
function tools(m,p,x,l,w,h){
  const size=Math.min(p.L*.795,l+.817)
  const u=clamp(x,p.R+size*.5,p.F-size*.5)
  const z=w*.326
  for(const s of signs){
    m.box(u,h+.036,z+s*.242,size,.077,.061,0xb1b1ac,M.steel)
    m.box(u-size*.067,h+.106,z+s*.193,size*.84,.067,.049,0xe7a237,M.steel)
  }
  if(m.near)for(let t=-size*.42;t<size*.441;t+=.241)m.box(u+t,h+.041,z,.041,.035,.476,chrome,M.steel)
  for(let i=0;i<(w<.493?1:3);i++){
    const z=-w*.84+i*.122
    m.beam([u-size*.453,h+.061,z],[u+size*.422,h+.061,z],.057,i===0?0x97623e:steel,M.steel,9)
  }
}
function baggage(m,p,x,l,w,h){
  const L=l*(p.kit.luggage===1?.711:.843)
  m.block(x,h+.103,0,L,.213,w*1.682,.096,p.rugged?0x796644:0x363a41,M.fabric,.068)
  for(const sign of signs)m.box(x+L*sign*.29,h+.112,0,.073,.229,w*1.702,0x302b29,M.rubber)
  if(m.near){
    for(const s of signs){
      m.box(x,h+.116,w*.847*s,L*.93,.023,.02,0x676460,M.fabric)
      m.box(x,h+.121,w*.869*s,.16,.032,.031,steel,M.steel)
    }
    if(L>.881&&p.kit.luggage!==1)m.block(x-.061,h+.244,0,L*.617,.094,w*1.483,.047,0x875436,M.fabric)
  }
}
export function roofCargo(m,p){
  const {kit,roof,cabEnd,crown,roofW}=p
  const x=(crown+cabEnd)/2,l=crown-cabEnd-.084
  const w=roofW*.799,h=roof+.132
  if(kit.carrier===9)return canvas(m,p,x,l,w)
  for(const s of signs){
    const z=s*w
    m.box(x,roof+.087,z,l,.052,.055,iron,M.steel)
    for(const t of [-.36,0,.36])m.box(x+l*t,roof+.015,z,.067,.211,.069,iron,M.steel)
  }
  for(const t of [-.36,0,.36])m.box(x+l*t,roof+.111,0,.062,.043,w*2+.067,steel,M.steel)
  switch(kit.carrier){
    case 3:baggage(m,p,x,l,w,h);break
    case 4:canoe(m,p,x,l,w,h);break
    case 5:surf(m,p,x,l,w,h);break
    case 6:spare(m,p,x,w,h);break
    case 8:tools(m,p,x,l,w,h);break
    case 7:{
      const f=crown-.083
      m.box(f,h+.015,0,.076,.047,w*2+.026,rubber,M.steel)
      for(const j of [-2,-1,1,2])head(m,Math.max(.063,f+.073),h+.116,w*.381*j,.087,M.head,0xe6ce8d,iron,.112)
      break
    }
  }
}
