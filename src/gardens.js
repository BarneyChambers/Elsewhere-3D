import {grounds} from './grounds.js'
import {T} from './mesh.js'
import {add,at,sub,dot,dir,dist2,normal,hash,scale,rect,TAU} from './geo.js'
import {boundary,wallStyle,obstructed} from './boundaries.js'
import {yardSale} from './yard-sale.js'
import {plot} from './plots.js'
import {portico} from './frontage.js'
import {gardenProps} from './garden-props.js'
import {bush,weeds} from './flora.js'

function roomFor(tile,g,p,u,w,d,margin=.21){
  for(const pos of [...rect(p,u,w,d),p]){
    if(!g.clear(pos,margin)||obstructed(tile,pos,margin))return false
    if(tile.vehicles.some(v=>dist2(v.p,pos)<6.25))return false
  }
  if(tile.scenery.some(v=>dist2(v.p,p)<.72*(w+d)**2*.25))return false
  return true
}
function prop(tile,g,key,p,u,loot=null){
  const [w,h,d]=gardenProps[key],y=tile.h(p)
  if(!roomFor(tile,g,p,u,w,d))return false
  if(rect(p,u,w,d).some(v=>Math.abs(tile.h(v)-y)>.154))return false
  const tone=g.r.pick([0xc6bfb8,0xb0a798,0xccd0c2,0xbdb3a4,0xdcc3a3])
  tile.prop(key,p,u,y,tone)
  tile.shadows.push([p,w*.71+.25,d*.72+.26,Math.atan2(u[1],u[0])])
  if(key!=='rose'&&key!=='rucksack'&&key!=='case'){
    tile.obstacle(p,u,w,d,y,h)
    for(let i=1;i<=4;i++)tile.solids.at(-i).garden=true
    tile.yardSpace.push([p,w*.49,d*.49,u])
  }
  if(loot){
    // A second toolbox, barrow or pack may be sitting behind the house.
    const site=dot(sub(p,g.o),g.out)>0?'/front/':'/'
    tile.loot(g.id+site+key,add(p,normal(u),-d*.52),y+Math.min(h*.77,1.18),loot[0],loot[1])
  }
  return true
}
function blossom(n,p,y,axis,c){
  // Shallow bowl of petals. Fold a pair of leaves around the stem so
  // adjacent rows are distinct even when viewed along their length.
  const u=normal(axis)
  for(const s of [-1,1]){
    const tip=add(p,axis,s*.111)
    n.quad(at(p,y-.203),at(add(add(p,axis,s*.077),u,.042),y-.13),at(tip,y-.085),
      at(add(add(p,axis,s*.066),u,-.029),y-.159),0x588339,T.cloth)
  }
  for(let k=0;k<7;k++){
    const v=dir(Math.atan2(axis[1],axis[0])+k*TAU/7),r=normal(v),tip=add(p,v,.071)
    const z=y+.044+.01*(k%3)
    n.quad(at(add(p,r,-.011),y),at(add(tip,r,-.029),z),at(add(tip,r,.029),z+.01),
      at(add(p,r,.011),y+.009),scale(c,1.12-.084*(k%4)),T.cloth)
  }
  n.pole(p,y+.003,.036,.024,0xc18826,T.clay,6,.016)
}
function gardenBed(tile,g,x,z,w){
  const {q,u,r,out}=g
  const p=q(x,z),y=tile.h(p),d=.827,n=tile.near
  if(!roomFor(tile,g,p,u,w,d,.19))return
  const trim=r.pick([0x946341,0xb55c35,0x885439,0xa8835d])
  for(const s of [-1,1]){
    n.box(add(p,out,s*d*.5),y-.196,w,.412,.092,trim,T.wood,u)
    n.box(add(p,u,s*w*.5),y-.19,.062,.412,d,trim,T.wood,u)
  }
  tile.base.box(p,y-.167,w-.06,.37,d-.08,0x513525,T.gravel,u)
  tile.shadows.push([p,w*.72,d*.97,Math.atan2(u[1],u[0])])
  tile.yardSpace.push([p,w*.5,.46,u])
  const tint=r.pick([0xcd421c,0xf7b42f,0xf1dfa0,0xcc482a])
  for(let i=-w*.5+.19;i<w*.5;i+=.24){
    const a=q(x+i,z+r(-.24,.24)),h=r(.281,.56),axis=dir(r()*TAU)
    n.panel(a,axis,y+.18,.56,h,0x809739,T.leaf)
    n.panel(a,normal(axis),y+.18,.65,h*1.26,0x668037,T.weeds)
    if(r()<.74){
      n.pole(a,y+.17,h,.012,0x717a32,T.solid,3)
      blossom(n,a,y+.169+h,axis,scale(tint,r(.8,1.13)))
    }
  }
  tile.loot(g.id+'/plot/'+(x<0?'left':'right'),p,y+.47,'crops','Overgrown vegetable bed')
}
function clothesline(tile,g,p){
  const {u,r,out}=g
  const length=Math.min(g.wide*.68,4.6)
  if(length<2.4||!roomFor(tile,g,p,u,length,.95))return
  const y=tile.h(p),a=add(p,u,-length*.5),b=add(p,u,length*.5)
  const m=tile.base,n=tile.near
  for(const q of [a,b]){
    m.pole(q,tile.h(q)-.12,y-tile.h(q)+2.24,.061,0x705038,T.wood,5)
    n.box(q,y+1.91,.086,.1,.59,0x906548,T.wood,u)
    tile.solid(q,q,y-.08,2.11,null,.071);tile.solids.at(-1).garden=true
  }
  const lift=t=>y+2.04-.62*t*(1-t)
  for(let i=0;i<8;i++){
    const knot=k=>at(add(a,u,k/8*length),lift(k/8))
    n.beam(knot(i),knot(i+1),.013,0x5a4a36,T.solid,3)
  }
  for(let x=.28;x<length-.51;x+=.789){
    if(r()<.21)continue
    const c=r.pick([0xf4da9e,0x30636e,0xb82a1d,0xf4d2a3,0xb78c49]),w=r(.449,.687),h=r(.58,1.27)
    const left=add(a,u,x),right=add(a,u,x+w)
    const low=(q,x)=>at(add(q,out,.177+.065*Math.sin(x*7.7)),lift(x/length)-h)
    m.quad(low(left,x),low(right,x+w),at(right,lift((x+w)/length)),at(left,lift(x/length)),c,T.cloth)
    for(const d of [x+.032,x+w-.032])n.box(add(a,u,d),lift(d/length)-.074,.033,.11,.052,0xd2a062,T.wood,u)
  }
}
function backGarden(tile,g){
  const {q,r,u,facing,back,wide,id}=g
  if(wide<4.5)return
  const kind=hash(id+'/rear',tile.seed)%9
  const jobs=[
    ['shed','tools','Garden shed'],['swing'],['picnic','food','Picnic supplies'],['trunk','garden','Deck chest'],
    ['barrow','tools','Wheelbarrow'],['compost','garden','Compost bin'],['grill','food','Backyard grill'],
    ['tent','bag','Makeshift shelter']
  ]
  if(kind===8){clothesline(tile,g,q(0,back-2.8));return}
  const [key,loot,name]=jobs[kind],left=r()<.5?-1:1
  const p=q(wide*.178*left,back-2.56)
  if(!prop(tile,g,key,p,facing,loot?[loot,name]:null))return
  const y=tile.h(p)
  if(key==='shed'){
    tile.base.box(p,y-.19,2.54,.192,2.27,0x866750,T.wood,u)
    prop(tile,g,'hose',add(p,u,1.78),u,['parts','Garden hose'])
  }else if(key==='tent'){
    prop(tile,g,'rucksack',add(p,u,1.7),u,['bag','Hiking pack'])
  }
}
// Estate gates, clipped bay trees in paired urns and maintained paths
// share a street palette. A productive small yard favours a water butt,
// laundry, a kitchen plot or a hand cart. All use the normal plot tests.
function gardenFeature(tile,g,p,urn,palette){
  const {u}=g
  if(!roomFor(tile,g,p,u,.695,.695))return
  const y=tile.h(p),m=tile.base,n=tile.near
  if(urn){
    const c=[0xbda787,0xc9b792,0x98735d][palette]
    m.pole(p,y-.132,.584,.217,c,T.ashlar,8,.338)
    n.pole(p,y+.448,.074,.358,scale(c,1.09),T.slab,8)
    m.pole(p,y+.44,.457,.041,0x5d4532,T.bark,5,.041,false)
    // Plant a matched pair at each gate, varying the crown from the
    // next house without touching the seed stream for the yard plan.
    const form=hash(g.id+'/bay',tile.seed)%5
    const green=[0x516b31,0x506b44,0x7a8039,0x475a35,0x405f46][form]
    const spread=[.33,.31,.267,.26,.25][form],neck=[.27,.16,.23,.108,.196][form],tip=[.19,.072,.145,.197,.069][form]
    const shoulder=[1.24,1.08,1.36,1.17,1.24][form]
    m.pole(p,y+.793,shoulder-.793,neck,scale(green,.84),T.hedge,8,spread,'base')
    m.pole(p,y+shoulder,1.58-shoulder,spread,green,T.hedge,8,tip,true)
    const radius=z=>z<shoulder?neck+(spread-neck)*(z-.793)/(shoulder-.793):
      spread+(tip-spread)*Math.min(1,(z-shoulder)/(1.58-shoulder))
    for(let i=0;i<12;i++){
      const d=dir(i*2.4+form),v=normal(d),f=(i+.5)/12
      const top=1.01+f*.66
      const a=add(p,d,radius(top-.28)*.91),b=add(p,d,radius(top)+.037)
      n.quad(at(add(a,v,-.087),y+top-.31),at(add(a,v,.087),y+top-.31),
        at(add(b,v,.141),y+top),at(add(b,v,-.141),y+top),
        scale(green,.94+f*.37),T.leaf,1,1,[d[0],.25+f*.7,d[1]],8)
    }
  }else{
    const c=[0x346461,0x7d4e37,0x375973][palette]
    m.pole(p,y-.092,1.038,.306,c,T.metal,9,.331)
    for(const h of [.071,.362,.685,.924])n.pole(p,y+h,.042,.342,scale(c,.678),T.metal,9)
    n.pole(p,y+.94,.042,.302,0x4d504f,T.metal,9)
    n.pole(add(p,u,.159),y+.976,.041,.072,0x36393a,T.solid,6)
  }
  tile.shadows.push([p,.54,.53,0])
  tile.yardSpace.push([p,.358,.358,u])
  tile.solid(p,p,y-.09,urn?1.713:1.08,null,.327)
  tile.solids.at(-1).garden=true
}

function frontage(tile,g,d){
  const {q,id,u,front,lx,rx,r,gateX,corridor,wide,left,right,aim}=g
  const style=wallStyle(r)
  if(front<.86)return
  const modest=wide<9.94,open=r()<(d.tier<0?.221:d.tier>0?.054:.116)
  const palette=hash(g.f.tags['addr:street']||id,tile.seed)%3
  if(d.tier>0){
    style.kind=['iron','stone','hedge'][palette];style.h=palette===0?1.34:1.104
    style.color=[0x9e745e,0xb4a387,0x455b2a][palette]
  }else if(d.tier<0){
    style.kind=palette===1?'picket':'rail';style.h=modest?.735:.829
    style.color=[0x675343,0x7d7669,0x655b50][palette]
  }
  const sides=[[-1,lx,left],[1,rx,right]]
  for(const [s,edge,wall] of sides){
    const gate=d.bay*s>0?d.bay+s*2.394:gateX+s*(corridor+.233)
    const end=edge-s*.254
    if(!open&&(end-gate)*s>.69)boundary(tile,g,q(gate,front),q(end,front),style,true)
    if(d.tier>0&&front>2.41)gardenFeature(tile,g,q(gate+s*.579,front-.972),true,palette)
    if(d.tier<0&&front>3.27&&d.bay*s<=0&&hash(id+'/water/'+s,tile.seed)%3===0)
      gardenFeature(tile,g,q(wall-s*.587,.664),false,palette)
    if(front>2.1){
      const z=Math.min(1.41,front*.41),start=aim*z+s*(corridor+.43),space=(wall-start)*s
      const n=Math.min(4,Math.floor(space/1.04))
      if(n>0&&r()<.74){
        for(let k=0;k<n;k++){
          const p=q(start+s*(k+.5)*space/n,z)
          if(g.clear(p,.35)&&!obstructed(tile,p,.42))bush(tile,p,r,r(.61,1.26),false,g.canopy)
        }
      }
      if(front>4&&r()<(d.tier<0?.576:.34)){
        const x=(gate+end)*.5,z=front-1.53
        if((end-gate)*s>2.57)gardenBed(tile,g,x,z,Math.min(3.54,(end-gate)*s-.65))
      }
    }
    if(!open&&front>1.7&&r()<.84)boundary(tile,g,q(end,front),q(end,modest?-1.16:g.back*.85),style)
  }
  if(!open&&r()<.73){
    const rear=g.rear
    boundary(tile,g,q(lx,rear),q(rx,rear),style.kind==='hedge'?style:{...style,kind:'rail'})
    if(r()<.57)boundary(tile,g,q(rx,rear),q(rx,g.back+.3),style)
  }
  if(front>2.55&&wide>4){
    const s=r()<.5?-1:1,p=q(aim*front+s*(corridor+1.43),front*.56)
    const list=[['mower','parts','Abandoned mower'],['rose'],['barrow','tools','Garden tools'],['case','bag','Travel case'],['grill','food','Garden grill']]
    const [key,loot,label]=list[hash(id+'/frontprop',tile.seed)%list.length]
    const angle=Math.atan2(u[1],u[0])+r(-.58,.58)
    if(prop(tile,g,key,p,dir(angle),loot?[loot,label]:null)){
      if(key==='case')prop(tile,g,'rucksack',add(p,u,.662),u,['bag','Traveller’s rucksack'])
      weeds(tile,add(p,u,.55),r,.267,.67)
    }
  }
}
export function gardens(tile){
  tile.yardSpace=[]
  for(const f of tile.fs)if(f.kind==='area'&&f.tags.landuse==='religious')grounds(tile,f)
  for(const d of tile.doors){
    if(tile.ids.get(d.id)?.split||tile.ids.get(d.id)?.ghost)continue
    const g=plot(tile,d)
    if(!g)continue
    if(!d.fittedPortal)portico(tile,g,d)
    frontage(tile,g,d)
    backGarden(tile,g)
    yardSale(tile,g,roomFor)
  }
}
