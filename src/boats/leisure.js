import {mix} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'

function upholstered(p){
  return p.hull==='pontoon'||p.hull==='classic'||p.layout==='bowrider'||p.layout==='cuddy'||p.key==='day'
}

export function benchSeat(m,c,s){
  const {p}=m
  if(!upholstered(p)||s.p[2]<p.helm.p[2]+.38)return false
  if(s.p[0]<0)return true
  const [,y,z]=s.p
  const seat=y-.107
  const w=Math.min(p.beam*.687,hullSection(p,z+.196).x*1.581)
  const cushions=w>1.51?3:2
  const h=p.hull==='pontoon'?.443:.356
  const base=p.platform,main=c.classic?c.wood:c.base
  m.box([0,(base+seat)*.5-.047,z-.039],w,seat-base-.094,.518,main,c.classic?'wood':'paint',.039)
  m.loft([[0,seat-.144,z+.156,w,.139],[0,seat+h,z+.257,w-.067,.141]],main,'paint',.042)
  for(let i=0;i<cushions;i++){
    const d=(w-.103)/cushions,x=(i+.5-cushions*.5)*d
    m.box([x,seat-.04,z-.088],d-.013,.109,.454,c.seat,'cloth',.047)
    m.loft([[x,seat,z+.101,d-.018,.152],[x,seat+h-.07,z+.157,d-.021,.116],
      [x,seat+h,z+.17,d-.042,.093]],c.seat,'cloth',.033)
    if(m.fine)for(let k=-1;k<2;k++){
      m.beam([x+k*d*.247,seat+.043,z+.026],[x+k*d*.247,seat+h-.044,z+.113],
        .004,tint(c.seat,.763),'cloth',.004,5)
    }
  }
  if(m.near){
    for(const side of [-1,1]){
      m.box([side*(w*.5-.015),seat+.043,z-.043],.091,.205,.461,main,'paint',.029)
      m.box([side*(w*.5-.015),seat+.146,z-.044],.104,.057,.48,c.seat,'cloth',.028)
    }
    m.beam([-w*.47,seat+h,z+.167],[w*.47,seat+h,z+.167],.021,c.accent,'cloth')
  }
  return true
}

function chaise(m,c){
  const {p}=m,pontoon=p.hull==='pontoon'
  const a=mix(p.bow,p.stern,pontoon?.103:.164),b=p.helm.p[2]-1.093
  if(b-a<.439)return
  const y=p.platform+.273
  for(const side of [-1,1]){
    const span=(z,inset,h)=>{
      const x=hullSection(p,z).x*(pontoon?.884:.808)
      return [side*Math.max(x-inset,x*.413),h,z]
    }
    const d=pontoon?.43:.338
    const ends=[0,.15,.38,.66,1].map(t=>mix(a,b,t))
    m.grid(ends.map(z=>[span(z,d,p.floor),span(z,d,y-.052),span(z,0,y-.052)]),c.base)
    for(let i=0;i<ends.length-1;i++){
      const q=ends[i]+.003,r=ends[i+1]-.003
      m.grid([q,r].map(z=>[span(z,d,y-.072),span(z,d+.004,y),span(z,d-.033,y+.036),span(z,.031,y+.039)]),c.seat,'cloth')
    }
    const height=pontoon?.301:.212
    m.grid(ends.map(z=>[span(z,.032,y+.025),span(z,.016,y+height),span(z,-.042,y+height+.023)]),c.seat,'cloth')
    if(m.near)m.tube(ends.map(z=>span(z,-.017,y+height+.025)),.018,c.accent,'cloth')
    for(const end of [a,b]){
      m.quad(span(end,d,p.floor),span(end,d,y+.013),span(end,0,y+.021),span(end,0,p.floor),c.base)
    }
  }
  if(m.near&&p.equipment.fit==='Picnic table'){
    const z=(a+b)/2
    m.beam([0,p.floor,z],[0,p.floor+.624,z],.034,c.rail)
    m.beam([0,p.floor+.618,z],[0,p.floor+.662,z],.227,c.wood,'wood',.227,17)
    for(const s of [-1,1])m.beam([s*.141,p.floor+.658,z],[s*.141,p.floor+.733,z],.024,c.accent)
  }
}

function dash(m,c){
  const {p}=m,[x,y,z]=p.wheel
  const narrow=p.layout==='centre'
  const mid=narrow?x:0,half=narrow?.351:p.beam*.342
  const divided=p.layout==='bowrider'
  const at=(s,front,h)=>{
    const u=mid+s*half
    return [u,h,z-.469+s*s*.115+(front?.011:.233)]
  }
  const bottom=Math.max(p.platform+.091,Math.min(y-.226,p.freeboard-.032))
  for(const [a,b] of divided?[[-1,-.332],[.332,1]]:[[-1,1]]){
    const points=[0,.25,.5,.75,1].map(t=>mix(a,b,t))
    const wood=c.classic?'wood':'paint'
    const main=c.classic?c.wood:c.base
    m.grid(points.map(t=>[at(t,true,bottom),at(t,true,y+.164),at(t,false,y+.159),at(t,false,y-.063)]),main,wood)
    for(const t of [a,b]){
      m.quad(at(t,true,bottom),at(t,true,y+.164),at(t,false,y+.159),at(t,false,bottom),main,wood)
      const q=at(t,false,bottom)
      m.box([q[0],(q[1]+p.platform)*.5,q[2]-.113],.049,q[1]-p.platform,.197,main,wood)
    }
    if(m.near)m.tube(points.map(t=>at(t,false,y+.141)),.022,c.rub,'flat')
  }
  if(!m.near)return
  if(narrow){
    for(const s of [-1,1]){
      const side=x+s*.341
      m.tube([[side,p.floor+.22,z-.311],[side,y+.21,z-.418],[side,y+.273,z-.286],
        [side,y+.211,z-.197],[side,p.floor+.114,z-.232]],.016,c.rail)
    }
  }else{
    const a=at(-.623,false,y+.063),w=p.beam*.151
    a[2]+=.02
    m.box(a,w,.149,.047,tint(c.base,.77),'flat',.019)
    m.box([a[0],a[1],a[2]+.014],w*.921,.126,.026,c.classic?c.wood:c.base,'paint')
    m.box([a[0],a[1]+.034,a[2]+.029],.081,.022,.017,ink.iron,'metal')
  }
  if(m.fine)for(const s of [-1,1]){
    const u=p.beam*.367*s,v=z+.352
    if(narrow)continue
    m.box([u,p.freeboard-.082,v],.141,.179,.719,c.base,'paint',.043)
    m.beam([u,p.freeboard-.014,v+.102],[u,p.freeboard+.018,v+.102],.054,ink.iron,'metal',.052,12)
    m.beam([u,p.freeboard+.018,v+.102],[u,p.freeboard+.022,v+.102],.042,ink.black,'flat',.042,12)
  }
}

function coachwork(m,c){
  const {p}=m
  const z=p.helm.p[2],aft=p.seats.at(-1).p[2],h=p.freeboard+.033
  const start=p.sections[p.layout==='side'?3:4].z
  function panel(a,b){
    if(b-a<.067)return
    const line=[0,.2,.41,.655,1].map(t=>mix(a,b,t))
    const width=t=>hullSection(p,t).x*.951
    m.grid(line.map(t=>[[-width(t),h,t],[0,h+.037,t],[width(t),h,t]]),c.wood,'wood')
    for(const t of [a,b]){
      const w=width(t)
      m.quad([-w,h,t],[w,h,t],[w*.846,p.floor,t],[-w*.846,p.floor,t],tint(c.wood,.86),'wood')
      if(m.near)m.beam([-w*.947,h,t],[w*.947,h,t],.014,c.rail)
    }
    if(m.fine){
      for(let i=-5;i<=5;i++){
        const col=i===0?ink.linen:tint(c.wood,.561)
        m.tube(line.map(t=>[width(t)*i/6,h+.042-.037*Math.abs(i/6),t]),i===0?.009:.004,col,'wood',4)
      }
    }
  }
  panel(start,z-.869)
  panel(aft+.338,p.stern-.042)
  if(p.layout==='double')panel(z+.287,z+.438)
  for(const s of [-1,1]){
    const rail=[start,z-.726,z,aft+.257,p.stern-.079].sort((a,b)=>a-b)
    m.grid(rail.map(t=>{
      const r=hullSection(p,t)
      return [[s*r.x*.963,r.y+.009,t],[s*r.x*.788,h+.049,t],[s*r.x*.768,h-.101,t]]
    }),c.wood,'wood')
    if(m.near){
      m.tube(rail.map(t=>[s*hullSection(p,t).x*.792,h+.043,t]),.025,c.rail)
      const span=p.stern-aft-.414
      if(span>.37){
        for(let i=0;i<6;i++)m.box([s*p.beam*.217,h+.05,aft+.417+i*.048],.177,.036,.029,c.rail,'metal',.009)
      }
      if(p.details.includes('fins')||p.equipment.fit==='Stern fins'){
        const a=aft+.368,b=p.stern-.104,x=s*p.beam*.334
        m.tri([x,h,a],[x,h,b],[x,h+.209,b],c.hull)
        m.beam([x,h,a],[x,h+.209,b],.016,c.rail)
      }
    }
  }
}

export const cabinTop=p=>p.layout==='aft'?p.roof-.284:p.roof

export function wheelhouseSpan(p,a,b){
  // Aft cabins almost fill a narrow boat. A small overhang at the
  // foredeck lets their side windows stay outside both seating rows.
  if(p.layout==='aft')return p.beam*.382
  return Math.min(p.beam*.408,1.59,hullSection(p,a).x*.915,hullSection(p,b).x*.935)
}

function passengerShelter(m,c){
  const {p}=m,barge=p.hull==='barge'
  const z=p.helm.p[2],a=barge?p.bow+.728:z-1.15,b=barge?z-1.11:p.seats.at(-1).p[2]+.519
  const h=cabinTop(p),w=wheelhouseSpan(p,a,b)
  const n=Math.max(2,Math.floor((b-a)/.882)),step=(b-a)/n
  for(const s of [-1,1]){
    if(barge){
      for(let j=0;j<n;j++){
        const k=a+(j+.5)*step
        if(m.near&&j%2===1){
          m.box([w*s,h-.434,k],.078,.757,step*.323,c.hull,'paint',.028)
          m.box([w*s,h-.771,k],.093,.052,step*.785,c.stripe,'paint')
        }
        if(m.fine&&j%2===0&&['Window boxes','Canal garden'].includes(p.equipment.fit)){
          const x=s*(w+.109)
          m.box([x,h-.761,k],.152,.133,.507,c.wood,'wood',.013)
          for(let i=0;i<6;i++){
            const q=k-.203+i*.0809
            m.beam([x,h-.699,q],[x+s*.022,h-.584,q],.009,0x486535,'flat')
            m.box([x+s*.026,h-.57-(i%2)*.026,q],.059,.044,.047,i%3?0xbb3c30:0xeec851,'flat')
          }
        }
      }
    }
    if(m.near){
      const x=w*s*.953
      for(let i=0;i<n;i++){
        const q=a+(i+.5)*step
        m.box([x,h-.793,q],.056,.102,step*.944,c.hull,'paint')
      }
    }
  }
  if(!m.near)return
  if(barge){
    for(let i=0;i<3;i++){
      const q=mix(a,b,(i+1)/4)
      m.beam([.436,h+.081,q],[.436,h+.179,q],.074,ink.bronze,'metal')
      m.beam([.436,h+.176,q],[.436,h+.211,q],.128,ink.bronze,'metal',.072,11)
    }
    const q=a+.421
    m.beam([-.572,h+.051,q],[-.572,h+.312,q],.074,p.equipment.fit==='Brass stove'?ink.bronze:ink.iron)
    m.beam([-.572,h+.306,q],[-.572,h+.358,q],.103,ink.black)
    if(p.equipment.fit==='Roof lockers')m.box([-.294,h+.163,(a+b)*.5],.396,.164,.852,c.base,'paint',.048)
  }else{
    const x=w*.604
    for(const s of [-1,1])m.box([x*s,h-.194,b-.086],.048,.289,.056,ink.iron,'metal')
    m.box([0,h-.164,b-.044],1.123,.191,.044,ink.black,'flat',.022)
    for(let i=0;i<6;i++)m.box([-.447+i*.171,h-.164,b-.016],.096,.072,.008,i===p.equipment.variant?c.stripe:c.hull)
  }
}

function afterdeck(m,c){
  const {p}=m,z=p.stern-.259
  if(p.details.includes('pylon')){
    m.beam([0,p.floor,z],[0,p.freeboard+.312,z],.031,c.rail)
    m.ring([0,p.freeboard+.304,z],[0,1,0],.052,.009,c.rail,'metal',12)
  }
  if(!m.near||!upholstered(p))return
  const end=p.seats.at(-1).p[2]+.373,space=p.stern-end-.111
  if(space>.411&&p.hull!=='classic'&&!['Cool box','Stern locker','Ski locker'].includes(p.equipment.fit)){
    const w=Math.min(hullSection(p,z).x*1.433,p.beam*.671)
    const h=Math.max(p.floor+.19,p.freeboard-.084)
    m.box([0,(p.floor+h)/2,end+space*.5],w,h-p.floor,space,c.base,'paint',.048)
    for(const s of [-1,1])m.box([s*w*.25,h+.059,end+space*.5],w*.49,.112,space*.97,c.seat,'cloth',.049)
  }
  if(p.equipment.fit==='Cocktail rail'){
    const x=p.beam*.381
    m.box([x,p.freeboard+.192,p.stern-.718],.207,.048,.818,c.wood,'wood',.019)
    for(let i=0;i<3;i++)m.beam([x,p.freeboard+.207,p.stern-.987+i*.211],
      [x,p.freeboard+.331,p.stern-.987+i*.211],.029,ink.linen,'paint',.041)
  }
}

export function leisureDeck(m,c){
  const {p}=m
  if(p.layout==='bench'||p.layout==='race')return
  if(p.layout==='bowrider'||p.hull==='pontoon'||p.key==='day')chaise(m,c)
  if(p.layout==='side'||p.layout==='bowrider'||p.layout==='centre'||p.layout==='double'||p.layout==='cuddy'||p.key==='day')dash(m,c)
  if(p.hull==='classic')coachwork(m,c)
  if(p.hull==='barge'&&p.layout==='aft'||p.key==='taxi'||p.key==='riverbus')passengerShelter(m,c)
  afterdeck(m,c)
}
