import {hospitality,hospitalityFront,hospitalityMark} from './hospitality.js'
import {specialty,specialtyFront,specialtyMark} from './specialty.js'
import {at,clamp,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {markets,marketMark} from './markets.js'

const white=0xf4e9cf,iron=0x303638,brass=0xc19657

function designs(rows,mark,detail){
  return rows.map(([role,id,title,draw,wall,material,trim,accent])=>({
    id,role,title,draw,wall,material,trim,accent,mark,detail,roof:iron,highStreet:true
  }))
}
export const shops=[...designs(markets,marketMark),...designs(specialty,specialtyMark,specialtyFront),
  ...designs(hospitality,hospitalityMark,hospitalityFront)]
const byTrade=new Map(shops.map(model=>[model.role,model]))

// Retain the regional detailing, awning, window tints and lamp circuit of
// the existing store. Only parcels with a known occupant can use a model.
export function shopModel(tags,role,{w,d},code){
  const m=byTrade.get(role)
  if(!m||w<8.5||d<7.24||w*d<96||tags.historic||!(+tags['building:levels']>=2))return
  if(!['flat','gabled','hipped'].includes(tags['roof:shape']))return
  if(m.id==='hotel')return w>=10&&d>=10&&w*d>=188&&+tags['building:levels']>=3&&code%3!==2?m:undefined
  if(m.id==='supermarket')return w>=18&&d>=12&&w*d>=334&&code%3!==2?m:undefined
  if(+tags['building:levels']>6||w>33||d>30||code%3===1)return
  if(m.id==='restaurant'&&(w<12||w*d<188||(code>>>3)%4!==1))return
  if(m.id==='coffeehouse'&&(w>23||(code>>>4)%2))return
  if(m.id==='pub'&&+tags['building:levels']>4)return
  if(m.id==='cycle-shop'&&w*d<127)return
  if(m.id==='jazz-bar'&&(w*d<133||code%4!==2))return
  return m
}

function emblem(tile,model,{q,u,y,mid,dw,len}){
  const {id,trim}=model,n=tile.near
  const side=mid>len*.5?-1:1
  const centre=mid+side*Math.min(dw*.5+1.276,(side===1?len-mid:mid)*.631)
  const pt=(x,z,h)=>at(q(centre+x,z),y+3.954+h)
  const bar=(x,h,X,H,r,c)=>n.beam(pt(x,1.208,h),pt(X,1.208,H),r,c,T.enamel,6,r,true)
  const disc=(x,h,r,t,c)=>{
    const pos=i=>pt(x+r*Math.cos(TAU*i/14),1.208,h+r*Math.sin(TAU*i/14))
    for(let i=0;i<14;i++)n.beam(pos(i),pos(i+1),t,c,T.enamel,5)
  }
  const dot=(x,h,r,c)=>n.beam(pt(x,1.155,h),pt(x,1.247,h),r,c,T.enamel,12,r,true)
  const box=(x,h,w,H,c)=>n.box(q(centre+x,1.219),y+3.954+h-H*.5,w,H,.09,c,T.enamel,u,true)
  // Project the emblem above the shop's existing awning. Leave the
  // original house number and the entire sign text visible from below.
  n.beam(pt(0,.041,.671),pt(0,1.219,.671),.046,iron,T.metal,6)
  n.beam(pt(0,.092,.994),pt(0,.647,.671),.047,iron,T.metal,6)
  n.beam(pt(0,1.143,.698),pt(0,1.143,.401),.042,iron,T.metal,6)
  n.beam(pt(0,1.043,0),pt(0,1.173,0),.544,trim,T.enamel,16,.544,true)
  disc(0,0,.506,.039,brass)
  model.mark({id,bar,dot,disc,box})
}

export function shopWall(tile,model,wall){
  const {q,u,y,top,len,cols,front,mid,dw,levels,dy}=wall
  const {id,trim,accent}=model,m=tile.base,n=tile.near
  const band=(x,z,h,w,d,H,c,t=T.enamel)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const cap=top-y,step=len/cols
  const stone=id==='bakery',large=id==='supermarket',green=id==='florist'
  band(len/2,.144,cap-.337,len+.232,.429,.343,trim)
  band(len/2,.282,cap-.162,len+.267,.163,.087,accent)
  if(!front)return
  emblem(tile,model,wall)
  model.detail?.(model,wall,band,n,pt)
  for(const s of [-1,1]){
    const x=len*.5+s*(len*.5-.165)
    band(x,.118,.046,.281,.317,cap-.262,trim,stone?T.brick:T.woodwork)
    band(x,.222,0,.374,.322,.437,accent,T.ashlar)
    if(stone||id==='butcher'){
      for(let h=.611;h<cap-.644;h+=.967)band(x,.237,h,.333,.207,.272,accent,T.quoin)
    }
    if(large)band(x-s*.293,.146,.136,.174,.287,cap-.327,accent,T.enamel)
  }
  const length=clamp(len*.651,6.754,16.832)
  const a=clamp(mid,length*.5+.12,len-length*.5-.12)
  for(let i=0;i<cols;i++){
    const x=step*(i+.5)
    const room=Math.abs(x-mid)-dw*.5
    const pane=Math.min(step-.5,3.5)
    if(room>pane*.5+.24){
      const t=id==='butcher'?T.azulejo:large?T.enamel:T.woodwork
      band(x,.141,.057,pane+.174,.371,.319,trim,t)
      for(const k of [-1,1])band(x+k*(pane*.5+.056),.12,.077,.107,.317,2.269,trim)
      if(id==='butcher')for(let j=0;j<10;j++){
        const X=x+(j-4.5)*pane*.1
        n.box(q(X,.349),y+.164,pane*.1,.147,.045,j%2?white:trim,T.azulejo,u,true)
      }
    }
    if(i%2===1&&large)band(x-step*.5,.136,dy+.117,.274,.386,cap-dy-.326,white,T.precast)
    if(i%2===1&&stone)band(x-step*.5,.089,dy+.263,.213,.279,cap-dy-.342,accent,T.ashlar)
    if(green){
      const b=dy+.312
      band(x,.311,b-.152,step*.796,.556,.294,trim,T.wood)
      for(let j=0;j<5;j++){
        const X=x+(j-2)*step*.144,z=.479
        n.pole(q(X,z),y+b+.076,.28,.242,j%2?0x57824c:0x3f6d41,T.leaf,6,.294)
        n.pole(q(X,z),y+b+.319,.141,.141,j%3?accent:0xecd263,T.leaf,5,.043)
      }
    }
  }
  if(large){
    band(a,.616,dy+.143,length,1.288,.317,trim,T.siding)
    band(a,1.23,dy+.169,length,.186,.119,accent)
    for(let level=2;level<levels;level++)band(len*.5,.193,dy*level+.017,len-.142,.613,.27,trim)
  }else if(id==='gelato'){
    for(let i=0;i<cols;i++){
      const x=step*(i+.5)
      for(let j=0;j<8;j++){
        const node=i=>pt(x+.824*Math.cos(i*TAU/16),.181,dy+.319-.224*Math.sin(i*TAU/16))
        n.beam(node(j),node(j+1),.091,j%2?white:accent,T.enamel,6)
      }
    }
  }else if(id==='greengrocer'){
    // The hood and diagonal struts sit above the individual window cuts.
    for(let i=0;i<cols;i++){
      const x=step*(i+.5)
      for(let j=0;j<6;j++)band(x+step*(j-2.5)/6,.497,dy+.165,step/6,.971,.159,j%2?trim:accent,T.awning)
      n.beam(pt(x,.117,dy-.037),pt(x,.853,dy+.246),.046,iron,T.metal,5)
    }
  }
}

// The joinery profiles share the opening width and both latch poses.
export function shopLeaf(id,box,c,z,w,m){
  const model=shops.find(v=>v.id===id)
  if(!model)return
  const {trim,accent}=model
  const broad=id==='supermarket'||id==='butcher'||id==='electronics'
  const light=id==='gelato'||id==='florist'||id==='tailor'||id==='jeweller'||id==='pub'||id==='restaurant'
  const span=w-.366
  box(c,z,.116,span,.187,.029,accent,T.woodwork)
  if(id==='hotel'||id==='jazz-bar'){
    for(let i=-2;i<=2;i++){
      const x=c+i*.234,base=id==='hotel'?.451:.454+Math.abs(i)*.198
      box(x,z,base,.179,2.036-base,.032,0x8da6ac,T.frosted)
      box(x,z*1.26,base-.091,.203,.093,.019,accent,T.brass)
    }
    box(c,z*1.293,.322,span,.082,.036,accent,T.brass)
  }else if(id==='cycle-shop'){
    m.beam([c,1.519,z*.6],[c,1.519,z*1.13],.539,0x86abab,T.frosted,16,.539,true)
    for(let i=0;i<12;i++){
      const angle=TAU*i/12
      m.beam([c,1.519,z*1.467],[c+.558*Math.cos(angle),1.519+.558*Math.sin(angle),z*1.467],.016,accent,T.metal,5)
    }
    box(c,z,.392,span,.192,.029,accent,T.treadPlate)
  }else if(id==='laundrette'){
    const circle=(r,Z,col)=>m.beam([c,1.507,z*.74],[c,1.507,z*Z],r,col,T.enamel,16,r,true)
    circle(.49,1.131,accent)
    circle(.389,1.354,0x74a6b4)
    box(c,z,.399,span,.431,.041,white,T.louver)
  }else if(id==='barber'){
    box(c,z,1.061,span-.081,1.021,.036,0xd7dad5,T.frosted)
    for(let j=-3;j<=3;j++)m.beam([c+j*.143-.074,.356,z*1.326],[c+j*.143+.074,.752,z*1.326],.052,j%2?accent:white,T.enamel,5)
  }else if(broad){
    box(c,z,.331,span,1.842,.033,0x8ea3aa,T.partitionGlass)
    for(const h of [.814,1.569])box(c,z*1.247,h,span,.11,.042,trim,T.enamel)
    if(id==='electronics')for(let j=-3;j<=3;j++)box(c+j*.158,z*1.432,1.56,.109,.136,.032,accent,T.light)
    if(id==='butcher')for(let i=0;i<10;i++)box(c+(i-4.5)*span*.1,z*1.423,1.566,span*.1,.122,.022,i%2?trim:white,T.enamel)
  }else{
    const cells=light?3:2
    for(let i=0;i<cells;i++){
      const x=c+(i-(cells-1)*.5)*span/cells
      box(x,z,.389,span/cells-.059,.472,.029,accent,T.woodwork)
      box(x,z,1.069,span/cells-.066,1.035,.031,0xadc3c1,T.frosted)
      if(light)box(x,z*1.367,1.789,span/cells-.036,.048,.03,accent,T.woodwork)
    }
  }
  box(c,z,2.143,w-.178,.073,.028,accent,T.woodwork)
  return trim
}
