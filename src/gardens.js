import {grounds} from './grounds.js'
import {parkCourt} from './park-courts.js'
import {gardenFinish} from './chinese-enclosures.js'
import {principalEntrance,estateGate} from './chinese-gatehouses.js'
import {T} from './mesh.js'
import {add,at,sub,dot,dir,dist2,normal,hash,random,roll,scale,rect,TAU} from './geo.js'
import {boundary,wallStyle,obstructed} from './boundaries.js'
import {gardenScreen} from './arabian-boundaries.js'
import {yardSale} from './yard-sale.js'
import {plot} from './plots.js'
import {portico} from './frontage.js'
import {gardenProps} from './garden-props.js'
import {gardenShed} from './local-sheds.js'
import {bush,weeds} from './flora.js'

function roomFor(tile,g,p,u,w,d,margin=.21){
  for(const pos of [...rect(p,u,w,d),p]){
    if(!g.clear(pos,margin)||obstructed(tile,pos,margin))return false
    if(tile.vehicles.some(v=>dist2(v.p,pos)<6.25))return false
  }
  if(tile.scenery.some(v=>dist2(v.p,p)<.72*(w+d)**2*.25))return false
  return true
}
function prop(tile,g,key,p,u,loot=null,moves){
  const [w,h,d]=gardenProps[key],y=tile.h(p)
  if(!roomFor(tile,g,p,u,w,d))return false
  if(rect(p,u,w,d).some(v=>Math.abs(tile.h(v)-y)>.154))return false
  const tone=g.r.pick([0xc6bfb8,0xb0a798,0xccd0c2,0xbdb3a4,0xdcc3a3])
  tile.prop(key,p,u,y,tone)
  tile.shadows.push([p,w*.71+.25,d*.72+.26,Math.atan2(u[1],u[0])])
  const solid=key!=='rose'&&key!=='rucksack'&&key!=='case'
  if(solid){
    tile.obstacle(p,u,w,d,y,h)
    for(let i=1;i<=4;i++)tile.solids.at(-i).garden=true
    tile.yardSpace.push([p,w*.49,d*.49,u])
  }
  if(loot){
    // A second toolbox, barrow or pack may be sitting behind the house.
    const site=dot(sub(p,g.o),g.out)>0?'/front/':'/'
    tile.loot(g.id+site+key,add(p,normal(u),-d*.52),y+Math.min(h*.77,1.18),loot[0],loot[1])
  }
  // Decide which items exist at their original sites. This preserves the
  // exchange, companion pack and rear garden rolls before anything moves.
  if(moves&&g.overlaps(p,u,w,d))moves.push({g,model:tile.scenery.at(-1),shadow:tile.shadows.at(-1),
    find:loot&&tile.containers.at(-1),walls:solid&&tile.solids.slice(-4),space:solid&&tile.yardSpace.at(-1)})
  return true
}

function moveEquipment(tile,{g,model,shadow,find,walls,space}){
  const {u,out,front,corridor,aim,q}=g,{key,p:home}=model
  const [w,h,d]=gardenProps[key],angle=shadow[3],axis=dir(angle)
  const side=dot(sub(home,g.o),u)<aim*front?-1:1
  // Ignore only this object. Check the completed plot, including the
  // final stall and the standing space in front of its counter.
  const site={vehicles:tile.vehicles,scenery:tile.scenery.filter(v=>v!==model),
    solids:walls?tile.solids.filter(s=>s.shape!==walls[0].shape):tile.solids}
  function place(p,v){
    if(g.overlaps(p,v,w,d)||!roomFor(site,g,p,v,w,d))return false
    const y=tile.h(p)
    if(rect(p,v,w,d).some(a=>Math.abs(tile.h(a)-y)>.154))return false
    shadow[0]=model.p=p
    model.y=y
    shadow[3]=Math.atan2(v[1],v[0])
    model.theta=Math.PI-shadow[3]
    if(find){
      find.p=add(p,normal(v),-d*.52)
      find.y=y+Math.min(h*.77,1.18)
    }
    if(walls){
      const shape=rect(p,v,w,d)
      for(let i=0;i<4;i++)Object.assign(walls[i],{a:shape[i],b:shape[(i+1)%4],shape,y})
      space[0]=p;space[3]=v
      tile.yardObstacles=null
    }
    return true
  }
  const spot=(s,z)=>q(aim*front+s*(corridor+1.43),z)
  const z=front*.56
  if(place(spot(side,z+.24),axis)||find&&place(spot(-side,z),axis)||
    place(spot(side,front-w*.5-.43),out)||place(spot(side,1.16),out)||
    place(add(spot(side,1.16),u,side*.95),axis))return
  // Short frontages may need the long side parked parallel to the wall.
  // If no safe alternative exists keep the original reachable item.
  for(const s of [side,-side])for(const v of [out,u]){
    const dx=(v===out?d:w)*.5+.28,dz=(v===out?w:d)*.5+.28
    for(let z=front-dz;z>=dz;z-=.47){
      for(let x=aim*z+s*(corridor+dx);x>g.lx+dx&&x<g.rx-dx;x+=s*.5)if(place(q(x,z),v))return
    }
  }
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
  // Keep the original exchange clearance. The broader planting margin
  // only applies to foliage and to the final equipment placement.
  tile.yardSpace.push([p,w*.5,.46,u])
  g.reserve(p,w+.11,.98)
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
  tile.loot(g.id+'/plot/'+(x<0?'left':'right'),p,y+.47,'crops','Overgrown vegetable bed',null,{gathering:'greens'})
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
    const model=tile.scenery.at(-1)
    if(gardenShed(tile,g,p,facing,y))model.baked=true
    prop(tile,g,'hose',add(p,u,1.78),u,['parts','Garden hose'])
  }else if(key==='tent'){
    prop(tile,g,'rucksack',add(p,u,1.7),u,['bag','Hiking pack'])
  }
}

// The coarse mesh ends at the soil. Revolve a hollow, rolled lip around
// it in the detail batch, with both edges buried in the pot.
const circle=Array.from({length:8},(_,i)=>dir(i*TAU/8))
function pot(m,n,p,y,c,foot){
  // Bury the foot far enough to bridge a change of grade at a sector edge.
  m.pole(p,y-.25,.711,foot,c,T.enamel,8,.323,false)
  const soil=m.n,start=n.n
  for(let i=0;i<8;i++){
    const d=circle[i]
    m.vertex(at(add(p,d,.323),y+.461),[0,1,0],d[0]*.21,d[1]*.21,T.gravel,0x493828)
    if(i>1)m.indices.push(soil,soil+i,soil+i-1)
    const rim=(r,h,w,l,ink)=>n.vertex(at(add(p,d,r),y+h),
      [d[0]*w,l,d[1]*w],.47+d[0]*.21,.35+d[1]*.074,T.enamel,scale(c,ink))
    rim(.302,.386,1,-.3,.64)
    rim(.356,.528,.81,.58,1.14)
    rim(.296,.528,-.52,.85,1.11)
    rim(.272,.451,-1,.11,.42)
    for(let j=0;j<3;j++){
      const a=start+4*i+j,b=start+4*((i+1)%8)+j
      n.indices.push(a,a+1,b,b,a+1,b+1)
    }
  }
}

// Let the branch cutout make the silhouette at both distances. The
// integer offset selects the low wind and snow response of clipped foliage.
function spray(m,a,b,d,width,green,lift){
  const v=normal(d)
  const corner=(p,w)=>[p[0]+v[0]*w,p[1]+w*(lift-.52),p[2]+v[1]*w]
  m.quad(corner(a,width*.51),corner(a,-width*.51),corner(b,-width),corner(b,width),
    green,T.leaf,1,1,[d[0],lift,d[1]],8)
}
function evergreen(m,n,p,y,r,green,bay){
  m.pole(p,y+.439,.995,.028,0x5b4131,T.bark,4,.009,false)
  const phase=r()*TAU
  for(let i=0;i<21;i++){
    const d=dir(phase+i*2.4),t=i/20
    const z=bay?.811+.436*t:.61+.641*t
    const reach=bay?.256-.634*(t-.409)**2:.264-.214*t
    const foot=at(p,y+z+r(-.034,.027))
    const tip=at(add(p,d,reach*r(.86,1.03)),y+z+r(.246,.31))
    spray(i%2?n:m,foot,tip,d,reach*.43+.085,scale(green,r(.95,1.38)),r(.19,.94))
  }
}
function berry(n,p,y,c){
  const top=n.n
  n.vertex(at(p,y+.022),[0,1,0],0,1,T.solid,scale(c,1.2))
  n.vertex(at(p,y-.022),[0,-1,0],0,0,T.solid,scale(c,.74))
  for(let i=0;i<4;i++){
    const d=circle[i*2],a=top+2+i,b=top+2+(i+1)%4
    n.vertex(at(add(p,d,.021),y),[d[0],0,d[1]],0,.5,T.solid,c)
    n.indices.push(top,b,a,top+1,a,b)
  }
}
function holly(m,n,p,y,r,green){
  const phase=r()*TAU
  for(let i=0;i<3;i++){
    const angle=phase+TAU*i/3,d=dir(angle),height=.976-.113*i
    const shoot=t=>at(add(p,d,.15*t),y+.44+t*height)
    m.beam(shoot(0),shoot(1),.019,0x644831,T.bark,3,.005)
    for(let k=0;k<7;k++){
      const t=.124+k*.11,axis=dir(angle+k*2.4)
      const tip=at(add(add(p,d,.15*t),axis,.164),y+.44+t*height+r(.218,.294))
      spray(k%2?n:m,shoot(t),tip,axis,.158,scale(green,r(.98,1.39)),r(.23,1.09))
    }
    // A small cluster of scarlet fruit at the fork of each shoot.
    for(const side of [-1,1]){
      const t=.923+side*.022
      const a=add(add(p,d,.15*t),normal(d),side*.013)
      berry(n,a,y+.44+t*height,side<0?0xc51d0c:0xf34215)
    }
  }
}
function flax(m,n,p,y,r,green,upright){
  // Younger blades rise through the middle. Older blades bow out at
  // the tips. Each pair of triangles folds along the central vein.
  const phase=r()*TAU
  for(let k=0;k<21;k++){
    const d=dir(phase+k*2.4),v=normal(d),t=k/20
    const wide=r(.019,.042),reach=r(.25,.334)*(1-.78*t)
    const h=(upright?.61+.38*t:.34+.72*t)*r(.84,1.06)
    const root=at(add(p,d,.084),y+.443),tip=at(add(p,d,reach),y+.46+h)
    const bend=.56+.23*(1-t)**2
    const fold=side=>at(add(add(p,d,reach*.48),v,side*wide),y+.455+h*(bend+.063*side))
    const mesh=k%2?n:m
    const ink=scale(green,r(.7,1.17)),i=mesh.n
    const blade=(p,t,side,brightness)=>mesh.vertex(p,[d[0]+v[0]*side,.37,d[1]+v[1]*side],
      .1+side*.08,t,T.cloth,scale(ink,brightness))
    blade(root,0,0,.46)
    blade(fold(1),.6,1,.82)
    blade(tip,1,0,1.57)
    blade(fold(-1),.5,-1,1.28)
    mesh.indices.push(i,i+2,i+1,i,i+3,i+2)
  }
}

// A household shares the same planting and pot finish at both posts.
// Don't draw from the plot stream that places gates, loot and later props.
function gatePlant(tile,g,p,y,palette){
  const seed=hash(g.id+'/bay',tile.seed),form=seed%5,r=random(seed)
  const green=scale([0x688146,0x659364,0x648632,0xa5a052,0x406e5e][form],r(.9,1.07))
  const c=[0x647880,0x5f8081,0xc89869,0xb5b4a5,0xb7613c][(palette+(seed>>>8))%5]
  const m=tile.base,n=tile.near
  pot(m,n,p,y,c,.18+.119*roll(seed))
  if(form===2)holly(m,n,p,y,r,green)
  else if(form===1||form===3)flax(m,n,p,y,r,green,form===1)
  else evergreen(m,n,p,y,r,green,form===0)
  for(let i=0;i<3;i++){
    const d=dir(i*TAU/3+r(-.2,.2))
    spray(n,at(add(p,d,.053),y+.427),at(add(p,d,.211),y+r(.62,.72)),d,.121,0x768a4c,r(.36,.92))
  }
}

function gardenFeature(tile,g,p,urn,palette){
  const {u}=g
  if(!roomFor(tile,g,p,u,.695,.695))return
  const y=tile.h(p),m=tile.base,n=tile.near
  if(urn&&g.planters)g.planters.push({p,y})
  else if(urn)gatePlant(tile,g,p,y,palette)
  else{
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

function frontage(tile,g,d,moves){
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
  style.court=gardenScreen(g.f)
  const finish=gardenFinish(g,tile.seed,tile.fs)
  if(finish)style.finish=finish
  if(finish?.wing)g.courtWalk=tile.ids.get(id.slice(0,-5)+'/walk')
  if(finish&&principalEntrance(g,d))g.planters=[]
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
  if(g.planters?.length&&!estateGate(tile,g,d,finish)){
    for(const {p,y} of g.planters)gatePlant(tile,g,p,y,palette)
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
    if(prop(tile,g,key,p,dir(angle),loot?[loot,label]:null,moves)){
      if(key==='case')prop(tile,g,'rucksack',add(p,u,.662),u,['bag','Traveller’s rucksack'],moves)
      weeds(tile,add(p,u,.55),r,.267,.67)
    }
  }
}
export function gardens(tile){
  const moves=[],decks=[]
  tile.yardSpace=[]
  for(const f of tile.fs)if(f.kind==='area'){
    if(f.tags['elsewhere:village']==='english')continue
    if(f.tags.landuse==='religious')grounds(tile,f)
    else if(f.tags.leisure==='park')parkCourt(tile,f)
  }
  for(const d of tile.doors){
    const f=tile.ids.get(d.id)
    if(f?.split||f?.ghost||f?.tags['elsewhere:village']==='english')continue
    const g=plot(tile,d)
    if(!g)continue
    if(!d.fittedPortal)portico(tile,g,d)
    if(g.deck)decks.push(g.deck)
    frontage(tile,g,d,moves)
    backGarden(tile,g)
    yardSale(tile,g,roomFor)
  }
  if(tile.porchCovers)for(const cover of tile.porchCovers.values())cover.draw(tile,cover)
  tile.yardSpace.push(...decks)
  for(const move of moves)moveEquipment(tile,move)
}
