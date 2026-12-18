import {clamp,mix} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'

function burgee(m,c,p,d=.42){
  const [x,y,z]=p
  m.tri([x,y,z],[x,y-.22,z],[x+.078,y-.106,z+d],c.stripe,'cloth')
  if(m.near)m.tri([x+.002,y-.044,z],[x+.002,y-.177,z],[x+.048,y-.106,z+d*.543],c.hull,'cloth')
}

function auxiliary(m,c){
  const {p}=m
  const gaff=p.details.includes('gaff')
  const wood=gaff?c.wood:ink.steel
  const z=-p.length*.216,y=p.height-.019
  const cloth=p.equipment.fit==='Tan sailcloth'?0xc49061:p.equipment.fit==='Canvas boom'?c.hull:ink.linen
  const mast=[0,y,z+.146],foot=[0,p.freeboard,z]
  const boomY=p.platform+1.838
  const end=[0,boomY+.112,p.stern-1.452]
  m.beam(foot,mast,.086,wood,gaff?'wood':'metal',.038,11)
  m.beam([0,boomY,z],end,.059,wood,'metal',.047)
  if(gaff){
    const peak=[0,y-.364,1.45]
    m.beam([0,y-2.079,z+.098],peak,.042,wood,'wood',.028,7)
    m.beam(peak,mast,.008,ink.rope,'cloth',.008,4)
    m.beam(peak,[0,boomY+.116,end[2]],.009,ink.rope,'cloth',.009,4)
  }
  const tie=[0,p.sections[1].y,p.bow+.284]
  m.beam(tie,mast,.012,ink.steel,'metal',.009,5)
  m.beam([0,p.sections[9].y,p.stern-.295],mast,.012,ink.steel,'metal',.009,5)
  const spreaderY=y*.648
  m.beam([-.82,spreaderY,z+.086],[.82,spreaderY,z+.086],.021,c.rail)
  for(const s of [-1,1]){
    const anchor=[s*p.beam*.414,p.freeboard+.026,z+.578]
    const arm=[s*.81,spreaderY,z+.086]
    m.tube([anchor,arm,mast],.008,c.rail,'metal',4)
    if(m.near){
      m.beam([anchor[0],anchor[1],z+.29],[0,spreaderY,z+.094],.009,ink.rope,'cloth',.009,4)
      for(let i=0;i<4;i++){
        const h=p.freeboard+.479+i*.274
        m.beam([s*.014,h,z+.008],[s*.227,h,z+.008],.012,ink.steel)
      }
    }
  }
  // Sail bundles are lashed to both spars. These auxiliaries have a
  // working motor, so a parked boat never displays an unsupported sail.
  const at=t=>[0,boomY+.133+t*.107,mix(z+.102,end[2]-.097,t)]
  m.tube([at(0),at(.141),at(.65),at(.91),at(1)],[.065,.105,.133,.097,.063],cloth,'cloth',10)
  if(m.near){
    for(let i=1;i<=6;i++){
      const t=i/7
      m.ring(at(t),[0,0,1],.11+Math.sin(t*Math.PI)*.028,.008,c.rub,'cloth',10)
    }
    const atStay=t=>[0,mix(tie[1],y,t),mix(tie[2],mast[2],t)]
    m.tube([atStay(.041),atStay(.131),atStay(.57),atStay(.858)],[.061,.081,.044,.021],cloth,'cloth',8)
    m.beam([0,boomY+.095,end[2]],[0,boomY-1,end[2]+.33],.011,ink.rope)
    m.beam([0,boomY-1,end[2]+.33],[0,p.floor,end[2]+.33],.023,c.rail)
  }
  burgee(m,c,[0,y-.063,mast[2]],.597)
}

function photovoltaic(m,x,y,z,w,d){
  m.box([x,y,z],w,.044,d,ink.steel,'metal',.025)
  const n=m.fine?4+m.p.equipment.variant:2,rows=m.fine?8:2
  for(let i=0;i<n;i++)for(let j=0;j<rows;j++){
    const q=x+w*((i+.5)/n-.5),b=z+d*((j+.5)/rows-.5)
    m.box([q,y+.024,b],w/n-.013,.009,d/rows-.012,(i+j)%3?0x203b54:0x263f62)
  }
}

function radar(m,c,x,y,z){
  m.beam([x,y,z],[x,y+.147,z],.122,ink.iron,'metal',.063)
  const axis=[x,y+.171,z],rotor=m.part('radar',axis)
  rotor.box(axis,.721,.081,.103,ink.linen,'paint',.028)
  if(m.near)for(const s of [-1,1]){
    rotor.box([x+s*.305,y+.171,z],.051,.083,.106,c.hull)
  }
}
function beacon(m,c,z){
  const {p}=m,house=p.layout==='house',covered=house||p.layout==='centre'||p.layout==='bridge'
  const x=covered?0:-p.beam*.281
  const start=covered?p.roof+.029:p.floor
  const top=p.height-.106,w=p.beam*.201
  const steel=p.details.includes('timber')?c.wood:ink.iron
  m.beam([x,start,z],[x,top,z+.122],.041,steel,'metal',.024)
  m.beam([x-w,top-.326,z+.097],[x+w,top-.326,z+.097],.022,c.rail)
  if(p.details.includes('radar'))radar(m,c,x,top-.268,z+.035)
  else burgee(m,c,[x,top-.063,z+.118])
  if(!m.near)return
  for(const side of [-1,1]){
    const end=[x+w*side,top-.326,z+.097]
    m.beam([x,mix(start,top,.38),z+.053],end,.012,c.rail)
    if(side<0)m.beam(end,[end[0],top+.032,end[2]+.077],.009,c.rail,'metal',.005,5)
    else m.box([end[0],end[1]+.042,end[2]],.082,.079,.083,ink.linen,'paint',.022)
  }
  m.beam([x,top,z+.122],[x,top+.072,z+.122],.031,ink.linen,'lamp',.029)
  if(p.details.includes('rescue')){
    for(const s of [-1,1]){
      const q=x+s*.283
      m.box([q,start+.066,z-.24],.162,.052,.136,ink.iron,'metal')
      m.beam([q,start+.092,z-.24],[q,start+.176,z-.24],.064,0x2173a7,'paint',.057,10)
    }
  }
}

function overhead(m,c,a,b,w,hard){
  const {p}=m,h=p.roof
  const wide=p.layout!=='centre'
  const low=(x,z)=>[x,wide&&p.layout!=='bridge'?p.freeboard-.066:p.platform,z]
  for(const s of [-1,1]){
    const x=w*s*.928
    const front=[x,h,a+.143],back=[x,h,b-.154]
    const legs=wide?[low(s*p.beam*.451,a+.241),low(s*p.beam*.432,b-.188)]:[
      low(s*w*.84,a+.307),low(s*w*.84,b-.231)]
    m.tube([legs[0],front,back,legs[1]],hard?.031:.021,c.rail)
    if(m.near){
      const dx=x*.98
      m.beam([dx,h-.133,a+.161],[dx,h-.133,b-.181],.017,c.rail)
      m.beam([x,h-.709,legs[1][2]],[x,h-.131,b-.529],.015,c.rail)
    }
  }
  if(hard){
    m.box([0,h+.017,(a+b)/2],w*2,.089,b-a,c.base,'paint',.09)
    m.box([0,h+.061,(a+b)/2],w*1.91,.022,b-a-.066,c.hull,'paint',.035)
  }else{
    const strips=[a,mix(a,b,.287),mix(a,b,.638),b]
    for(let i=1;i<strips.length;i++){
      const row=z=>[[-w,h,z],[-w*.617,h+.056,z],[0,h+.077,z],[w*.617,h+.056,z],[w,h,z]]
      m.grid([row(strips[i-1]),row(strips[i])],i===2&&c.variant%2?c.base:c.hull,'cloth')
      if(m.near)m.tube(row(strips[i]),.014,c.rail)
    }
    for(const s of [-1,1])m.quad([w*s,h,a],[w*s,h,b],[w*s,h-.093,b],[w*s,h-.093,a],c.hull,'cloth')
  }
}

function rack(m,c,z){
  const {p}=m,w=p.beam*.358,h=p.roof
  const tower=p.details.includes('tower')
  const span=tower?.738:.366
  for(const s of [-1,1]){
    const base=s*p.beam*.408
    const a=[s*w,h,z+.122],b=[s*w,h,z+.122-span*.465]
    const foot=[base,p.freeboard-.066,z+span*.164]
    const toe=[base,p.freeboard-.066,z-span]
    m.tube([foot,a,b,toe],tower?.033:.046,c.rail)
    if(m.near){
      m.beam([base,p.freeboard-.064,z+span*.019],[s*w,h,z-.021],.013,ink.iron)
      m.box([s*w,h-.154,z+.009],.108,.153,.128,c.accent,'metal',.021)
    }
    if(!tower)continue
    if(m.near){
      const at=q=>[s*w*.819,h-.077,q]
      m.beam(at(z-.16),at(z+.103),.066,ink.iron)
      m.beam(at(z+.094),at(z+.126),.074,c.rail)
    }
    if(p.equipment.fit==='Slalom ski'&&s<0)continue
    const x=s*p.beam*.445,y=h-.352
    m.beam([s*w,y,z],[x,y,z],.026,c.rail)
    const half=p.equipment.fit==='Slalom ski'?.811:.695
    const points=[[-1,.052],[-.91,.124],[-.39,.17],[.461,.173],[.934,.116],[1,.049]].map(([d,w])=>{
      const bend=.067*d*d
      return [[x-s*w*.361,y-w+bend,z+d*half],[x+s*w*.361,y+w+bend,z+d*half]]
    })
    m.grid(points,s>0?c.accent:c.stripe)
    if(m.near)for(const d of [-.31,.31]){
      m.box([x-s*.068,y+.023,z+d],.063,.085,.159,ink.black,'flat',.014)
    }
  }
  m.beam([-w,h,z+.118],[w,h,z+.118],.033,c.rail)
  if(tower){
    m.beam([-w,h,z-.207],[w,h,z-.207],.026,c.rail)
    m.beam([0,h,z+.12],[0,h+.106,z+.109],.024,ink.steel)
    m.ring([0,h+.108,z+.109],[0,1,0],.046,.009,c.rail,'metal',10)
  }else{
    m.box([0,h+.023,z],w*1.95,.064,.297,c.base,'paint',.031)
    if(m.near)radar(m,c,0,h+.063,z)
  }
}

function upperDeck(m,c){
  const {p}=m,z=p.helm.p[2],end=p.seats.at(-1).p[2]+.631
  overhead(m,c,z-.912,end-.178,p.beam*.341,true)
  for(const s of [-1,1]){
    const x=p.beam*.357*s,h=p.platform+.542
    m.tube([[x,p.platform,z-1],[x,h,z-.87],[x,h,end-.085],[x,p.platform,end-.085]],.024,c.rail)
    if(m.near){
      m.beam([x,p.platform,z+.424],[x,h,z+.424],.017,c.rail)
      const y=p.platform+.174
      m.box([x,y,(z+end-.911)/2],.044,.324,end-z+.813,c.hull,'paint')
    }
  }
  if(m.near){
    const x=-p.beam*.154
    for(const s of [-1,1])m.tube([[x+s*.219,p.floor,end+.34],[x+s*.219,p.platform+.264,end+.123],
      [x+s*.219,p.platform+.264,end-.128],[x+s*.219,p.platform+.011,end-.128]],.021,c.rail)
    for(let i=1;i<7;i++)m.box([x,mix(p.floor,p.platform,i/7),end+.344-.201*i/7],.453,.047,.116,c.wood,'wood')
    m.box([p.beam*.17,p.floor+.689,end+.049],.567,1.389,.043,c.base,'paint',.018)
    m.box([p.beam*.17,p.floor+1.051,end+.076],.446,.483,.024,ink.glass)
  }
}

export function rigging(m,c){
  const {p}=m,has=k=>p.details.includes(k),z=p.helm.p[2]
  if(has('furled'))auxiliary(m,c)
  if(p.layout==='bridge')upperDeck(m,c)
  else if(has('top'))overhead(m,c,z-1.167,z+.667,p.beam*.328,true)
  else if((has('canopy')&&p.layout!=='race'||has('roof')&&p.hull==='pontoon'))
    overhead(m,c,z-.828,Math.min(z+1.746,p.stern-.221),p.beam*.416,has('roof'))
  if(has('cage'))overhead(m,c,z-.864,z+.923,p.beam*.444,false)
  if(has('arch')||has('tower'))rack(m,c,z+.49)
  if((has('mast')||has('radar'))&&!has('furled'))beacon(m,c,z-.232)
  if(has('solar')){
    const roof=p.roof+.128
    if(p.layout==='bridge')photovoltaic(m,0,roof,z+1.03,1.9,1.57)
    else photovoltaic(m,0,roof,z+.518,1.931,2.376)
  }
}
